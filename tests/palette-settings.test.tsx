import { afterEach, describe, expect, test } from 'bun:test'
import { getCommandEntries, type ActionContext } from '../src/app/action-catalog'
import { AppMode, ViewMode } from '../src/app/app-mode'
import { rankPaletteEntries, SETTINGS_CATEGORY } from '../src/app/command-search'
import { PendingClose } from '../src/app/pending-close'
import { getDefaultConfig } from '../src/config'
import { getSettingsEntries } from '../src/settings/settings-view'
import { selectedRows } from './fixtures/selection'
import { renderSessionScreen } from './fixtures/session-screen'

const HOME = '/home/tester'

const context: ActionContext = {
  appMode: AppMode.Normal,
  viewMode: ViewMode.Sessions,
  keybindMode: 'vim',
  prefixKey: 'ctrl+x',
  backend: { kind: 'herdr', capabilities: { previousWorkspace: false } },
  agentCount: 0,
  target: { kind: 'none' },
  marked: new Map(),
  pendingClose: PendingClose.none,
}

const commands = getCommandEntries(context)
const settings = getSettingsEntries(getDefaultConfig(HOME), HOME)

function rank(query: string) {
  return rankPaletteEntries(commands, settings, query).map(entry => [
    entry.kind,
    entry.category,
    entry.title,
  ])
}

describe('settings in the command palette', () => {
  test('an empty query lists the commands only, as before', () => {
    expect(
      rankPaletteEntries(commands, settings, '').every(entry => entry.kind === 'command')
    ).toBe(true)
  })

  test('a query finds settings, listed after the commands under their own heading', () => {
    const ranked = rank('theme')
    const firstSetting = ranked.findIndex(([kind]) => kind === 'setting')

    expect(ranked[0]).toEqual(['command', 'Direct', 'Themes'])
    expect(firstSetting).toBeGreaterThan(0)
    expect(ranked.slice(firstSetting).every(([kind]) => kind === 'setting')).toBe(true)
    expect(ranked.slice(firstSetting).map(([, category]) => category)).toContain(SETTINGS_CATEGORY)
    expect(ranked).toContainEqual(['setting', SETTINGS_CATEGORY, 'Theme'])
  })

  test('a setting is found by its title and keywords, with its value shown', () => {
    const [sort] = rankPaletteEntries(commands, settings, 'sort order').filter(
      entry => entry.kind === 'setting'
    )

    expect(sort?.title).toBe('Sort order')
    expect(sort?.keybind).toBe('live first')
    expect(rank('favorites')).toContainEqual(['setting', SETTINGS_CATEGORY, 'Pinned sessions'])
  })

  test('the Settings heading alone does not list every setting', () => {
    expect(rank('settings')).toEqual([['command', 'Direct', 'Open settings']])
  })
})

let screen: Awaited<ReturnType<typeof renderSessionScreen>> | undefined

afterEach(() => {
  const fixture = screen
  screen = undefined
  fixture?.destroy()
})

describe('running a setting from the command palette', () => {
  test('a choice opens its picker, and esc steps back to Settings on that row', async () => {
    screen = await renderSessionScreen({ width: 100, height: 30 })
    await screen.pressKey('p', { ctrl: true })
    await screen.replaceQuery('sort order')
    await screen.settle()

    const frame = await screen.frame()
    expect(frame).toMatch(/Settings\s*│/)
    expect(frame).toContain('Sort order')

    // The best match is a setting; move to it in case a command also matched.
    for (let step = 0; step < 6; step += 1) {
      if ((await selectedRows(screen)).some(row => row.includes('Sort order'))) break
      await screen.pressKey('ARROW_DOWN')
    }

    await screen.pressKey('RETURN')
    await screen.settle()
    expect(await screen.frame()).toContain('┌─ Sort order')

    await screen.pressKey('ESCAPE')
    await screen.settle()

    expect(await screen.frame()).toContain('┌─ Settings')
    expect((await selectedRows(screen)).some(row => row.includes('Sort order'))).toBe(true)
  })

  test('a list opens its list pane straight away', async () => {
    screen = await renderSessionScreen({ width: 100, height: 30 })
    await screen.pressKey('p', { ctrl: true })
    await screen.replaceQuery('pinned sessions')
    await screen.settle()

    for (let step = 0; step < 6; step += 1) {
      if ((await selectedRows(screen)).some(row => row.includes('Pinned sessions'))) break
      await screen.pressKey('ARROW_DOWN')
    }

    await screen.pressKey('RETURN')
    await screen.settle()

    expect(await screen.frame()).toContain('┌─ Pinned sessions')
  })
})
