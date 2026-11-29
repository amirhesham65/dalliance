// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Output } from '@dalliance/shared/notebook'
import { CHART_THEMES, type ChartThemeName } from '@dalliance/shared/chart-theme'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { findSystemPython } from './python-env'
import { KILLED_AFTER_INTERRUPT, PythonKernel } from './python-kernel'

const python = await findSystemPython()
const hasData = python !== null && spawnSync(python, ['-c', 'import pandas, matplotlib'], { stdio: 'ignore' }).status === 0
const hasPlots = python !== null && spawnSync(python, ['-c', 'import matplotlib'], { stdio: 'ignore' }).status === 0
const hasIPython = python !== null && spawnSync(python, ['-c', 'import sys, IPython; sys.exit(IPython.version_info[0] not in (8, 9))'], { stdio: 'ignore' }).status === 0

/**
 * Every suite runs on both of the script's paths: through IPython's InteractiveShell when it is installed,
 * and through plain exec and eval, forced with DALLIANCE_KERNEL_NO_IPYTHON.
 */
const PATHS = [
  { name: 'IPython', env: { DALLIANCE_KERNEL_NO_IPYTHON: '0' }, skip: !python || !hasIPython },
  { name: 'plain exec', env: { DALLIANCE_KERNEL_NO_IPYTHON: '1' }, skip: !python },
]

