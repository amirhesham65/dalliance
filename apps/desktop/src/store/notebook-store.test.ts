import { beforeEach, describe, expect, it } from 'vitest'
import type { PinChange } from '@dalliance/shared/ipc'
import { type Pins, type PromptCell, newNoteCell, newPromptCell } from '@dalliance/shared/notebook'
import { ON_PLAN, fakeApi, fakeSettings, onStarter, provenance, result } from '@/test/fake-api'
import { actions, setApi, useNotebook } from './notebook-store'

const flush = () => new Promise((r) => setTimeout(r, 0))
const cell = (i: number) => useNotebook.getState().notebook.cells[i] as PromptCell

function load(...cells: Parameters<typeof actions.load>[0]['cells']) {
  actions.load({ cells }, null)
}

beforeEach(() => setApi(undefined))

describe('running cells', () => {
  it('generates code for a new prompt and stores the result', async () => {
    const { api, requests } = fakeApi(() => result({ interpretation: 'Read as [[this]].', answer: 'It is 1.' }))
    setApi(api)
    load(newPromptCell('What is x?'))
    actions.run(cell(0).id)
    await flush()

    expect(requests[0]).toMatchObject({ prompt: 'What is x?', generate: true, previousCells: [] })
    expect(cell(0)).toMatchObject({
      code: 'x = 1\nx',
      generatedFrom: 'What is x?',
      executionCount: 1,
      state: 'done',
      interpretation: 'Read as [[this]].',
      answer: 'It is 1.',
    })
    expect(useNotebook.getState().runs).toEqual({})
    expect(useNotebook.getState().dirty).toBe(true)
  })

  it('reruns unchanged code without generating, and regenerates after an edit', async () => {
    const { api, requests } = fakeApi((req) => result({ generated: req.generate, code: req.generate ? 'y = 2' : req.code }))
    setApi(api)
    load({ ...newPromptCell('Make y', 'y = 2'), executionCount: 1, state: 'done' })

    actions.run(cell(0).id)
    await flush()
    expect(requests[0].generate).toBe(false)

    actions.setPrompt(cell(0).id, 'Make y twice as big')
    expect(cell(0).state).toBe('edited')
    actions.run(cell(0).id)
    await flush()
    expect(requests[1].generate).toBe(true)
  })

  it('keeps the record of how the code was made through a plain rerun, and replaces it on the next generation', async () => {
    const made = provenance()
    const { api } = fakeApi((req) =>
      req.generate ? result({ code: 'orders.total.mean()', provenance: req.prompt === 'Mean' ? made : provenance({ prompt: req.prompt }) }) : result({ generated: false, code: req.code }),
    )
    setApi(api)
    load(newPromptCell('Mean'))
    actions.run(cell(0).id)
    await flush()
    expect(cell(0).provenance).toEqual(made)

    actions.run(cell(0).id)
    await flush()
    expect(cell(0).provenance).toBe(made)

    actions.setPrompt(cell(0).id, 'Median')
    actions.run(cell(0).id)
    await flush()
    expect(cell(0).provenance?.prompt).toBe('Median')
  })

  it('runs queued cells one at a time, in order, with earlier cells as context', async () => {
    const order: string[] = []
    const { api, requests } = fakeApi(async (req) => {
      order.push(`start ${req.prompt}`)
      await flush()
      order.push(`end ${req.prompt}`)
      return result()
    })
    setApi(api)
    load(newNoteCell('# Intro'), newPromptCell('first'), newPromptCell('second'))
    actions.runAll()
    await flush()
    await flush()
    await flush()

    expect(order).toEqual(['start first', 'end first', 'start second', 'end second'])
    expect(requests[1].previousCells).toEqual([
      { kind: 'note', text: '# Intro' },
      { kind: 'prompt', text: 'first', code: 'x = 1\nx' },
    ])
  })

  it('marks later cells out of date when an earlier cell reruns', async () => {
    const { api } = fakeApi(() => result())
    setApi(api)
    load({ ...newPromptCell('a', 'a = 1'), state: 'done', executionCount: 1 }, { ...newPromptCell('b', 'b = a'), state: 'done', executionCount: 2 })
    actions.run(cell(0).id)
    await flush()
    expect(cell(1).state).toBe('stale')
  })

  it('keeps the cell unchanged and shows the message when nothing could run', async () => {
    const { api } = fakeApi(() => result({ ok: false, outputs: [], executionCount: null, error: 'Add an AI Gateway key in Settings to run prompts.' }))
    setApi(api)
    load(newPromptCell('Plot sales'))
    actions.run(cell(0).id)
    await flush()
    expect(cell(0)).toMatchObject({ code: '', state: 'idle' })
    expect(useNotebook.getState().messages[cell(0).id]).toContain('AI Gateway key')
  })

  it('keeps a prompt edited during the run, and regenerates it next time', async () => {
    let release!: () => void
    const { api, requests } = fakeApi((req) => new Promise((resolve) => (release = () => resolve(result({ code: `# for ${req.prompt}` })))))
    setApi(api)
    load(newPromptCell('Revenue by month'))
    actions.run(cell(0).id)
    await flush()
    actions.setPrompt(cell(0).id, 'Revenue by week')
    release()
    await flush()

    expect(cell(0)).toMatchObject({ prompt: 'Revenue by week', code: '# for Revenue by month', generatedFrom: 'Revenue by month', state: 'edited' })
    // History has the version that ran
    expect(cell(0).history[0]).toMatchObject({ prompt: 'Revenue by month', code: '# for Revenue by month' })
    actions.run(cell(0).id)
    await flush()
    release()
    await flush()
    expect(requests[1]).toMatchObject({ prompt: 'Revenue by week', generate: true })
    expect(cell(0)).toMatchObject({ generatedFrom: 'Revenue by week', state: 'done' })
  })

  it('keeps code edited during the run, and runs it next time', async () => {
    let release!: () => void
    const { api, requests } = fakeApi((req) => new Promise((resolve) => (release = () => resolve(result({ code: req.generate ? 'agent = 1' : req.code })))))
    setApi(api)
    load(newPromptCell('Make a number'))
    actions.run(cell(0).id)
    await flush()
    actions.setCode(cell(0).id, 'mine = 2')
    release()
    await flush()

    expect(cell(0)).toMatchObject({ code: 'mine = 2', codeEdited: true, generatedFrom: 'Make a number', state: 'edited' })
    actions.run(cell(0).id)
    await flush()
    release()
    await flush()
    expect(requests[1]).toMatchObject({ code: 'mine = 2', generate: false })
    expect(cell(0)).toMatchObject({ code: 'mine = 2', state: 'done' })
  })

  it('shows live progress from run events', async () => {
    let release!: () => void
    const { api } = fakeApi(
      (_req, emit) =>
        new Promise((resolve) => {
          emit({ type: 'status', text: 'Checking variables' })
          emit({ type: 'activity', item: { id: 't1', label: 'Checked variables', status: 'done' } })
          emit({ type: 'attempt', code: 'x' })
          emit({ type: 'output', output: { type: 'text', text: 'live' } })
          emit({ type: 'question', requestId: 'r1', question: 'Which table?', options: ['orders', 'refunds'] })
          release = () => resolve(result())
        }),
    )
    setApi(api)
    const off = api.onRunEvent((id, e) => actions.applyRunEvent(id, e))
    load(newPromptCell('Sum it'))
    actions.run(cell(0).id)
    await flush()

    const run = useNotebook.getState().runs[cell(0).id]
    expect(run).toMatchObject({ status: 'running', statusText: 'Checking variables', liveCode: 'x', liveOutputs: [{ type: 'text', text: 'live' }] })
    expect(run.question?.options).toEqual(['orders', 'refunds'])

    actions.answer(cell(0).id, 'r1', 'orders')
    expect(useNotebook.getState().runs[cell(0).id].question).toBeNull()
    release()
    await flush()
    off()
  })
})

