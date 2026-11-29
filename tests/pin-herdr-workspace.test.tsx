import { afterEach, describe, expect, test } from 'bun:test'
import { basename } from 'path'
import type { Config, PinnedSession } from '../src/config/config-model'
import { MultiplexerError, type LiveWorkspace, type WorkspaceRef } from '../src/multiplexer'
import { unsupportedBackend } from './fixtures/fake-backend'
import { listRow, selectedRowText } from './fixtures/selection'
import { renderSessionScreen } from './fixtures/session-screen'

// Herdr labels a workspace with its custom name, or else with the basename of its root pane's
// cwd, so the label of an unnamed workspace changes whenever that pane changes directory.
interface FakeWorkspace {
  readonly id: string
  cwd: string
  customName?: string
}

function herdrLike(entries: FakeWorkspace[], renameFails = false) {
  const renames: Array<[string, string]> = []
  const saved: Config[] = []

  const label = (entry: FakeWorkspace) => entry.customName ?? basename(entry.cwd)

  const backend = unsupportedBackend({
    kind: 'herdr',
    capabilities: { previousWorkspace: false },
    list: async (): Promise<LiveWorkspace[]> =>
      entries.map(entry => ({
        backend: 'herdr',
        id: entry.id,
        title: label(entry),
        path: entry.cwd,
        isActive: entry.id === 'w3',
        unitCount: 1,
      })),
    current: async () => ({ backend: 'herdr', id: 'w3', title: 'dev' }),
    details: async workspace => ({
      workspace,
      isActive: false,
      unitLabel: 'Tabs',
      units: [],
      agents: [],
    }),
    rename: async (workspace: WorkspaceRef, title: string) => {
      renames.push([workspace.id, title])

      if (renameFails) throw new MultiplexerError('server-stopped', 'Herdr server stopped')
      const entry = entries.find(candidate => candidate.id === workspace.id)

      if (entry) entry.customName = title

      return { backend: 'herdr', id: workspace.id, title }
    },
  })

  return {
    backend,
    renames,
    saved,
    saveConfig: async (config: Config) => {
      saved.push(config)
    },
  }
}

function moveDirectory(entries: FakeWorkspace[], id: string, cwd: string): void {
  const entry = entries.find(candidate => candidate.id === id)

  if (!entry) throw new Error(`No fake workspace ${id}`)
  entry.cwd = cwd
}

function workspaces(): FakeWorkspace[] {
  return [
    { id: 'w1', cwd: '/fixture/alpha', customName: 'alpha' },
    { id: 'w2', cwd: '/fixture/beta', customName: 'beta' },
    // Opened from inside Herdr, so it has no custom name.
    { id: 'w3', cwd: '/fixture/dev' },
  ]
}

// The section header a row is listed under, read from the rendered frame.
function sectionOf(frame: string, title: string): string | undefined {
  let section: string | undefined
  const row = new RegExp(`[●○] ${title}(\\s|$)`)

  for (const line of frame.split('\n')) {
    // The details panel may share the header's line on a wide screen.
    const header = /^ (Pinned|Live|Configured)(\s{2,}|$)/.exec(line)

    if (header) section = header[1]
    else if (row.test(line)) return section
  }

  return undefined
}

let screen: Awaited<ReturnType<typeof renderSessionScreen>> | undefined

afterEach(() => {
  const fixture = screen
  screen = undefined
  fixture?.destroy()
})

