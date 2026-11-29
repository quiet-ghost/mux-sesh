import { describe, expect, test } from 'bun:test'
import { normalizeConfig, serializeConfig } from '../src/config'
import { ConfigDocument } from '../src/config/config-document'
import { PinnedSession } from '../src/config/pinned-sessions'
import { orderSessionItems } from '../src/items/order'
import type { Item } from '../src/items/item'
import * as Schema from 'effect/Schema'

const HOME = '/home/tester'

function tmux(title: string): Item {
  return {
    title,
    desc: '',
    path: `/fixture/${title}`,
    isSession: true,
    itemKind: 'tmux',
    backend: 'tmux',
    sessionId: `$${title}`,
  }
}

function herdr(id: string, title: string): Item {
  return {
    title,
    desc: '',
    path: `/fixture/${title}`,
    isSession: true,
    itemKind: 'herdr',
    backend: 'herdr',
    sessionId: id,
  }
}

function herdrAgent(id: string, title: string): Item {
  return { ...herdr(id, title), target: { kind: 'agent', tabId: `${id}:1`, paneId: `${id}-1` } }
}

describe('pinned sessions', () => {
  test('a Herdr workspace is pinned by ID and anything else by name', () => {
    expect(PinnedSession.forItem(herdr('w3', 'dev'))).toEqual(
      PinnedSession.herdrWorkspace('w3', 'dev')
    )
    expect(PinnedSession.forItem(tmux('main'))).toEqual(PinnedSession.named('main'))
    // An agent pane shares its workspace's ID, but pinning it is not pinning the workspace.
    expect(PinnedSession.forItem(herdrAgent('w3', 'claude'))).toEqual(PinnedSession.named('claude'))
  })

  test('a Herdr pin matches its workspace whatever its label, and not the agents inside it', () => {
    const pin = PinnedSession.herdrWorkspace('w3', 'dev')

    expect(PinnedSession.matches(pin, herdr('w3', 'mux-sesh'))).toBe(true)
    expect(PinnedSession.matches(pin, herdr('w4', 'dev'))).toBe(false)
    expect(PinnedSession.matches(pin, herdrAgent('w3', 'claude'))).toBe(false)
    expect(PinnedSession.matches(pin, tmux('dev'))).toBe(false)
  })

  test('toggling appends a pin in order and unpinning drops every pin holding the row', () => {
    const main = PinnedSession.named('main')

    expect(PinnedSession.toggle([main], herdr('w3', 'dev'))).toEqual({
      kind: 'pinned',
      pin: PinnedSession.herdrWorkspace('w3', 'dev'),
      pins: [main, PinnedSession.herdrWorkspace('w3', 'dev')],
    })

    // A name pin from before pins were kept by ID still unpins its workspace.
    expect(PinnedSession.toggle([main, PinnedSession.named('dev')], herdr('w3', 'dev'))).toEqual({
      kind: 'unpinned',
      pins: [main],
    })
  })

  test('a rename moves a Herdr pin to the new name even when the old name is shared', () => {
    const renamed = herdr('w1', 'api')
    const pins = [PinnedSession.herdrWorkspace('w1', 'api'), PinnedSession.named('other')]

    expect(
      PinnedSession.afterRename(pins, renamed, 'api-old', [renamed, herdr('w2', 'api')])
    ).toEqual({
      kind: 'moved',
      pinnedSessions: [PinnedSession.herdrWorkspace('w1', 'api-old'), PinnedSession.named('other')],
    })
  })

  test('pinned rows follow pin order and a row held by two pins is listed once', () => {
    const items = [tmux('side'), herdr('w3', 'mux-sesh'), tmux('main')]

    const ordered = orderSessionItems(items, 'live-first', [
      PinnedSession.herdrWorkspace('w3', 'dev'),
      PinnedSession.named('mux-sesh'),
      PinnedSession.named('main'),
    ])

    expect(ordered.map(item => [item.title, item.isPinned])).toEqual([
      ['mux-sesh', true],
      ['main', true],
      ['side', false],
    ])
  })
})

describe('upgrading name pins saved before 2.0.3', () => {
  test('a name only one Herdr workspace has moves to its ID in the same place', () => {
    const pins = [
      PinnedSession.named('boot'),
      PinnedSession.named('main'),
      PinnedSession.named('~'),
    ]

    const items = [herdr('w1', 'boot'), tmux('main'), herdr('w7', '~'), herdrAgent('w7', 'claude')]

    expect(PinnedSession.upgrade(pins, items)).toEqual({
      kind: 'upgraded',
      pins: [
        PinnedSession.herdrWorkspace('w1', 'boot'),
        PinnedSession.named('main'),
        PinnedSession.herdrWorkspace('w7', '~'),
      ],
      fixed: [PinnedSession.herdrWorkspace('w1', 'boot'), PinnedSession.herdrWorkspace('w7', '~')],
    })
  })

  test('a name several rows share, or no row has, is left alone', () => {
    const pins = [PinnedSession.named('api'), PinnedSession.named('gone')]
    const items = [herdr('w1', 'api'), herdr('w2', 'api')]

    expect(PinnedSession.upgrade(pins, items)).toEqual({ kind: 'none' })
    expect(
      PinnedSession.upgrade([PinnedSession.named('api')], [herdr('w1', 'api'), tmux('api')])
    ).toEqual({ kind: 'none' })
  })

  test('a name pin left over from pinning again keeps its place and drops the newer duplicate', () => {
    const pins = [
      PinnedSession.named('~'),
      PinnedSession.named('boot'),
      PinnedSession.herdrWorkspace('w7', '~'),
    ]

    expect(PinnedSession.upgrade(pins, [herdr('w7', '~'), tmux('boot')])).toEqual({
      kind: 'upgraded',
      pins: [PinnedSession.herdrWorkspace('w7', '~'), PinnedSession.named('boot')],
      fixed: [],
    })
  })

  test('pins already by ID are not touched', () => {
    const pins = [PinnedSession.herdrWorkspace('w1', 'boot')]

    expect(PinnedSession.upgrade(pins, [herdr('w1', 'renamed')])).toEqual({ kind: 'none' })
  })
})

describe('pinned sessions in the config file', () => {
  test('reads names and Herdr pin objects, skipping duplicates and unusable entries', () => {
    const config = normalizeConfig(
      {
        pinned_sessions: [
          'main',
          { herdr_workspace: 'w3', name: 'dev' },
          'main',
          { herdr_workspace: 'w3', name: 'dev again' },
          { herdr_workspace: '', name: 'blank' },
          42,
        ],
      },
      HOME
    )

    expect(config.pinnedSessions).toEqual([
      PinnedSession.named('main'),
      PinnedSession.herdrWorkspace('w3', 'dev'),
    ])
  })

  test('writes names as strings and Herdr pins as objects the schema accepts', () => {
    const config = normalizeConfig(
      { pinned_sessions: ['main', { herdr_workspace: 'w3', name: 'dev' }] },
      HOME
    )

    const written = serializeConfig(config).pinned_sessions ?? []

    expect(written).toEqual(['main', { herdr_workspace: 'w3', name: 'dev' }])
    expect(Schema.is(ConfigDocument)({ pinned_sessions: written })).toBe(true)
    expect(normalizeConfig({ pinned_sessions: written }, HOME).pinnedSessions).toEqual(
      config.pinnedSessions
    )
  })

  test('a malformed Herdr pin is a config error, not silently dropped', () => {
    expect(Schema.is(ConfigDocument)({ pinned_sessions: [{ herdr_workspace: 'w3' }] })).toBe(false)
  })
})