describe('editing the notebook', () => {
  it('inserts, moves, deletes and restores cells', () => {
    load(newPromptCell('a'), newPromptCell('b'))
    const id = actions.insertCell(1, 'note')
    expect(useNotebook.getState().notebook.cells.map((c) => c.kind)).toEqual(['prompt', 'note', 'prompt'])
    expect(useNotebook.getState().selectedId).toBe(id)

    actions.moveCell(id, 1)
    expect(useNotebook.getState().notebook.cells[2].id).toBe(id)

    actions.deleteCell(id)
    expect(useNotebook.getState().notebook.cells).toHaveLength(2)
    expect(actions.undo()).toBe(true)
    expect(useNotebook.getState().notebook.cells[2].id).toBe(id)
  })
})

describe('undo and redo', () => {
  const ids = () => useNotebook.getState().notebook.cells.map((c) => c.id)

  it('takes back inserts, moves and deletes in order, and redoes them', () => {
    load(newPromptCell('a'), newPromptCell('b'))
    const [a, b] = ids()
    const note = actions.insertCell(1, 'note')
    actions.setNote(note, 'Typed after inserting')
    actions.moveCell(a, 1)
    actions.deleteCell(b)
    expect(ids()).toEqual([note, a])

    actions.undo()
    expect(ids()).toEqual([note, a, b])
    actions.undo()
    expect(ids()).toEqual([a, note, b])
    actions.undo()
    expect(ids()).toEqual([a, b])
    expect(actions.undo()).toBe(false)

    actions.redo()
    // The inserted cell comes back with what was typed into it
    expect(useNotebook.getState().notebook.cells[1]).toMatchObject({ id: note, markdown: 'Typed after inserting' })
    actions.redo()
    actions.redo()
    expect(ids()).toEqual([note, a])
    expect(actions.redo()).toBe(false)
  })

  it('switches a cell back from a note and forward again', () => {
    const original = { ...newPromptCell('Sum', 's = 1'), outputs: [{ type: 'text' as const, text: '1' }], state: 'done' as const, executionCount: 1 }
    load(original)
    actions.setKind(original.id, 'note')
    actions.undo()
    expect(cell(0)).toEqual(original)
    actions.redo()
    expect(useNotebook.getState().notebook.cells[0]).toMatchObject({ kind: 'note', markdown: 'Sum' })
  })

  it('undoes a correction and a restored revision without touching the outputs', () => {
    const rev = { at: 1, prompt: 'Churn', code: 'c = 0', interpretation: null, answer: null, edited: false }
    const outputs = [{ type: 'text' as const, text: '0.2' }]
    load({ ...newPromptCell('Churn rate', 'c = 1'), interpretation: 'Churned means [[cancelled]].', history: [rev], outputs, state: 'done', executionCount: 1 })
    const id = cell(0).id
    actions.correctAssumption(id, 'cancelled', 'gone')
    actions.restoreRevision(id, 1)
    expect(cell(0)).toMatchObject({ prompt: 'Churn', code: 'c = 0', interpretation: null })

    actions.undo()
    expect(cell(0)).toMatchObject({ prompt: 'Churn rate', code: 'c = 1', interpretation: 'Churned means [[gone]].' })
    actions.undo()
    expect(cell(0)).toMatchObject({ interpretation: 'Churned means [[cancelled]].', corrections: [], state: 'done' })
    expect(cell(0).outputs).toBe(outputs)
    actions.redo()
    expect(cell(0)).toMatchObject({ interpretation: 'Churned means [[gone]].', corrections: [{ from: 'cancelled', to: 'gone' }] })
  })

  it('never rolls back a run: an edit the run replaced is dropped', async () => {
    setApi(fakeApi(() => result({ interpretation: 'Churned means [[gone for good]].' })).api)
    load({ ...newPromptCell('Churn', 'c = 1'), interpretation: 'Churned means [[cancelled]].', state: 'done', executionCount: 1 })
    const id = cell(0).id
    actions.correctAssumption(id, 'cancelled', 'gone')
    actions.run(id)
    await flush()
    expect(cell(0).interpretation).toBe('Churned means [[gone for good]].')
    expect(actions.undo()).toBe(false)
    expect(cell(0).interpretation).toBe('Churned means [[gone for good]].')
  })

  it('keeps the last 100 edits and forgets them all when another notebook loads', () => {
    load(newPromptCell('a'), newPromptCell('b'))
    const [a] = ids()
    for (let i = 0; i < 105; i++) actions.moveCell(a, i % 2 ? -1 : 1)
    let undone = 0
    while (actions.undo()) undone++
    expect(undone).toBe(100)

    actions.moveCell(a, 1)
    load(newPromptCell('c'))
    expect(actions.undo()).toBe(false)
  })

  it('points the notice for a deleted cell at the same stack', () => {
    load(newPromptCell('a'), newPromptCell('b'))
    const [a, b] = ids()
    actions.deleteCell(a)
    const notice = useNotebook.getState().notice!
    expect(notice.text).toBe('Cell deleted')
    // Cmd+Z took it back, so the notice goes and its Undo can't take back anything else
    actions.undo()
    expect(useNotebook.getState().notice).toBeNull()
    actions.moveCell(b, -1)
    notice.undo!()
    expect(ids()).toEqual([b, a])
  })
})