for (const { name, env, skip } of PATHS) {
  describe.skipIf(skip || !hasPlots)(`PythonKernel chart themes (${name})`, () => {
    let kernel: PythonKernel
    let theme: ChartThemeName

    beforeEach(async () => {
      theme = 'dark'
      const dir = mkdtempSync(path.join(tmpdir(), 'dalliance-chart-'))
      kernel = new PythonKernel({ python: python!, cwd: dir, scratchDir: dir, env, chartTheme: () => theme })
      await kernel.start()
      await kernel.execute('import json\nimport matplotlib as mpl\nimport matplotlib.pyplot as plt', { store: false })
    }, 120_000)
    afterEach(() => kernel.shutdown())

    async function inspect(code: string, expression: string, store = false) {
      const r = await kernel.execute(`${code}\nprint(json.dumps(${expression}))`, { store })
      expect(r.ok, JSON.stringify(r.outputs.filter((o) => o.type === 'error'))).toBe(true)
      const out = r.outputs.find((o) => o.type === 'stream' && o.name === 'stdout')
      if (out?.type !== 'stream') throw new Error('Expected chart properties on stdout')
      return { result: r, value: JSON.parse(out.text) }
    }

    function pngBackground(outputs: Output[]) {
      const image = outputs.find((o) => o.type === 'image')
      if (image?.type !== 'image') throw new Error('Expected a rendered PNG')
      const decoded = spawnSync(python!, ['-c', 'from PIL import Image; import io, sys; image = Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB"); print("#%02x%02x%02x" % image.getpixel((0, 0)))'], {
        input: Buffer.from(image.data, 'base64'),
        encoding: 'utf8',
      })
      expect(decoded.status, decoded.stderr).toBe(0)
      return decoded.stdout.trim()
    }

    it.each([true, false])('follows the current theme for new figures, store=%s', async (store) => {
      for (const mode of ['dark', 'light', 'dark'] as const) {
        theme = mode
        const { result, value } = await inspect(
          "fig, ax = plt.subplots()\nax.bar(['A', 'B'], [2, 3])\nax.set(title='Groups', xlabel='Group', ylabel='Count')",
          "{'background': mpl.colors.to_hex(fig.get_facecolor()), 'axes': mpl.colors.to_hex(ax.get_facecolor()), 'text': ax.title.get_color(), 'ticks': ax.get_xticklabels()[0].get_color(), 'bar': mpl.colors.to_hex(ax.patches[0].get_facecolor()), 'cycle': mpl.rcParams['axes.prop_cycle'].by_key()['color'], 'gridBelowBars': ax.get_axisbelow() is True}",
          store,
        )
        expect(value).toEqual({
          background: CHART_THEMES[mode].background,
          axes: CHART_THEMES[mode].background,
          text: CHART_THEMES[mode].foreground,
          ticks: CHART_THEMES[mode].muted,
          bar: CHART_THEMES[mode].colors[0],
          cycle: CHART_THEMES[mode].colors,
          gridBelowBars: true,
        })
        expect(result.outputs.filter((o) => o.type === 'image')).toHaveLength(1)
        expect(pngBackground(result.outputs)).toBe(CHART_THEMES[mode].background)
      }
    })

    it('keeps figure-specific colors and report backgrounds on ordinary reruns', async () => {
      const code = "fig, ax = plt.subplots(facecolor='white')\nax.set_facecolor('white')\nax.bar(['A', 'B'], [2, 3], color='orange')\nax.set_title('Report', color='black')\nax.tick_params(colors='black')"
      for (const mode of ['dark', 'light'] as const) {
        theme = mode
        const { result, value } = await inspect(code, "[mpl.colors.to_hex(fig.get_facecolor()), mpl.colors.to_hex(ax.get_facecolor()), mpl.colors.to_hex(ax.patches[0].get_facecolor()), ax.title.get_color()]", true)
        expect(value).toEqual(['#ffffff', '#ffffff', '#ffa500', 'black'])
        expect(pngBackground(result.outputs)).toBe('#ffffff')
      }
    })

    it('preserves an explicit savefig background across theme changes', async () => {
      await kernel.execute("mpl.rcParams['savefig.facecolor'] = 'yellow'", { store: true })
      for (const mode of ['dark', 'light'] as const) {
        theme = mode
        const result = await kernel.execute("fig, ax = plt.subplots(facecolor='white')\nax.plot([1, 2])", { store: true })
        expect(result.ok).toBe(true)
        expect(pngBackground(result.outputs)).toBe('#ffff00')
      }
    })

    it('keeps rcParams overrides through theme changes, even when they match an intervening default', async () => {
      await kernel.execute(
        `mpl.rcParams['figure.facecolor'] = 'pink'\nmpl.rcParams['axes.prop_cycle'] = mpl.cycler(color=${JSON.stringify(CHART_THEMES.light.colors)})\nmpl.rcParams['font.family'].append('serif')`,
        { store: true },
      )
      for (const mode of ['light', 'dark', 'light'] as const) {
        theme = mode
        const { value } = await inspect('', "[mpl.rcParams['figure.facecolor'], mpl.rcParams['axes.facecolor'], mpl.rcParams['axes.prop_cycle'].by_key()['color'], mpl.rcParams['font.family']]")
        expect(value).toEqual(['pink', CHART_THEMES[mode].background, CHART_THEMES.light.colors, ['sans-serif', 'serif']])
      }
      await kernel.restart()
      const fresh = await kernel.execute("import matplotlib as mpl\nprint(mpl.rcParams['figure.facecolor'])", { store: false })
      expect(fresh.outputs).toEqual([{ type: 'stream', name: 'stdout', text: `${CHART_THEMES.light.background}\n` }])
    }, 30_000)

    it('reads the theme when a queued execute starts', async () => {
      const running = kernel.execute('import time\ntime.sleep(0.3)', { store: false })
      const queued = kernel.execute("print(mpl.rcParams['axes.facecolor'])", { store: false })
      await new Promise((resolve) => setTimeout(resolve, 100))
      theme = 'light'
      await running
      expect((await queued).outputs).toEqual([{ type: 'stream', name: 'stdout', text: `${CHART_THEMES.light.background}\n` }])
    })
  })

  describe.skipIf(skip)(`PythonKernel (real Python, ${name})`, () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dalliance-kernel-'))
    const kernel = new PythonKernel({ python: python!, cwd: dir, scratchDir: dir, env })

    beforeAll(() => kernel.start(), 20_000)
    afterAll(() => kernel.shutdown())

    it('runs cells on this path', async () => {
      const r = await kernel.execute("import sys\n'IPython' in sys.modules", { store: false })
      expect(r.outputs).toEqual([{ type: 'text', text: name === 'IPython' ? 'True' : 'False' }])
    })

    it('keeps state between cells and shows the last expression', async () => {
      await kernel.execute('x = 20', { store: true })
      const r = await kernel.execute('print("hi")\nx * 2 + 2', { store: true })
      expect(r.ok).toBe(true)
      expect(r.executionCount).toBe(2)
      expect(r.outputs).toEqual([
        { type: 'stream', name: 'stdout', text: 'hi\n' },
        { type: 'text', text: '42' },
      ])
    })

    it('reports errors with a traceback that starts at the user code', async () => {
      const r = await kernel.execute('1 / 0', { store: true })
      expect(r.ok).toBe(false)
      const err = r.outputs.find((o) => o.type === 'error')
      expect(err).toMatchObject({ type: 'error', ename: 'ZeroDivisionError' })
      expect(JSON.stringify(err)).not.toContain('dalliance_kernel.py')
    })

    it('does not advance the counter for exploratory runs', async () => {
      const r = await kernel.execute('x', { store: false })
      expect(r.executionCount).toBeNull()
      expect(r.outputs).toEqual([{ type: 'text', text: '20' }])
    })

    // What Verify has to catch: a cell that only works thanks to a name the agent's explore made
    it('keeps names an exploratory run defines for later cells, without reporting them as assigned', async () => {
      const explored = await kernel.execute('seen = x * 2', { store: false })
      expect(explored.assigned).toEqual([])
      const later = await kernel.execute('seen', { store: true })
      expect(later.outputs).toEqual([{ type: 'text', text: '40' }])
    })

    it('lists variables with their types', async () => {
      await kernel.execute('names = ["a", "b", "c"]', { store: true })
      const vars = await kernel.variables()
      expect(vars).toContainEqual({ name: 'x', type: 'int', shape: '', detail: '20' })
      expect(vars.find((v) => v.name === 'names')).toMatchObject({ type: 'list', shape: '3' })
    })

    it('stops a long run on interrupt', async () => {
      const running = kernel.execute('import time\nwhile True: time.sleep(0.05)', { store: true })
      await new Promise((r) => setTimeout(r, 300))
      kernel.interrupt()
      const r = await running
      expect(r.ok).toBe(false)
      expect(r.outputs.at(-1)).toMatchObject({ type: 'error', ename: 'KeyboardInterrupt' })
      const after = await kernel.execute('x', { store: false })
      expect(after.ok).toBe(true)
    })

    it('starts fresh after a restart', async () => {
      await kernel.restart()
      const r = await kernel.execute('x', { store: true })
      expect(r.ok).toBe(false)
      expect(r.executionCount).toBe(1)
      const explored = await kernel.execute('seen', { store: false })
      expect(explored.outputs.find((o) => o.type === 'error')).toMatchObject({ ename: 'NameError', evalue: "name 'seen' is not defined" })
    }, 20_000)
  })

  describe.skipIf(skip)(`PythonKernel assigned names (${name})`, () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dalliance-kernel-'))
    const kernel = new PythonKernel({ python: python!, cwd: dir, scratchDir: dir, env })
    beforeAll(() => kernel.start(), 20_000)
    afterAll(() => kernel.shutdown())

    it('reports only the names a cell bound or rebound', async () => {
      await kernel.execute('a = 1\nb = [1, 2]', { store: true })
      const r = await kernel.execute('import math\nc = a + 1\nb = b + [3]', { store: true })
      expect(r.assigned.map((v) => v.name).sort()).toEqual(['b', 'c'])
      expect(r.assigned.find((v) => v.name === 'b')).toMatchObject({ type: 'list', shape: '3' })
    })
  })

  describe.skipIf(skip)(`PythonKernel hardening (${name})`, () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dalliance-kernel-'))
    const scratch = mkdtempSync(path.join(tmpdir(), 'dalliance-scratch-'))
    const kernel = new PythonKernel({ python: python!, cwd: dir, scratchDir: scratch, env })

    beforeAll(() => kernel.start(), 20_000)
    afterAll(() => kernel.shutdown())

    const value = async (code: string) => (await kernel.execute(code, { store: false })).outputs

    it('survives a value that breaks describe()', async () => {
      const r = await kernel.execute('class T:\n    shape = (None, 10)\nt = T()', { store: true })
      expect(r.ok).toBe(true)
      expect(r.assigned).toEqual([{ name: 't', type: 'T', shape: '', detail: '' }])
      expect(await kernel.variables()).toContainEqual({ name: 't', type: 'T', shape: '', detail: '' })
      expect(await value('1 + 1')).toEqual([{ type: 'text', text: '2' }])
    })

    it('answers with an error when a request fails outside the cell, and keeps running', async () => {
      const code = 'class B:\n    @property\n    def shape(self):\n        raise SystemExit(3)\nb = B()'
      const r = await kernel.execute(code, { store: true })
      expect(r.ok).toBe(false)
      expect(r.outputs.at(-1)).toMatchObject({ type: 'error', ename: 'SystemExit' })
      await value('del b')
      expect(await value('1 + 1')).toEqual([{ type: 'text', text: '2' }])
    })

    it("imports modules from the notebook's folder", async () => {
      writeFileSync(path.join(dir, 'helpers.py'), 'def hi():\n    return "hello"\n')
      expect(await value('import helpers\nhelpers.hi()')).toEqual([{ type: 'text', text: "'hello'" }])
      expect(await value('import sys\nsys.path[0]')).toEqual([{ type: 'text', text: "''" }])
      expect(await value(`${JSON.stringify(scratch)} in sys.path`)).toEqual([{ type: 'text', text: 'False' }])
    })

    it('gives cells an empty stdin instead of the request pipe', async () => {
      const r = await kernel.execute('input("name? ")', { store: true })
      expect(r.ok).toBe(false)
      expect(r.outputs.at(-1)).toMatchObject({ type: 'error', ename: 'EOFError', evalue: expect.stringContaining("can't read input") })
      expect(await value('import sys\nsys.stdin.read()')).toEqual([{ type: 'text', text: "''" }])
      // A subprocess inherits fd 0, so it must not see the requests either
      const child = 'import subprocess\nsubprocess.run([sys.executable, "-c", "import sys; print(len(sys.stdin.read()))"], capture_output=True, text=True).stdout'
      expect(await value(child)).toEqual([{ type: 'text', text: "'0\\n'" }])
      expect(await value('1 + 1')).toEqual([{ type: 'text', text: '2' }])
    })
  })

  describe.skipIf(skip)(`PythonKernel files read (${name})`, () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dalliance-kernel-'))
    const outside = mkdtempSync(path.join(tmpdir(), 'dalliance-outside-'))
    const kernel = new PythonKernel({ python: python!, cwd: dir, scratchDir: mkdtempSync(path.join(tmpdir(), 'dalliance-scratch-')), env })

    beforeAll(() => {
      mkdirSync(path.join(dir, 'data'))
      writeFileSync(path.join(dir, 'data', 'orders.csv'), 'plan,total\npro,40\n')
      writeFileSync(path.join(dir, 'notes.txt'), 'hello\n')
      writeFileSync(path.join(outside, 'elsewhere.csv'), 'a\n1\n')
      return kernel.start()
    }, 20_000)
    afterAll(() => kernel.shutdown())

    it('reports the files in the folder a cell opened for reading, once each, in order', async () => {
      const code = [
        'open("data/orders.csv").read()',
        'import pathlib, os',
        'pathlib.Path("notes.txt").read_text()',
        'open("data/orders.csv", "rb").read()',
        'os.close(os.open("notes.txt", os.O_RDONLY))',
      ].join('\n')
      const r = await kernel.execute(code, { store: true })
      expect(r.ok).toBe(true)
      expect(r.filesRead).toEqual({ paths: ['data/orders.csv', 'notes.txt'], truncated: false })
    })

    it('leaves out writes, missing files, folders and files outside the folder', async () => {
      const code = [
        'import os',
        'open("out.txt", "w").write("x")',
        'open("out.txt", "a").write("y")',
        'try:\n    open("missing.csv")\nexcept FileNotFoundError:\n    pass',
        `open(${JSON.stringify(path.join(outside, 'elsewhere.csv'))}).read()`,
        // Windows can't open a folder, so there it raises instead of counting
        'try:\n    os.close(os.open("data", os.O_RDONLY))\nexcept OSError:\n    pass',
      ].join('\n')
      const r = await kernel.execute(code, { store: true })
      expect(r.ok).toBe(true)
      expect(r.filesRead).toEqual({ paths: [], truncated: false })
    })

    it('counts explore runs and imports from the folder, but not their bytecode caches', async () => {
      writeFileSync(path.join(dir, 'reader.py'), 'def first():\n    return open("notes.txt").readline().strip()\n')
      const r = await kernel.execute('import reader\nreader.first()', { store: false })
      expect(r.outputs).toEqual([{ type: 'text', text: "'hello'" }])
      expect(r.filesRead?.paths).toEqual(['reader.py', 'notes.txt'])
      // Each run starts a fresh list, and a failed cell still reports what it read
      const failed = await kernel.execute('open("notes.txt").read()\n1 / 0', { store: true })
      expect(failed.ok).toBe(false)
      expect(failed.filesRead?.paths).toEqual(['notes.txt'])
    })

    it('lists at most 100 files and says when it left some out', async () => {
      mkdirSync(path.join(dir, 'many'))
      for (let i = 0; i < 105; i++) writeFileSync(path.join(dir, 'many', `f${String(i).padStart(3, '0')}.txt`), `${i}\n`)
      const r = await kernel.execute('for i in range(105):\n    open(f"many/f{i:03}.txt").read()', { store: true })
      expect(r.filesRead?.paths).toHaveLength(100)
      expect(r.filesRead?.paths[0]).toBe('many/f000.txt')
      expect(r.filesRead?.truncated).toBe(true)
    })

    it.skipIf(!hasData)('sees files pandas reads', async () => {
      const r = await kernel.execute('import pandas as pd\norders = pd.read_csv("data/orders.csv")\nlen(orders)', { store: true })
      expect(r.outputs).toEqual([{ type: 'text', text: '1' }])
      expect(r.filesRead?.paths).toEqual(['data/orders.csv'])
    })
  })

  describe.skipIf(skip)(`PythonKernel packages the executes imported (${name})`, () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dalliance-kernel-'))
    const kernel = new PythonKernel({ python: python!, cwd: dir, scratchDir: dir, env })
    /** A distribution in the notebook's folder, which is first on sys.path, so importlib.metadata finds it. */
    const distribution = (name: string, version: string, module: string, source: string, requires: string[] = []) => {
      const info = path.join(dir, `${name.replace(/-/g, '_')}-${version}.dist-info`)
      mkdirSync(info)
      writeFileSync(path.join(info, 'METADATA'), [`Metadata-Version: 2.1`, `Name: ${name}`, `Version: ${version}`, ...requires.map((r) => `Requires-Dist: ${r}`), ''].join('\n'))
      writeFileSync(path.join(info, 'top_level.txt'), `${module}\n`)
      writeFileSync(path.join(dir, `${module}.py`), source)
    }

    beforeAll(() => {
      distribution('fake-dep', '0.4', 'fakedep', 'VALUE = 1\n')
      distribution('fake-pkg', '1.2.3', 'fakepkg', 'import fakedep\n', ['fake-dep>=0.1', 'fake-unused ; extra == "test"'])
      distribution('fake-unused', '9.9', 'fakeunused', '')
      return kernel.start()
    }, 20_000)
    afterAll(() => kernel.shutdown())

    it('lists nothing before a cell imports a package, and never the standard library', async () => {
      await kernel.execute('import json, collections\njson.dumps([1])', { store: true })
      const r = await kernel.environment()
      expect(r.python).toMatch(/^\d+\.\d+\.\d+/)
      // The kernel's own imports at startup, like IPython, don't count
      expect(r.packages).toEqual([])
    })

    it('lists what a cell imported with the packages it needs, but not an import that failed', async () => {
      await kernel.execute('try:\n    import not_installed_anywhere\nexcept ImportError:\n    pass', { store: true })
      await kernel.execute('import fakepkg', { store: true })
      const r = await kernel.environment()
      expect(r.packages).toEqual([
        { name: 'fake-dep', version: '0.4' },
        { name: 'fake-pkg', version: '1.2.3' },
      ])
    })

    it.skipIf(!hasData)('pins numpy behind pandas', async () => {
      await kernel.execute('import pandas as pd', { store: true })
      const names = (await kernel.environment()).packages.map((p) => p.name.toLowerCase())
      expect(names).toEqual(expect.arrayContaining(['pandas', 'numpy']))
      expect(names).not.toContain('ipython')
    })
  })

  describe.skipIf(skip)(`PythonKernel output budgets (${name})`, () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dalliance-kernel-'))
    const kernel = new PythonKernel({ python: python!, cwd: dir, scratchDir: dir, env })
    beforeAll(async () => {
      await kernel.start()
      // The first pyplot import on a fresh machine builds matplotlib's font cache, which takes tens of seconds on
      // macOS. Pay for it here, so the figure test times the budgets and not the cache.
      if (hasData) await kernel.execute('import matplotlib.pyplot', { store: false })
    }, 120_000)
    afterAll(() => kernel.shutdown())

    const stdout = (outputs: Output[]) =>
      outputs
        .filter((o) => o.type === 'stream' && o.name === 'stdout')
        .map((o) => (o.type === 'stream' ? o.text : ''))
        .join('')

    it('caps stream text per run and says how much it dropped', async () => {
      const r = await kernel.execute("print('x' * 1_500_000)\nprint('never seen')", { store: true })
      expect(r.ok).toBe(true)
      expect(stdout(r.outputs)).toBe('x'.repeat(1_000_000))
      expect(r.outputs.at(-1)).toEqual({ type: 'stream', name: 'stderr', text: 'Output truncated: 500,012 more characters.\n' })
      // The next run gets a fresh budget
      expect((await kernel.execute("print('ok')", { store: false })).outputs).toEqual([{ type: 'stream', name: 'stdout', text: 'ok\n' }])
    })

    it('coalesces many small writes into a few messages, in order', async () => {
      const r = await kernel.execute('for i in range(20000):\n    print(i)', { store: true })
      expect(stdout(r.outputs)).toBe(Array.from({ length: 20000 }, (_, i) => `${i}\n`).join(''))
      expect(r.outputs.length).toBeLessThan(20)
    })

    it('keeps prints and displayed values in order', async () => {
      const r = await kernel.execute("print('a')\ndisplay(1)\nprint('b')\n2", { store: false })
      expect(r.outputs).toEqual([
        { type: 'stream', name: 'stdout', text: 'a\n' },
        { type: 'text', text: '1' },
        { type: 'stream', name: 'stdout', text: 'b\n' },
        { type: 'text', text: '2' },
      ])
    })

    it('still sends a print before a long wait', async () => {
      const seen: Output[] = []
      const running = kernel.execute("import time\nprint('early')\ntime.sleep(1.5)", { store: false, onOutput: (o) => seen.push(o) })
      await new Promise((r) => setTimeout(r, 700))
      expect(seen).toEqual([{ type: 'stream', name: 'stdout', text: 'early\n' }])
      await running
    })

    it('caps displayed values per run', async () => {
      const r = await kernel.execute('for i in range(150):\n    display(i)', { store: false })
      expect(r.outputs.filter((o) => o.type === 'text')).toHaveLength(100)
      expect(r.outputs.at(-1)).toEqual({ type: 'stream', name: 'stderr', text: '50 more displayed values not shown (limit 100 per run).\n' })
    })

    it('clips a huge error message', async () => {
      const r = await kernel.execute("raise ValueError('e' * 1_000_000)", { store: false })
      const error = r.outputs.at(-1)
      expect(error).toMatchObject({ type: 'error', ename: 'ValueError' })
      expect(JSON.stringify(error).length).toBeLessThan(100_000)
    })

    it.skipIf(!hasData)('sends the first 50 columns of a wide table and notes the rest', async () => {
      const r = await kernel.execute("import pandas as pd\npd.DataFrame([['v' * 5000] * 120] * 3)", { store: false })
      const table = r.outputs[0]
      if (table.type !== 'table') throw new Error('expected a table')
      expect(table.columns).toHaveLength(50)
      expect(table.rows[0]).toHaveLength(50)
      expect(table.profile).toHaveLength(50)
      expect(String(table.rows[0][0]).length).toBeLessThan(1100)
      expect(r.outputs[1]).toEqual({ type: 'stream', name: 'stderr', text: 'Showing the first 50 of 120 columns.\n' })
    })

    it.skipIf(!hasData)('draws figures at twice the size they show at, for Retina screens', async () => {
      const r = await kernel.execute('import matplotlib.pyplot as plt\nplt.figure(figsize=(4, 3))\nplt.plot([1, 2])', { store: false })
      const image = r.outputs[0]
      if (image.type !== 'image' || !image.width || !image.height) throw new Error('expected an image with a display size')
      const png = Buffer.from(image.data, 'base64')
      // 4 by 3 inches at the kernel's 110 dpi, less what the tight bounding box trims
      expect(image.width).toBeGreaterThan(350)
      expect(image.width).toBeLessThanOrEqual(440)
      expect(Math.abs(png.readUInt32BE(16) - 2 * image.width)).toBeLessThanOrEqual(1)
      expect(Math.abs(png.readUInt32BE(20) - 2 * image.height)).toBeLessThanOrEqual(1)
    })

    it.skipIf(!hasData)('caps figures per run and their size', async () => {
      const many = await kernel.execute('import matplotlib.pyplot as plt\nfor i in range(25):\n    plt.figure(figsize=(1, 1))', { store: false })
      expect(many.outputs.filter((o) => o.type === 'image')).toHaveLength(20)
      expect(many.outputs.at(-1)).toEqual({ type: 'stream', name: 'stderr', text: '5 more figures not shown (limit 20 per run).\n' })

      const big = await kernel.execute('plt.figure(figsize=(60, 4))\nplt.plot([1, 2])\nplt.figure(figsize=(500, 2))', { store: false })
      const images = big.outputs.flatMap((o) => (o.type === 'image' ? [Buffer.from(o.data, 'base64')] : []))
      expect(images).toHaveLength(1)
      const [width, height] = [images[0].readUInt32BE(16), images[0].readUInt32BE(20)]
      expect(Math.max(width, height)).toBeLessThanOrEqual(4000)
      expect(width).toBeGreaterThan(3000)
      // Drawn smaller than 2x to fit, it still shows at the figure's own size
      expect(big.outputs[0]).toMatchObject({ type: 'image', width: expect.any(Number), height: expect.any(Number) })
      if (big.outputs[0].type === 'image') expect(big.outputs[0].width).toBeGreaterThan(width)
      expect(big.outputs.at(-1)).toMatchObject({
        type: 'stream',
        name: 'stderr',
        text: expect.stringContaining('Figure 2 is 55,000 × 220 pixels, too big to show'),
      })
    }, 20_000)
  })

  describe.skipIf(skip)(`PythonKernel interrupt escalation (${name})`, () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dalliance-kernel-'))
    const states: string[] = []
    const kernel = new PythonKernel({
      python: python!,
      cwd: dir,
      scratchDir: dir,
      env,
      interruptGraceMs: 600,
      onStatus: (info) => states.push(info.status),
    })
    beforeAll(() => kernel.start(), 20_000)
    afterAll(() => kernel.shutdown())

    it('leaves a kernel that stopped in time alone', async () => {
      await kernel.execute('kept = 1', { store: true })
      const running = kernel.execute('import time\nwhile True: time.sleep(0.05)', { store: true })
      await new Promise((r) => setTimeout(r, 300))
      kernel.interrupt()
      expect((await running).ok).toBe(false)
      await new Promise((r) => setTimeout(r, 900))
      expect(kernel.info().status).toBe('idle')
      expect((await kernel.execute('kept', { store: false })).outputs).toEqual([{ type: 'text', text: '1' }])
    })

    it('kills a run that swallows the interrupt, and fails what was queued', async () => {
      const code = 'import time\nwhile True:\n    try:\n        time.sleep(1)\n    except KeyboardInterrupt:\n        pass'
      const running = kernel.execute(code, { store: true })
      const queued = kernel.variables()
      await new Promise((r) => setTimeout(r, 300))
      const started = Date.now()
      kernel.interrupt()
      await new Promise((r) => setTimeout(r, 300))
      kernel.interrupt() // pressing Stop again doesn't push the deadline back
      await expect(running).rejects.toThrow(KILLED_AFTER_INTERRUPT)
      await expect(queued).rejects.toThrow(KILLED_AFTER_INTERRUPT)
      expect(Date.now() - started).toBeLessThan(800)
      expect(kernel.info()).toMatchObject({ status: 'dead', error: KILLED_AFTER_INTERRUPT })
      expect(states.at(-1)).toBe('dead')
      await expect(kernel.execute('1', { store: false })).rejects.toThrow(KILLED_AFTER_INTERRUPT)
    })

    it('starts fresh afterwards, without the old variables', async () => {
      await kernel.restart()
      const r = await kernel.execute('kept', { store: true })
      expect(r.outputs.at(-1)).toMatchObject({ type: 'error', ename: 'NameError' })
      expect(kernel.info()).toMatchObject({ status: 'idle', error: null })
    }, 20_000)
  })

  // How Stop works on Windows, which can't send the kernel SIGINT: an interrupt request on stdin
  describe.skipIf(skip)(`PythonKernel interrupt by message (${name})`, () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dalliance-kernel-'))
    const kernel = new PythonKernel({ python: python!, cwd: dir, scratchDir: dir, env, interruptGraceMs: 3000, interruptBy: 'message' })
    beforeAll(() => kernel.start(), 20_000)
    afterAll(() => kernel.shutdown())

    it('stops a running cell and keeps the variables', async () => {
      await kernel.execute('kept = 1', { store: true })
      const running = kernel.execute('import time\nwhile True: time.sleep(0.05)', { store: true })
      await new Promise((r) => setTimeout(r, 300))
      kernel.interrupt()
      const result = await running
      expect(result.ok).toBe(false)
      expect(kernel.info().status).toBe('idle')
      expect((await kernel.execute('kept', { store: false })).outputs).toEqual([{ type: 'text', text: '1' }])
    })

    it('runs code that only mentions interrupt as usual', async () => {
      const r = await kernel.execute('word = "interrupt"\nword', { store: true })
      expect(r.ok).toBe(true)
      expect(r.outputs.at(-1)).toEqual({ type: 'text', text: "'interrupt'" })
    })

    it('still answers after an interrupt, in order', async () => {
      const running = kernel.execute('import time\nwhile True: time.sleep(0.05)', { store: true })
      const next = kernel.execute('kept + 1', { store: false })
      await new Promise((r) => setTimeout(r, 300))
      kernel.interrupt()
      expect((await running).ok).toBe(false)
      expect((await next).outputs).toEqual([{ type: 'text', text: '2' }])
    })
  })
}

