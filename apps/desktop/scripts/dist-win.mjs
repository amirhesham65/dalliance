// Builds the Windows installers, Dalliance-Setup-x64.exe and Dalliance-Setup-arm64.exe, into release/. See docs/releasing.md
//
// The app goes into each installer as a 7-Zip archive, and the installer unpacks it with the nsis7z plugin. 7-Zip packs
// Arm64 programs with its ARM64 filter, which nsis7z can't unpack: it skips those files without an error, so
// Dalliance.exe, its DLLs and uv.exe never land and the install looks fine but has no app in it. BCJ2, what x64
// programs get anyway, unpacks everywhere, so both builds use it, and the installers are checked before this finishes.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'

const shell = process.platform === 'win32'
const run = (cmd, args, env = {}) => execFileSync(cmd, args, { stdio: 'inherit', shell, env: { ...process.env, ...env } })

for (const dir of ['dist', 'dist-electron', 'release']) rmSync(dir, { recursive: true, force: true })
run('node', ['scripts/fetch-uv.mjs', 'win'])
run('pnpm', ['build'])
for (const arch of ['--x64', '--arm64']) run('pnpm', ['exec', 'electron-builder', '--win', arch, '--publish', 'never'], { ELECTRON_BUILDER_7Z_FILTER: 'BCJ2' })

// electron-builder's own 7-Zip, the one that made the archives. It reads the installers too
const builder = createRequire(createRequire(import.meta.url).resolve('electron-builder/package.json'))
const sevenZip = await builder('app-builder-lib/out/toolsets/7zip.js').getPath7za()
const work = mkdtempSync(path.join(tmpdir(), 'dalliance-installer-'))
try {
  for (const [installer, archive] of [['Dalliance-Setup-x64.exe', 'app-64.7z'], ['Dalliance-Setup-arm64.exe', 'app-arm64.7z']]) {
    const list = (file) => execFileSync(sevenZip, ['l', '-slt', file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).replaceAll('\r', '')
    // On Windows, 7-Zip can't read the installer's NSIS format, but finds the app archive inside the .exe and lists
    // that. On a Mac it reads NSIS, and lists the plugins and the archive, which is taken out and listed instead
    let listing = list(path.join('release', installer))
    if (!/^Path = Dalliance\.exe$/m.test(listing)) {
      execFileSync(sevenZip, ['e', '-y', `-o${work}`, path.join('release', installer), `$PLUGINSDIR/${archive}`], { stdio: 'ignore' })
      listing = list(path.join(work, archive))
    }
    const methods = [...new Set(listing.split('\n').filter((line) => line.startsWith('Method = ') && line.length > 9))].map((line) => line.slice(9))
    const unpackable = methods.filter((method) => /\bARM64\b/.test(method))
    if (unpackable.length) throw new Error(`${installer} uses a filter its installer can't unpack (${unpackable.join(', ')}), so the install would have no app in it`)
    if (!/^Path = Dalliance\.exe$/m.test(listing) || !/^Path = resources[\\/]uv[\\/]uv\.exe$/m.test(listing)) throw new Error(`${installer} is missing Dalliance.exe or uv.exe`)
    console.log(`${installer}: ${methods.join('; ')}`)
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