describe('results that arrive late', () => {
  it('drops the result of a cell deleted while it ran, even after Undo brings it back', async () => {
    let release!: () => void
    const { api } = fakeApi(() => new Promise((resolve) => (release = () => resolve(result({ outputs: [{ type: 'text', text: 'late' }] })))))
    let interrupts = 0
    api.interrupt = async () => void interrupts++
    setApi(api)
    load(newPromptCell('Slow'))
    const id = cell(0).id
    actions.run(id)
    await flush()
    actions.deleteCell(id)
    expect(interrupts).toBe(1)
    actions.undo()
    release()
    await flush()
    expect(cell(0)).toMatchObject({ id, outputs: [], executionCount: null })
    expect(useNotebook.getState().runs).toEqual({})
    expect(useNotebook.getState().log).toEqual([])
  })

  it('ignores a title for a cell that is gone', () => {
    load(newPromptCell('a'))
    useNotebook.setState({ dirty: false })
    actions.applyRunEvent('no-such-cell', { type: 'title', title: 'Ghost', prompt: 'a' })
    expect(useNotebook.getState().dirty).toBe(false)
  })

  it('stops the running cell and drops its result when another notebook loads', async () => {
    let release!: () => void
    const { api } = fakeApi(() => new Promise((resolve) => (release = () => resolve(result()))))
    let interrupts = 0
    api.interrupt = async () => void interrupts++
    setApi(api)
    const same = newPromptCell('Slow')
    load(same, newPromptCell('Queued'))
    actions.runAll()
    await flush()
    // Reopening the same file brings back cells with the same ids
    load({ ...same })
    expect(interrupts).toBe(1)
    release()
    await flush()
    expect(cell(0)).toMatchObject({ outputs: [], executionCount: null, state: 'idle' })
    expect(useNotebook.getState()).toMatchObject({ runs: {}, messages: {}, log: [], dirty: false })
  })

  it('makes an empty prompt cell a note at once, and offers Undo only when something would be lost', () => {
    load(newPromptCell('Just an idea'), { ...newPromptCell('Sum', 's = 1'), outputs: [{ type: 'text', text: '1' }], state: 'done', executionCount: 1 })
    actions.setKind(cell(0).id, 'note')
    expect(useNotebook.getState().notebook.cells[0]).toMatchObject({ kind: 'note', markdown: 'Just an idea' })
    expect(useNotebook.getState().notice).toBeNull()

    const before = cell(1)
    actions.setKind(before.id, 'note')
    const notice = useNotebook.getState().notice!
    expect(notice.text).toBe('Made the cell a note')
    notice.undo!()
    expect(cell(1)).toEqual(before)
  })

  it('records a corrected assumption for the next run', () => {
    load({ ...newPromptCell('Churn', 'c = 1'), interpretation: 'Churned means [[cancelled]].', state: 'done', executionCount: 1 })
    actions.correctAssumption(cell(0).id, 'cancelled', 'cancelled and not reactivated')
    expect(cell(0)).toMatchObject({
      interpretation: 'Churned means [[cancelled and not reactivated]].',
      corrections: [{ from: 'cancelled', to: 'cancelled and not reactivated' }],
      state: 'edited',
    })
  })

  it('marks everything out of date after a kernel restart', async () => {
    const { api } = fakeApi(() => result())
    setApi(api)
    load({ ...newPromptCell('a', 'a = 1'), state: 'done', executionCount: 4 })
    await actions.restart()
    expect(cell(0)).toMatchObject({ state: 'stale', executionCount: null })
  })
})

