// Puts uv, Astral's Python installer, in build/uv/ for the packager to ship inside the app. On first launch the app
// uses it to download its own Python and the science libraries, so nobody has to install Python. See docs/kernel.md
//
//   node scripts/fetch-uv.mjs mac    build/uv/mac/uv, universal (Apple Silicon and Intel), for dist:mac
//   node scripts/fetch-uv.mjs win    build/uv/win-x64/uv.exe and build/uv/win-arm64/uv.exe, for dist:win
//   node scripts/fetch-uv.mjs host   this machine's only, for development
//
// --optional turns a failure into a warning, so `pnpm dev` still starts offline. The app then makes its environment
// from a Python on the machine, as it did before uv.
//
// The version and each archive's SHA-256 are pinned; a download that doesn't match fails the build.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const VERSION = '0.13.10'
const SHA256 = {
  'aarch64-apple-darwin.tar.gz': 'e419bf07533bdbf48795fc793601c834dd79db57a8c49ce8e25cfe3a8639958d',
  'x86_64-apple-darwin.tar.gz': '153e03197588204c04fc4c81cc4bafbfa4280222a385e4ee36a87aeec0ae63b4',
  'aarch64-pc-windows-msvc.zip': 'f223bcd3fa010174ffeeb885cc1d5334bb81388640c65baa5b8b42b47017337e',
  'x86_64-pc-windows-msvc.zip': '297b3881fe1adfb922becc2c1613202abb41dc83ea5ff43d472aa087ca1f8683',
  'x86_64-unknown-linux-gnu.tar.gz': 'bf65ac1a0af10f92c522d91ac096c7c0a39657647b155577e7836c2cbbb4526c',
  'aarch64-unknown-linux-gnu.tar.gz': '14590f644805a6234ffe071154340669e38137f38e60aa9629690119704107d2',
}

const root = path.join(import.meta.dirname, '..', 'build', 'uv')
const stamp = path.join(root, 'VERSION')

/** Downloads one archive, checks it against the pinned hash, and returns the path of the uv binary inside it. */
async function fetchUv(archive, work) {
  const url = `https://github.com/astral-sh/uv/releases/download/${VERSION}/uv-${archive}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  const data = Buffer.from(await res.arrayBuffer())
  const hash = createHash('sha256').update(data).digest('hex')
  if (hash !== SHA256[archive]) throw new Error(`uv-${archive} doesn't match its pinned SHA-256: got ${hash}`)
  const file = path.join(work, archive)
  writeFileSync(file, data)
  const dir = path.join(work, archive.replace(/\.(tar\.gz|zip)$/, ''))
  mkdirSync(dir, { recursive: true })
  // bsdtar reads both .tar.gz and .zip, on macOS, Linux and Windows 10 and later
  execFileSync('tar', ['-xf', file, '-C', dir])
  const exe = archive.includes('windows') ? 'uv.exe' : 'uv'
  // The tarballs keep uv in a folder named after the target; the zips don't
  const nested = path.join(dir, `uv-${archive.replace(/\.(tar\.gz|zip)$/, '')}`, exe)
  return existsSync(nested) ? nested : path.join(dir, exe)
}

function place(from, to) {
  mkdirSync(path.dirname(to), { recursive: true })
  copyFileSync(from, to)
  if (!to.endsWith('.exe')) execFileSync('chmod', ['+x', to])
}

async function main() {
  const target = process.argv[2] ?? 'host'
  const want = `${VERSION} ${target === 'host' ? `host-${process.platform}-${process.arch}` : target}`
  if (existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === want) return console.log(`uv ${VERSION} is already in build/uv`)

  const work = mkdtempSync(path.join(tmpdir(), 'dalliance-uv-'))
  try {
    rmSync(root, { recursive: true, force: true })
    if (target === 'mac' || (target === 'host' && process.platform === 'darwin')) {
      const arm = await fetchUv('aarch64-apple-darwin.tar.gz', work)
      const intel = await fetchUv('x86_64-apple-darwin.tar.gz', work)
      mkdirSync(path.join(root, 'mac'), { recursive: true })
      // One binary for both, since the app itself is universal
      execFileSync('lipo', ['-create', arm, intel, '-output', path.join(root, 'mac', 'uv')])
    } else if (target === 'win' || (target === 'host' && process.platform === 'win32')) {
      const arches = target === 'win' ? ['x64', 'arm64'] : [process.arch]
      for (const arch of arches) {
        place(await fetchUv(`${arch === 'arm64' ? 'aarch64' : 'x86_64'}-pc-windows-msvc.zip`, work), path.join(root, `win-${arch}`, 'uv.exe'))
      }
    } else if (target === 'host' && process.platform === 'linux') {
      place(await fetchUv(`${process.arch === 'arm64' ? 'aarch64' : 'x86_64'}-unknown-linux-gnu.tar.gz`, work), path.join(root, `linux-${process.arch}`, 'uv'))
    } else {
      throw new Error(`Unknown target "${target}". Use mac, win or host.`)
    }
    writeFileSync(stamp, `${want}\n`)
    console.log(`uv ${VERSION} is in build/uv for ${target}`)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

try {
  await main()
} catch (error) {
  if (!process.argv.includes('--optional')) throw error
  console.warn(`Couldn't fetch uv, so the app will set up Python from one on this machine: ${error instanceof Error ? error.message : error}`)
}
