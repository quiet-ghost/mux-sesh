import { getItemKey } from '../multiplexer/items'
import type { Item } from '../items/item'
import type { PinnedSession as Pin } from './config-model'

export type PinnedSession = Pin

export type PinAfterRename =
  | { readonly kind: 'none' }
  | { readonly kind: 'moved'; readonly pinnedSessions: readonly PinnedSession[] }
  // Another live session still has the old name, so the name pin may be meant for it.
  | { readonly kind: 'ambiguous' }

export type PinToggle =
  | { readonly kind: 'pinned'; readonly pin: PinnedSession; readonly pins: PinnedSession[] }
  | { readonly kind: 'unpinned'; readonly pins: PinnedSession[] }

function named(name: string): PinnedSession {
  return { kind: 'name', name }
}

function herdrWorkspace(workspaceId: string, name: string): PinnedSession {
  return { kind: 'herdr', workspaceId, name }
}

// The Herdr workspace row itself; the agent panes listed from it share its ID but are not it.
function herdrWorkspaceId(item: Item): string | undefined {
  return item.isSession &&
    item.backend === 'herdr' &&
    item.sessionId !== undefined &&
    item.target?.kind !== 'agent'
    ? item.sessionId
    : undefined
}

function matches(pin: PinnedSession, item: Item): boolean {
  switch (pin.kind) {
    case 'name':
      return item.title === pin.name
    case 'herdr':
      return herdrWorkspaceId(item) === pin.workspaceId
  }
}

function isPinned(pins: readonly PinnedSession[], item: Item): boolean {
  return pins.some(pin => matches(pin, item))
}

// A Herdr workspace is pinned by its ID, since its label can follow its directory; anything else
// by its name.
function forItem(item: Item): PinnedSession {
  const workspaceId = herdrWorkspaceId(item)

  return workspaceId === undefined ? named(item.title) : herdrWorkspace(workspaceId, item.title)
}

function key(pin: PinnedSession): string {
  switch (pin.kind) {
    case 'name':
      return `name:${pin.name}`
    case 'herdr':
      return `herdr:${pin.workspaceId}`
  }
}

function unique(pins: readonly PinnedSession[]): PinnedSession[] {
  const seen = new Set<string>()

  return pins.filter(pin => {
    const pinKey = key(pin)

    if (seen.has(pinKey)) return false
    seen.add(pinKey)

    return true
  })
}

// Unpinning drops every pin that holds the row, so it leaves the top whichever pin put it there.
function toggle(pins: readonly PinnedSession[], item: Item): PinToggle {
  if (isPinned(pins, item)) {
    return { kind: 'unpinned', pins: pins.filter(pin => !matches(pin, item)) }
  }

  const pin = forItem(item)

  return { kind: 'pinned', pin, pins: [...pins, pin] }
}

function afterRename(
  pins: readonly PinnedSession[],
  renamed: Item,
  newTitle: string,
  liveSessions: readonly Item[]
): PinAfterRename {
  if (renamed.title === newTitle) return { kind: 'none' }

  const renamedKey = getItemKey(renamed)

  const shared = liveSessions.some(
    session =>
      session.isSession && session.title === renamed.title && getItemKey(session) !== renamedKey
  )

  let changed = false
  let ambiguous = false

  const next = pins.map(pin => {
    // A Herdr pin already follows the workspace; only the name Settings shows changes.
    if (pin.kind === 'herdr' && matches(pin, renamed)) {
      changed = true

      return herdrWorkspace(pin.workspaceId, newTitle)
    }

    if (pin.kind === 'name' && pin.name === renamed.title) {
      if (shared) {
        ambiguous = true

        return pin
      }

      changed = true

      return named(newTitle)
    }

    return pin
  })

  if (ambiguous) return { kind: 'ambiguous' }

  return changed ? { kind: 'moved', pinnedSessions: unique(next) } : { kind: 'none' }
}

export const PinnedSession = {
  named,
  herdrWorkspace,
  matches,
  isPinned,
  forItem,
  key,
  unique,
  toggle,
  afterRename,
} as const