describe('the environment view', () => {
  /** A fake whose listPackages() answers only when the test says, one call at a time. */
  function slowPackages() {
    const pending: ((version: string) => void)[] = []
    const { api } = fakeApi(() => result())
    api.listPackages = () =>
      new Promise((resolve) => {
        pending.push((version) => resolve({ python: '/usr/bin/python3', version, packages: [{ name: 'numpy', version: '2.1.0' }], error: null }))
      })
    setApi(api)
    return pending
  }
  const shown = () => useNotebook.getState().environment?.version

  beforeEach(() => {
    load(newPromptCell('Make x'))
    useNotebook.setState({ pane: null, variablesView: 'variables', environment: null, environmentLoading: false, environmentStale: false })
  })

  it('reads the libraries again after a restart while the view is showing', async () => {
    const pending = slowPackages()
    useNotebook.setState({ pane: 'variables', variablesView: 'environment' })
    const first = actions.loadEnvironment()
    pending[0]('3.12.0')
    await first
    expect(shown()).toBe('3.12.0')

    await actions.restart()
    expect(pending).toHaveLength(2)
    pending[1]('3.13.0')
    await flush()
    expect(shown()).toBe('3.13.0')
  })

  it('queues one more read when asked during a read, and shows only the newer answer', async () => {
    const pending = slowPackages()
    const first = actions.loadEnvironment()
    // The Python changes, twice, while the first read is still under way
    void actions.loadEnvironment()
    void actions.loadEnvironment()
    expect(pending).toHaveLength(1)
    pending[0]('3.12.0')
    await flush()
    expect(pending).toHaveLength(2)
    expect(shown()).toBeUndefined()
    expect(useNotebook.getState().environmentLoading).toBe(true)
    pending[1]('3.13.0')
    await first
    expect(shown()).toBe('3.13.0')
    expect(useNotebook.getState().environmentLoading).toBe(false)
    expect(pending).toHaveLength(2)
  })

  it('reads the libraries after a run only while they are on screen, and marks them stale otherwise', async () => {
    const pending = slowPackages()
    const first = actions.loadEnvironment()
    pending[0]('3.12.0')
    await first

    // The pane is closed
    actions.run(cell(0).id)
    await flush()
    expect(pending).toHaveLength(1)
    expect(useNotebook.getState().environmentStale).toBe(true)

    // The pane is open on the variables
    useNotebook.setState({ pane: 'variables', environmentStale: false })
    actions.run(cell(0).id)
    await flush()
    expect(pending).toHaveLength(1)
    expect(useNotebook.getState().environmentStale).toBe(true)

    // The libraries are on screen
    actions.showVariablesView('environment')
    actions.run(cell(0).id)
    await flush()
    expect(pending).toHaveLength(2)
    expect(useNotebook.getState().environmentStale).toBe(false)
  })

  it('never reads the libraries after a run or a restart when nobody has asked for them', async () => {
    const pending = slowPackages()
    useNotebook.setState({ pane: 'variables', variablesView: 'environment' })
    actions.run(cell(0).id)
    await flush()
    await actions.restart()
    expect(pending).toHaveLength(0)
  })
})