describe.skipIf(!python)('PythonKernel without IPython', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'dalliance-kernel-'))
  const kernel = new PythonKernel({ python: python!, cwd: dir, scratchDir: dir, env: { DALLIANCE_KERNEL_NO_IPYTHON: '1' } })
  beforeAll(() => kernel.start(), 20_000)
  afterAll(() => kernel.shutdown())

  it('treats magics and top-level await as plain Python', async () => {
    for (const code of ['%time 1', '!echo hi', 'import asyncio\nawait asyncio.sleep(0)']) {
      const r = await kernel.execute(code, { store: false })
      expect(r.outputs.at(-1)).toMatchObject({ type: 'error', ename: 'SyntaxError' })
    }
  })
})

/** Pic(width, height) shows as a PNG. It builds one itself, so the test needs neither Pillow nor matplotlib. */
const PNG_CLASS = `import struct, zlib
def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
class Pic:
    def __init__(self, width=2, height=3):
        self.width, self.height = width, height
    def _repr_png_(self):
        rows = b''.join(b'\\x00' + b'\\x00\\x00\\x00' * self.width for _ in range(self.height))
        header = struct.pack('>IIBBBBB', self.width, self.height, 8, 2, 0, 0, 0)
        return b'\\x89PNG\\r\\n\\x1a\\n' + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b'')
    def __repr__(self):
        return 'Pic()'`

