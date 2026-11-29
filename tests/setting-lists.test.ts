import { describe, expect, test } from 'bun:test'
import { getDefaultConfig } from '../src/config'
import { StringList, type ListContext } from '../src/settings/setting-lists'
import type { Config } from '../src/config/config-model'
import type { Item } from '../src/items/item'
import { PinnedSession } from '../src/config/pinned-sessions'

const HOME = '/home/tester'

function config(overrides: Partial<Config> = {}): Config {
  return { ...getDefaultConfig(HOME), ...overrides }
}

function live(title: string): Item {
  return { title, desc: '', path: `/tmp/${title}`, isSession: true, itemKind: 'tmux' }
}

function project(path: string): Item {
  return { title: path, desc: '', path, isSession: false }
}

const CONTEXT: ListContext = {
  liveSessions: [live('scratch-1'), live('scratch-notes'), live('api')],
  pinnedSessions: [],
  projects: [project(`${HOME}/dev/a`), project(`${HOME}/dev/b`), project(`${HOME}/devx/c`)],
  folderExists: path => path === `${HOME}/dev` || path === `${HOME}/empty`,
}

function changed(change: ReturnType<typeof StringList.add>): Config {
  if (change.kind !== 'changed') throw new Error(`Expected a change, got ${change.kind}`)

  return change.config
}

describe('string list edits', () => {
  test('adding appends the trimmed value', () => {
    const next = changed(
      StringList.add(config({ hiddenSessions: ['_popup'] }), 'hiddenSessions', ' scratch-* ', HOME)
    )

    expect(next.hiddenSessions).toEqual(['_popup', 'scratch-*'])
  })

  test('a folder is stored with ~ expanded', () => {
    const next = changed(
      StringList.add(config({ projectPaths: [] }), 'projectPaths', '~/work', HOME)
    )

    expect(next.projectPaths).toEqual([`${HOME}/work`])
  })

  test('an empty value is required and saves nothing', () => {
    expect(StringList.add(config(), 'hiddenSessions', '   ', HOME)).toEqual({
      kind: 'invalid',
      message: 'A pattern is required',
    })
  })

  test('a duplicate is refused, folders compared after ~ expansion', () => {
    expect(StringList.add(config(), 'projectPaths', '~/dev/', HOME)).toEqual({
      kind: 'invalid',
      message: '~/dev is already in the list',
    })

    expect(
      StringList.add(
        config({ pinnedSessions: [PinnedSession.named('api')] }),
        'pinnedSessions',
        'api',
        HOME
      )
    ).toEqual({ kind: 'invalid', message: 'api is already in the list' })
  })

  test('editing replaces one value and may keep its own value', () => {
    const before = config({ hiddenSessions: ['a', 'b'] })

    expect(
      changed(StringList.replace(before, 'hiddenSessions', 1, 'c', HOME)).hiddenSessions
    ).toEqual(['a', 'c'])

    expect(StringList.replace(before, 'hiddenSessions', 1, 'b', HOME)).toEqual({
      kind: 'unchanged',
    })

    expect(StringList.replace(before, 'hiddenSessions', 1, 'a', HOME)).toEqual({
      kind: 'invalid',
      message: 'a is already in the list',
    })
  })

  test('removing and moving keep the other values in order', () => {
    const a = PinnedSession.named('a')
    const b = PinnedSession.named('b')
    const c = PinnedSession.named('c')
    const before = config({ pinnedSessions: [a, b, c] })

    expect(changed(StringList.remove(before, 'pinnedSessions', 1, HOME)).pinnedSessions).toEqual([
      a,
      c,
    ])

    expect(changed(StringList.move(before, 'pinnedSessions', 0, 1, HOME)).pinnedSessions).toEqual([
      b,
      a,
      c,
    ])

    expect(StringList.move(before, 'pinnedSessions', 0, -1, HOME)).toEqual({ kind: 'unchanged' })
    expect(StringList.move(before, 'pinnedSessions', 2, 1, HOME)).toEqual({ kind: 'unchanged' })
  })

  test('a typed draft is checked before it is applied', () => {
    const before = config({ hiddenSessions: ['_popup'] })

    expect(StringList.check(before, 'hiddenSessions', '', HOME, CONTEXT)).toEqual({ kind: 'empty' })
    expect(StringList.check(before, 'hiddenSessions', 'scratch-*', HOME, CONTEXT)).toEqual({
      kind: 'ok',
    })

    expect(StringList.check(before, 'hiddenSessions', '_popup', HOME, CONTEXT)).toEqual({
      kind: 'invalid',
      message: '_popup is already in the list',
    })

    expect(StringList.check(config(), 'projectPaths', '~/nowhere', HOME, CONTEXT)).toEqual({
      kind: 'warning',
      message: '~/nowhere does not exist yet; it is scanned once it does',
    })
  })
})

