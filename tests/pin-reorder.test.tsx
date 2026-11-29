import { afterEach, describe, expect, test } from 'bun:test'
import type { Config, PinnedSession } from '../src/config/config-model'
import type { LiveWorkspace } from '../src/multiplexer'
import { listRow, selectedRowText } from './fixtures/selection'
import { renderSessionScreen } from './fixtures/session-screen'

function workspace(id: string, title: string): LiveWorkspace {
  return { backend: 'herdr', id, title, path: `/fixture/${title}`, isActive: false, unitCount: 1 }
}

const workspaces = [
  workspace('w1', 'alpha'),
  workspace('w2', 'beta'),
  workspace('w3', 'gamma'),
  workspace('w4', 'delta'),
]

const alpha: PinnedSession = { kind: 'herdr', workspaceId: 'w1', name: 'alpha' }
const beta: PinnedSession = { kind: 'herdr', workspaceId: 'w2', name: 'beta' }
const gone: PinnedSession = { kind: 'name', name: 'gone' }
const gamma: PinnedSession = { kind: 'herdr', workspaceId: 'w3', name: 'gamma' }

// The pinned rows in the order the screen lists them.
function pinnedRows(frame: string): string[] {
  const lines = frame.split('\n')
  const start = lines.findIndex(line => /^ Pinned(\s{2,}|$)/.test(line))
  const rows: string[] = []

  for (const line of lines.slice(start + 1)) {
    const row = /^ {3}[●○] (\S+)/.exec(line)

    if (!row?.[1]) break
    rows.push(row[1])
  }

  return rows
}

let screen: Awaited<ReturnType<typeof renderSessionScreen>> | undefined

afterEach(() => {
  const fixture = screen
  screen = undefined
  fixture?.destroy()
})

async function render(pins: PinnedSession[], keybindMode: 'vim' | 'standard' = 'vim') {
  const saved: Config[] = []

  screen = await renderSessionScreen(
    { width: 100, height: 20 },
    {
      workspaces,
      keybindMode,
      config: { pinnedSessions: pins },
      saveConfig: async config => {
        saved.push(config)
      },
    }
  )
  await screen.settle()

  return { screen, saved }
}

describe('moving pinned sessions from the session list', () => {
  test('shift+down moves the pinned row past the next one and the cursor follows it', async () => {
    const { screen, saved } = await render([alpha, beta, gamma])
    expect(await selectedRowText(screen)).toMatch(listRow('. alpha'))

    await screen.pressKey('ARROW_DOWN', { shift: true })
    await screen.settle()

    expect(saved.map(config => config.pinnedSessions)).toEqual([[beta, alpha, gamma]])
    expect(pinnedRows(await screen.frame())).toEqual(['beta', 'alpha', 'gamma'])
    expect(await selectedRowText(screen)).toMatch(listRow('. alpha'))
  })

  test('a move skips pins of sessions that are not running', async () => {
    const { screen, saved } = await render([alpha, gone, beta])

    await screen.pressKey('ARROW_DOWN', { shift: true })
    await screen.settle()

    expect(saved.map(config => config.pinnedSessions)).toEqual([[gone, beta, alpha]])
    expect(pinnedRows(await screen.frame())).toEqual(['beta', 'alpha'])
  })

  test('shift+up on the first pinned row stays put and says so', async () => {
    const { screen, saved } = await render([alpha, beta])

    await screen.pressKey('ARROW_UP', { shift: true })
    await screen.settle()

    expect(saved).toEqual([])
    expect(await screen.frame()).toContain("'alpha' is already first in Pinned")
  })

  test('a row that is not pinned cannot move', async () => {
    const { screen, saved } = await render([alpha])

    await screen.pressKey('ARROW_DOWN')
    await screen.settle()
    await screen.pressKey('ARROW_UP', { shift: true })
    await screen.settle()

    expect(saved).toEqual([])
    expect(await screen.frame()).toContain('Pin this session first to move it up')
  })

  test('standard mode moves pins while the search is empty, and not while it filters', async () => {
    const { screen, saved } = await render([alpha, beta], 'standard')

    await screen.pressKey('ARROW_DOWN', { shift: true })
    await screen.settle()
    expect(saved.map(config => config.pinnedSessions)).toEqual([[beta, alpha]])

    await screen.typeText('al')
    await screen.settle()
    await screen.pressKey('ARROW_UP', { shift: true })
    await screen.settle()

    expect(saved).toHaveLength(1)
    expect(await screen.frame()).toContain('Clear the search to move pinned sessions')
  })
})