describe.skipIf(!python || !hasIPython)('PythonKernel with IPython', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'dalliance-kernel-'))
  const kernel = new PythonKernel({ python: python!, cwd: dir, scratchDir: dir, env: { DALLIANCE_KERNEL_NO_IPYTHON: '0' }, interruptGraceMs: 3000 })
  beforeAll(() => kernel.start(), 20_000)
  afterAll(() => kernel.shutdown())

  const texts = (outputs: Output[]) => outputs.flatMap((o) => (o.type === 'text' || o.type === 'stream' ? [o.text] : [])).join('')

  it('runs magics', async () => {
    const r = await kernel.execute('%timeit -n 1 -r 1 sum(range(10))', { store: true })
    expect(r.ok).toBe(true)
    expect(texts(r.outputs)).toContain('per loop')
    const time = await kernel.execute('%time 6 * 7', { store: false })
    expect(time.outputs.at(-1)).toEqual({ type: 'text', text: '42' })
    expect(texts(time.outputs)).toContain('Wall time')
  })

  it('runs shell commands with an empty stdin, and Stop stops them', async () => {
    const r = await kernel.execute('n = 3\n!echo hi $n\n!cat', { store: true })
    expect(r.ok).toBe(true)
    expect(r.outputs).toEqual([{ type: 'stream', name: 'stdout', text: 'hi 3\n' }])
    const running = kernel.execute('!sleep 30', { store: false })
    await new Promise((resolve) => setTimeout(resolve, 500))
    const started = Date.now()
    kernel.interrupt()
    const stopped = await running
    expect(stopped.outputs.at(-1)).toMatchObject({ type: 'error', ename: 'KeyboardInterrupt' })
    expect(Date.now() - started).toBeLessThan(2500)
  })

  it('refuses shell forms the code policy does not look for', async () => {
    const refused = ['files = !ls', 'files = %sx ls', 'ls', '%ls', '%alias say echo', '%%perl\nprint 1', '%time !ls', '%timeit -n 1 -r 1 !ls', '%time %sx ls']
    for (const code of refused) {
      const r = await kernel.execute(code, { store: false })
      expect(r.ok, code).toBe(false)
      expect(texts(r.outputs), code).toBe('')
    }
    // A command on its own line is one the policy sees, even in a cell magic's body
    const timed = await kernel.execute('%%time\n!echo timed', { store: false })
    expect(timed.ok).toBe(true)
    expect(texts(timed.outputs)).toMatch(/^timed\nCPU times/)
    expect((await kernel.execute('files = !ls', { store: false })).outputs).toEqual([
      expect.objectContaining({ type: 'error', ename: 'UsageError', evalue: expect.stringContaining("can't assign a shell command's output") }),
    ])
  })

  it('awaits at the top level', async () => {
    const r = await kernel.execute('import asyncio\nawait asyncio.sleep(0.01)\n"slept"', { store: false })
    expect(r.outputs).toEqual([{ type: 'text', text: "'slept'" }])
    const running = kernel.execute('await asyncio.sleep(30)', { store: false })
    await new Promise((resolve) => setTimeout(resolve, 300))
    kernel.interrupt()
    expect((await running).outputs).toEqual([{ type: 'error', ename: 'KeyboardInterrupt', evalue: '', traceback: ['KeyboardInterrupt\n'] }])
  })

  it('shows an object with _repr_png_ as an image', async () => {
    await kernel.execute(PNG_CLASS, { store: false })
    const r = await kernel.execute('from IPython.display import display\ndisplay(Pic())\nPic()', { store: false })
    expect(r.outputs.map((o) => o.type)).toEqual(['image', 'image'])
    const image = r.outputs[0]
    if (image.type !== 'image') throw new Error('expected an image')
    const png = Buffer.from(image.data, 'base64')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2, 3])
    // Without a size in its metadata, a PNG shows at one pixel per pixel
    expect(image).not.toHaveProperty('width')
    const huge = await kernel.execute('Pic(5000, 1)', { store: false })
    expect(huge.outputs).toEqual([{ type: 'stream', name: 'stderr', text: expect.stringContaining('5,000 × 1 pixels, too big to show') }])
  })

  it("shows a PNG at the size its metadata gives, as IPython's Image(retina=True) sets", async () => {
    await kernel.execute(PNG_CLASS, { store: false })
    const retina = await kernel.execute('from IPython.display import Image\nImage(Pic(4, 6)._repr_png_(), retina=True)', { store: false })
    expect(retina.outputs).toEqual([expect.objectContaining({ type: 'image', width: 2, height: 3 })])
    // One side alone keeps the proportions; a size that isn't a sane number is ignored
    await kernel.execute("class Sized(Pic):\n    def __init__(self, size):\n        super().__init__()\n        self.size = size\n    def _repr_png_(self):\n        return super()._repr_png_(), self.size", { store: false })
    const wide = await kernel.execute("display(Sized({'width': 10}))\ndisplay(Sized({'width': -1}))\ndisplay(Sized({'height': True}))", { store: false })
    expect(wide.outputs[0]).toMatchObject({ type: 'image', width: 10, height: 15 })
    expect(wide.outputs.slice(1).map((o) => 'width' in o)).toEqual([false, false])
  })

  it('caps displayed images per run', async () => {
    const r = await kernel.execute('for i in range(25):\n    display(Pic())', { store: false })
    expect(r.outputs.filter((o) => o.type === 'image')).toHaveLength(20)
    expect(r.outputs.at(-1)).toEqual({ type: 'stream', name: 'stderr', text: '5 more images not shown (limit 20 per run).\n' })
  })

  it('shows an object that only has HTML as text', async () => {
    const page = 'class Page:\n    def _repr_html_(self):\n        return "<b>bold</b>"\n    def __repr__(self):\n        return "Page()"\nPage()'
    expect((await kernel.execute(page, { store: false })).outputs).toEqual([{ type: 'text', text: 'Page()' }])
    const html = await kernel.execute('from IPython.display import HTML\ndisplay(HTML("<p>Hello <b>world</b></p><script>x()</script>"))', { store: false })
    expect(html.outputs).toEqual([{ type: 'text', text: 'Hello world' }])
    // With no repr of its own, the object's markup reads better than <__main__.Card at 0x...>
    const card = await kernel.execute('class Card:\n    def _repr_html_(self):\n        return "<h1>Title</h1><p>Body &amp; more</p>"\nCard()', { store: false })
    expect(card.outputs).toEqual([{ type: 'text', text: 'Title\nBody & more' }])
  })

  it.skipIf(!hasData)('keeps tables and figures on their own outputs', async () => {
    const code = '%matplotlib inline\nimport pandas as pd\nimport matplotlib.pyplot as plt\nframe = pd.DataFrame({"a": [1, 2]})\ndisplay(frame)\nplt.plot([1, 2])\nframe'
    const r = await kernel.execute(code, { store: false })
    expect(r.ok).toBe(true)
    expect(r.outputs.map((o) => o.type)).toEqual(['table', 'image', 'table'])
  }, 20_000)

  it('keeps _, Out and In for cell runs, and explore touches none of them', async () => {
    const first = await kernel.execute('6 * 7', { store: true })
    const n = first.executionCount!
    const peek = await kernel.execute('100', { store: false })
    expect(peek.executionCount).toBeNull()
    const next = await kernel.execute(`_, Out[${n}], In[${n}]`, { store: true })
    expect(next.executionCount).toBe(n + 1)
    expect(next.outputs).toEqual([{ type: 'text', text: "(42, 42, '6 * 7')" }])
    // Explore sees the history but doesn't add to it: _ is still the tuple afterwards
    expect((await kernel.execute('_[0], __', { store: false })).outputs).toEqual([{ type: 'text', text: '(42, 42)' }])
    expect((await kernel.execute(`type(_).__name__, ${n + 1} in Out, ${n + 2} in Out`, { store: false })).outputs).toEqual([
      { type: 'text', text: "('tuple', True, False)" },
    ])
  })

  it('hides a value when the cell ends with a semicolon', async () => {
    expect((await kernel.execute('1 + 1;', { store: false })).outputs).toEqual([])
    expect((await kernel.execute('%time 1 + 1;', { store: false })).outputs.filter((o) => o.type === 'text')).toEqual([])
  })

  it('leaves IPython out of tracebacks and the variables list', async () => {
    const r = await kernel.execute('def f():\n    return 1 / 0\nf()', { store: true })
    const err = r.outputs.at(-1)
    if (err?.type !== 'error') throw new Error('expected an error')
    expect(err.traceback[0]).toBe('Traceback (most recent call last):\n')
    expect(err.traceback.slice(1, -1).map((frame) => frame.split('\n')[0])).toEqual([
      expect.stringMatching(/line 3, in <module>$/),
      expect.stringMatching(/line 2, in f$/),
    ])
    const names = (await kernel.variables()).map((v) => v.name)
    for (const hidden of ['In', 'Out', 'get_ipython', 'exit', 'quit', 'open']) expect(names).not.toContain(hidden)
    expect((await kernel.execute('Out = 5', { store: true })).assigned.map((v) => v.name)).toEqual(['Out'])
  })

  it('keeps input() refused', async () => {
    const r = await kernel.execute('input("name? ")', { store: false })
    expect(r.outputs.at(-1)).toMatchObject({ type: 'error', ename: 'EOFError', evalue: expect.stringContaining("can't read input") })
  })
})