describe('string list rows', () => {
  test('hidden patterns count the live sessions they hide', () => {
    expect(StringList.status('hiddenSessions', 'scratch-*', CONTEXT)).toBe('hides 2')
    expect(StringList.status('hiddenSessions', '_popup', CONTEXT)).toBe('hides 0')
    expect(StringList.detail('hiddenSessions', 'scratch-*', CONTEXT)).toBe(
      'Hides scratch-1 and scratch-notes'
    )
    expect(StringList.detail('hiddenSessions', '_popup', CONTEXT)).toBe('Hides no live session')
  })

  test('folders count their projects or say they are missing', () => {
    expect(StringList.status('projectPaths', `${HOME}/dev`, CONTEXT)).toBe('2 projects')
    expect(StringList.status('projectPaths', `${HOME}/empty`, CONTEXT)).toBe('no projects')
    expect(StringList.status('projectPaths', `${HOME}/gone`, CONTEXT)).toBe('missing')
    expect(StringList.display('projectPaths', `${HOME}/dev`, HOME)).toBe('~/dev')
  })

  test('pins that are not running say so', () => {
    expect(StringList.status('pinnedSessions', 'api', CONTEXT)).toBe('')
    expect(StringList.status('pinnedSessions', 'gone', CONTEXT)).toBe('not running')
  })

  test('a Herdr pin is listed by name and edited whole, keeping its workspace ID', () => {
    const herdr = PinnedSession.herdrWorkspace('w3', 'dev')
    const main = PinnedSession.named('main')
    const before = config({ pinnedSessions: [main, herdr] })

    expect(StringList.items(before, 'pinnedSessions')).toEqual(['main', 'dev'])
    expect(changed(StringList.move(before, 'pinnedSessions', 1, -1, HOME)).pinnedSessions).toEqual([
      herdr,
      main,
    ])
    expect(changed(StringList.remove(before, 'pinnedSessions', 0, HOME)).pinnedSessions).toEqual([
      herdr,
    ])
    expect(StringList.replace(before, 'pinnedSessions', 1, 'dev', HOME)).toEqual({
      kind: 'unchanged',
    })
    // Typing another name pins that name instead.
    expect(
      changed(StringList.replace(before, 'pinnedSessions', 1, 'api', HOME)).pinnedSessions
    ).toEqual([main, PinnedSession.named('api')])
  })

  test('a Herdr pin is running while its workspace is, whatever its label', () => {
    const workspace: Item = {
      title: 'mux-sesh',
      desc: '',
      path: '/fixture/dev/mux-sesh',
      isSession: true,
      itemKind: 'herdr',
      backend: 'herdr',
      sessionId: 'w3',
    }

    const context: ListContext = {
      ...CONTEXT,
      liveSessions: [workspace],
      pinnedSessions: [PinnedSession.herdrWorkspace('w3', 'dev')],
    }

    expect(StringList.status('pinnedSessions', 'dev', context)).toBe('')
  })
})