describe('the model list', () => {
  const cloudList = { models: [{ id: 'anthropic/claude-opus-5', name: 'Claude Opus 5', maker: 'Anthropic' }], error: null }

  function withModel(model: string) {
    const { api } = fakeApi(() => result())
    const updates: unknown[] = []
    api.listModels = async () => cloudList
    api.updateSettings = async (update) => {
      updates.push(update)
      return { ...fakeSettings(), model: 'anthropic/claude-opus-5' }
    }
    setApi(api)
    useNotebook.setState({ settings: { ...fakeSettings(), model }, models: null, notice: null })
    return updates
  }

  it("moves a saved model that Dalliance Cloud doesn't offer back to the default", async () => {
    const updates = withModel('anthropic/claude-fable-5.1')
    await actions.loadModels()
    expect(updates).toEqual([{ model: '' }])
    expect(useNotebook.getState().settings?.model).toBe('anthropic/claude-opus-5')
    expect(useNotebook.getState().notice?.text).toMatch(/claude-fable-5\.1 isn't offered on Dalliance Cloud/)
  })

  it('checks the saved model against a cached list too', async () => {
    const updates = withModel('anthropic/claude-opus-5')
    await actions.loadModels()
    // The model changes to one the service doesn't offer after the list was cached
    useNotebook.setState((s) => ({ settings: { ...s.settings!, model: 'anthropic/claude-fable-5.1' } }))
    await actions.loadModels()
    expect(updates).toEqual([{ model: '' }])
  })

  it('leaves an offered model alone', async () => {
    const updates = withModel('anthropic/claude-opus-5')
    await actions.loadModels()
    expect(updates).toEqual([])
  })

  it('moves a saved Pro model back to the default on Starter, and says how to upgrade', async () => {
    const updates = withModel('anthropic/claude-opus-5')
    const { api } = fakeApi(() => result())
    api.listModels = async () => ({ models: [{ ...cloudList.models[0], locked: true }], error: null, plan: 'starter' })
    api.updateSettings = async (update) => {
      updates.push(update)
      return fakeSettings()
    }
    setApi(api)
    await actions.loadModels()
    expect(updates).toEqual([{ model: '' }])
    expect(useNotebook.getState().settings?.model).toBe('anthropic/claude-sonnet-5.5')
    expect(useNotebook.getState().notice?.text).toBe('Claude Opus 5 is on Dalliance Pro, so the model is back to the default. Upgrade in Settings > Plan to use it.')
  })

  it('asks again once the plan changes, so an upgrade unlocks models', async () => {
    withModel('anthropic/claude-sonnet-5.5')
    let asked = 0
    const { api } = fakeApi(() => result())
    api.listModels = async () => (asked++, { models: [{ id: 'anthropic/claude-sonnet-5.5', name: 'Claude Sonnet 5.5', maker: 'Anthropic' }], error: null, plan: 'starter' })
    setApi(api)
    useNotebook.setState({ billing: onStarter() })
    await actions.loadModels()
    await actions.loadModels()
    expect(asked).toBe(1)
    useNotebook.setState({ billing: ON_PLAN })
    await actions.loadModels()
    expect(asked).toBe(2)
  })

  it("leaves the model alone when the list didn't load", async () => {
    const updates = withModel('anthropic/claude-fable-5.1')
    useNotebook.setState({ models: null })
    const { api } = fakeApi(() => result())
    api.listModels = async () => ({ models: [], error: 'Sign in to Dalliance.' })
    api.updateSettings = async (update) => {
      updates.push(update)
      return fakeSettings()
    }
    setApi(api)
    await actions.loadModels()
    expect(updates).toEqual([])
  })
})

describe("the notebook's costs", () => {
  it('adds up runs and cell names, keeps the total through Clear, and starts again for another notebook', async () => {
    const { api } = fakeApi(() => result({ cost: { generationIds: ['gen_1'], tokens: 1000 } }))
    api.countCredits = async (ids) => (ids.includes('gen_1') ? 2 : 0.5)
    setApi(api)
    load(newPromptCell('What is x?'))
    actions.run(cell(0).id)
    await flush()
    actions.applyRunEvent(cell(0).id, { type: 'title', title: 'X', prompt: 'What is x?', cost: { generationIds: ['gen_2'], tokens: 40 } })
    await flush()

    const { log, spend } = useNotebook.getState()
    expect(log[0].cost).toEqual({ credits: 2, tokens: 1000, counting: false })
    expect(spend).toEqual({ credits: 2.5, uncountedTokens: 0, counting: 0 })
    actions.clearLog()
    expect(useNotebook.getState().spend.credits).toBe(2.5)
    // A cell name for a cell that isn't there counts for nothing
    actions.applyRunEvent('no-such-cell', { type: 'title', title: 'Ghost', prompt: 'a', cost: { generationIds: ['gen_3'], tokens: 10 } })
    await flush()
    expect(useNotebook.getState().spend.credits).toBe(2.5)

    load(newPromptCell('Another'))
    expect(useNotebook.getState().spend).toEqual({ credits: 0, uncountedTokens: 0, counting: 0 })
  })

  it("drops credits that arrive after the notebook changed, and shows tokens for credits that never came", async () => {
    let arrive!: (credits: number | null) => void
    const { api } = fakeApi(() => result({ cost: { generationIds: ['gen_1'], tokens: 700 } }))
    api.countCredits = () => new Promise((resolve) => (arrive = resolve))
    setApi(api)
    load(newPromptCell('What is x?'))
    actions.run(cell(0).id)
    await flush()
    expect(useNotebook.getState().spend.counting).toBe(1)
    arrive(null)
    await flush()
    expect(useNotebook.getState().spend).toEqual({ credits: 0, uncountedTokens: 700, counting: 0 })
    expect(useNotebook.getState().log[0].cost).toEqual({ credits: null, tokens: 700, counting: false })

    actions.run(cell(0).id)
    await flush()
    load(newPromptCell('Another'))
    arrive(3)
    await flush()
    expect(useNotebook.getState().spend).toEqual({ credits: 0, uncountedTokens: 0, counting: 0 })
  })
})

describe("the notebook's pins", () => {
  const pins: Pins = { python: '3.11.9', packages: [{ name: 'pandas', version: '2.1.0' }], files: [{ path: 'visits.csv', size: 10, hash: 'sha256:a' }] }
  const changes: PinChange[] = [
    { kind: 'package', name: 'pandas', was: '2.1.0', now: '2.2.3' },
    { kind: 'file', path: 'visits.csv', change: 'contents' },
  ]

  it('checks them on open, without holding the notebook up, and shows what changed', async () => {
    const { api } = fakeApi(() => result())
    const asked: Pins[] = []
    api.checkPins = async (p) => {
      asked.push(p)
      return changes
    }
    setApi(api)
    actions.load({ cells: [newPromptCell('Load', 'x = 1')], pins }, '/tmp/trial.ipynb')
    expect(useNotebook.getState().screen).toBe('notebook')
    expect(useNotebook.getState().pinChanges).toEqual([])
    await flush()
    expect(asked).toEqual([pins])
    expect(useNotebook.getState().pinChanges).toEqual(changes)
    actions.dismissPinChanges()
    expect(useNotebook.getState().pinChanges).toEqual([])
  })

  it('never asks for a notebook saved before pins, and a failed check finds nothing', async () => {
    const { api } = fakeApi(() => result())
    let asked = 0
    api.checkPins = async () => {
      asked++
      throw new Error('no Python')
    }
    setApi(api)
    load(newPromptCell('Load', 'x = 1'))
    await flush()
    expect(asked).toBe(0)
    actions.load({ cells: [], pins }, null)
    expect(await actions.checkPins()).toEqual([])
    expect(useNotebook.getState().pinChanges).toEqual([])
  })

  it('returns the changes to a caller, such as Verify, and drops a check another notebook overtook', async () => {
    const { api } = fakeApi(() => result())
    let answer!: (c: PinChange[]) => void
    api.checkPins = () => new Promise((resolve) => (answer = resolve))
    setApi(api)
    actions.load({ cells: [], pins }, null)
    load(newNoteCell('Another notebook'))
    answer(changes)
    await flush()
    expect(useNotebook.getState().pinChanges).toEqual([])

    actions.load({ cells: [], pins }, null)
    const checking = actions.checkPins()
    answer(changes)
    expect(await checking).toEqual(changes)
    expect(useNotebook.getState().pinChanges).toEqual(changes)
  })

  it('keeps the pins a save recorded, without marking the notebook changed', () => {
    load(newPromptCell('Load', 'x = 1'))
    actions.markSaved('/tmp/trial.ipynb', pins)
    expect(useNotebook.getState()).toMatchObject({ path: '/tmp/trial.ipynb', dirty: false, notebook: { pins } })
    actions.markSaved('/tmp/trial.ipynb', null)
    expect(useNotebook.getState().notebook).not.toHaveProperty('pins')
    actions.renamed('/tmp/named.ipynb', true, pins)
    expect(useNotebook.getState().notebook.pins).toEqual(pins)
  })
})
