import { AppMode } from '../app-mode'
import type { KeybindMode } from '../../config/config-model'
import { clampCursorIndex } from '../../ui/list-window'
import { requestShutdown } from '../../lifecycle/shutdown'
import {
  activatePrefix,
  clearPrefix,
  enterNewSessionMode,
  getKeyName,
  matchesPrefixKey,
  openAgentsTarget,
  openLastSession,
  openRenameTarget,
  openSelectedItem,
  openSelectedRootSession,
  requestKillTarget,
  refreshList,
  toggleMarkTarget,
  toggleDetailsPanel,
  movePinnedTarget,
  type KeyboardHandlerContext,
  type KeyboardInput,
} from './shared'

export function handleSearchMode(
  key: KeyboardInput,
  ctx: KeyboardHandlerContext,
  keybindMode: KeybindMode = 'vim'
): boolean {
  const keyName = getKeyName(key)
  const isStandard = keybindMode === 'standard'

  if (isStandard) {
    if (ctx.prefixActive) {
      clearPrefix(ctx)

      switch (keyName) {
        case 'd':
          requestKillTarget(ctx)

          return true
        case 'm':
          toggleMarkTarget(ctx)

          return true
        case 'n':
          enterNewSessionMode(ctx)

          return true
        case 'o':
          openAgentsTarget(ctx)

          return true
        case 's':
          ctx.openSettingsModal()

          return true
        case 'l':
          openLastSession(ctx)

          return true
        case 'g':
          openSelectedRootSession(ctx)

          return true
        case 'v':
          toggleDetailsPanel(ctx)

          return true
        case 'r':
          if (key.shift) {
            refreshList(ctx)

            return true
          }

          openRenameTarget(ctx)

          return true
        default:
          return true
      }
    }

    if (matchesPrefixKey(key, ctx.prefixKey)) {
      activatePrefix(ctx)

      return true
    }

    if (key.ctrl && keyName === 'q') {
      ctx.runAction(() => requestShutdown(0))

      return true
    }
  }

  if (key.ctrl && keyName === 'p') {
    ctx.openCommandsModal()

    return true
  }

  if (keyName === 'escape') {
    if (isStandard) {
      ctx.setSearchQuery('')
      ctx.setCursor(0)

      return true
    }

    ctx.setAppMode(AppMode.Normal)
    ctx.setSearchQuery('')
    ctx.setCursor(0)

    return true
  }

  if (key.shift && (keyName === 'up' || keyName === 'down')) {
    movePinnedTarget(ctx, keyName)

    return true
  }

  switch (keyName) {
    case 'return':
      openSelectedItem(ctx, ctx.items[clampCursorIndex(ctx.items.length, ctx.cursor)])

      return true

    case 'down':
      ctx.setCursor(cursor => clampCursorIndex(ctx.items.length, cursor + 1))

      return true
    case 'up':
      ctx.setCursor(cursor => clampCursorIndex(ctx.items.length, cursor - 1))

      return true
  }

  return false
}
