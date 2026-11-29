import { existsSync } from 'node:fs'
import path from 'node:path'

/**
 * uv, shipped inside the app (scripts/fetch-uv.mjs puts it in build/uv, and electron-builder copies it to the app's
 * resources). The app's own environment is made with it: uv downloads a standalone Python into the app's data folder
 * and installs the packages, so nobody has to install Python first. See docs/kernel.md
 */
export interface Uv {
  path: string
  /** Keeps uv's Pythons and cache in the app's data folder, and away from the user's own uv setup */
  env: Record<string, string>
}

/** Where the packaged app keeps uv, and where development finds it. */
function binary(opts: { packaged: boolean; resourcesPath: string; appPath: string }): string {
  const exe = process.platform === 'win32' ? 'uv.exe' : 'uv'
  if (opts.packaged) return path.join(opts.resourcesPath, 'uv', exe)
  const dir = process.platform === 'darwin' ? 'mac' : `${process.platform === 'win32' ? 'win' : 'linux'}-${process.arch}`
  return path.join(opts.appPath, 'build', 'uv', dir, exe)
}

/**
 * The bundled uv, or null when there isn't one: a development checkout that hasn't run `pnpm fetch-uv`. Then the
 * app's environment is made from a Python already on the machine, as before.
 */
export function findUv(opts: { packaged: boolean; resourcesPath: string; appPath: string; userData: string }): Uv | null {
  const file = binary(opts)
  if (!existsSync(file)) return null
  return {
    path: file,
    env: {
      UV_PYTHON_INSTALL_DIR: path.join(opts.userData, 'python-runtimes'),
      UV_CACHE_DIR: path.join(opts.userData, 'uv-cache'),
      UV_PYTHON_DOWNLOADS: 'automatic',
      // The user's own uv.toml and their environment's choices shouldn't change what the app installs
      UV_NO_CONFIG: '1',
      NO_COLOR: '1',
    },
  }
}