describe('name pins saved before 2.0.3', () => {
  test('move to their Herdr workspace in place on startup, and the names are fixed', async () => {
    const entries = workspaces()
    const herdr = herdrLike(entries)

    screen = await renderSessionScreen(
      { width: 160, height: 20 },
      {
        backend: herdr.backend,
        saveConfig: herdr.saveConfig,
        config: {
          pinnedSessions: [
            { kind: 'name', name: 'dev' },
            { kind: 'name', name: 'gone' },
          ],
        },
      }
    )
    await screen.settle()

    expect(herdr.saved.map(config => config.pinnedSessions)).toEqual([
      [
        { kind: 'herdr', workspaceId: 'w3', name: 'dev' },
        { kind: 'name', name: 'gone' },
      ],
    ])
    expect(herdr.renames).toEqual([['w3', 'dev']])
    expect(await screen.frame()).toContain('1 pinned Herdr workspace now stays pinned')

    moveDirectory(entries, 'w3', '/fixture/dev/mux-sesh')
    await screen.refresh()

    expect(sectionOf(await screen.frame(), 'dev')).toBe('Pinned')
  })

  test('a name two workspaces share is left alone', async () => {
    const entries: FakeWorkspace[] = [
      { id: 'w1', cwd: '/fixture/a/api' },
      { id: 'w2', cwd: '/fixture/b/api' },
      { id: 'w3', cwd: '/fixture/dev', customName: 'dev' },
    ]

    const herdr = herdrLike(entries)

    screen = await renderSessionScreen(
      { width: 80, height: 20 },
      {
        backend: herdr.backend,
        saveConfig: herdr.saveConfig,
        config: { pinnedSessions: [{ kind: 'name', name: 'api' }] },
      }
    )
    await screen.settle()

    expect(herdr.saved).toEqual([])
    expect(herdr.renames).toEqual([])
  })
})

describe('pinning a Herdr workspace', () => {
  test('pins it by ID and fixes its name, so a directory change keeps it pinned and named', async () => {
    const entries = workspaces()
    const herdr = herdrLike(entries)

    screen = await renderSessionScreen(
      { width: 80, height: 20 },
      { backend: herdr.backend, saveConfig: herdr.saveConfig }
    )
    await screen.settle()
    expect(await selectedRowText(screen)).toMatch(listRow('. dev'))

    await screen.pressKey('f', { ctrl: true })
    await screen.settle()

    expect(herdr.saved.map(config => config.pinnedSessions)).toEqual([
      [{ kind: 'herdr', workspaceId: 'w3', name: 'dev' }],
    ])
    expect(herdr.renames).toEqual([['w3', 'dev']])

    moveDirectory(entries, 'w3', '/fixture/dev/mux-sesh')
    await screen.refresh()
    const frame = await screen.frame()

    expect(sectionOf(frame, 'dev')).toBe('Pinned')
    expect(sectionOf(frame, 'alpha')).toBe('Live')
  })

  test('a Herdr pin follows its workspace by ID whatever its label', async () => {
    const entries = workspaces()
    const herdr = herdrLike(entries)
    const pin: PinnedSession = { kind: 'herdr', workspaceId: 'w3', name: 'dev' }
    moveDirectory(entries, 'w3', '/fixture/dev/mux-sesh')

    screen = await renderSessionScreen(
      { width: 80, height: 20 },
      { backend: herdr.backend, saveConfig: herdr.saveConfig, config: { pinnedSessions: [pin] } }
    )
    await screen.settle()
    expect(sectionOf(await screen.frame(), 'mux-sesh')).toBe('Pinned')
  })

  test('unpinning removes the pin and leaves the name alone', async () => {
    const herdr = herdrLike(workspaces())
    const pin: PinnedSession = { kind: 'herdr', workspaceId: 'w3', name: 'dev' }

    screen = await renderSessionScreen(
      { width: 80, height: 20 },
      { backend: herdr.backend, saveConfig: herdr.saveConfig, config: { pinnedSessions: [pin] } }
    )
    await screen.settle()
    await screen.pressKey('f', { ctrl: true })
    await screen.settle()

    expect(herdr.saved.map(config => config.pinnedSessions)).toEqual([[]])
    expect(herdr.renames).toEqual([])
  })

  test('a name that cannot be fixed keeps the pin and says the name may still change', async () => {
    const herdr = herdrLike(workspaces(), true)

    screen = await renderSessionScreen(
      { width: 160, height: 20 },
      { backend: herdr.backend, saveConfig: herdr.saveConfig }
    )
    await screen.settle()
    await screen.pressKey('f', { ctrl: true })
    await screen.settle()

    expect(herdr.saved.map(config => config.pinnedSessions)).toEqual([
      [{ kind: 'herdr', workspaceId: 'w3', name: 'dev' }],
    ])
    expect(await screen.frame()).toContain('may still follow its directory')
  })
})
