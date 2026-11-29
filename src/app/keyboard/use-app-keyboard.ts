import type { TextareaRenderable } from '@opentui/core'
import { useKeyboard } from '@opentui/react'
import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { ActionOwner } from '../action-owner'
import type { OperationReport } from '../action-outcome'
import { FocusOwner } from '../focus-owner'
import { handleModalKeyboard } from './modal-keyboard'
import type { NewSessionStepControls } from '../new-session-step'
import type { ModalState } from '../modals'
import type { CleanupBatch, CloseReceipt } from '../../sessions/cleanup-batch'
import type { CleanupPlan } from '../../sessions/cleanup-plan'
import { PendingClose } from '../pending-close'
import { handleAgentsManageMode } from './agents'
import { handleNewSessionMode } from './new-session'
import { handleNormalMode } from './normal'
import { handleSearchMode } from './search'
import { clearPrefix, matchesPrefixKey, type KeyboardHandlerContext } from './shared'
import { getItemKey } from '../../multiplexer/items'
import { resolvePrefixKey } from '../../config'
import type {
  SettingCollection,
  SettingsEntry,
  SettingsFieldId,
  SettingsOption,
} from '../../settings/settings-catalog'
import type { SettingPaneAction } from '../setting-pane-actions'
import type { SettingPaneView } from '../setting-panes'
import type { IconsFormAction, IconsFormEntry } from '../../settings/settings-icons'
import type { Config } from '../../config/config-model'
import type { Item } from '../../items/item'
import type { CommandEntry } from '../../ui/CommandsModal'
import type { PaletteEntry } from '../command-search'
import { getActionTargetItem, type ActionContext } from '../action-catalog'
import { failureKind } from '../action-outcome'
import type { ShowToast } from '../notifications'
import { AppMode, ViewMode } from '../app-mode'

interface UseAppKeyboardOptions {
  // False while another screen (e.g. startup failure) owns the keyboard.
  active: boolean
  appMode: AppMode
  viewMode: ViewMode
  config: Config | null
  items: Item[]
  regularSessions: Item[]
  agentSessions: Item[]
  sessionItems: Item[]
  sessionCandidateItems: Item[]
  projectSourceItems: Item[]
  cursor: number
  agentCursor: number
  searchQuery: string
  actionContext: ActionContext
  prefixActive: boolean
  prefixTimeoutRef: MutableRefObject<NodeJS.Timeout | null>
  modalState: ModalState
  filteredCommandEntries: PaletteEntry[]
  commandsCursor: number
  setCommandsCursor: Dispatch<SetStateAction<number>>
  filteredSettingsEntries: SettingsEntry[]
  settingsCursor: number
  setSettingsCursor: Dispatch<SetStateAction<number>>
  filteredSettingOptions: SettingsOption[]
  settingOptionsCursor: number
  setSettingOptionsCursor: Dispatch<SetStateAction<number>>
  setModalState: Dispatch<SetStateAction<ModalState>>
  setSettingEditorError: Dispatch<SetStateAction<string>>
  settingEditorTextareaRef: MutableRefObject<TextareaRenderable | null>
  setSettingEditorValue: Dispatch<SetStateAction<string>>
  iconsFormEntries: IconsFormEntry[]
  handleIconsChange: (action: IconsFormAction) => Promise<void>
  executeCommand: (id: CommandEntry['id']) => Promise<void>
  handleSettingOptionSubmit: (field: SettingsFieldId, value: string) => Promise<void>
  handleSettingsEditorSubmit: (field: SettingsFieldId) => Promise<void>
  handleSettingStep: (field: SettingsFieldId, direction: 1 | -1) => Promise<void>
  handleSettingReset: (field: SettingsFieldId) => Promise<void>
  settingsSearchQuery: string
  setSettingsSearchQuery: Dispatch<SetStateAction<string>>
  handleRenameSubmit: () => Promise<void>
  newSession: NewSessionStepControls
  handleOutcomeRetry: (report: OperationReport) => Promise<void>
  // Closes the frozen plan a second close key confirmed.
  confirmCloseReview: (plan: CleanupPlan) => Promise<void>
  setPendingClose: Dispatch<SetStateAction<PendingClose>>
  confirmBatchClose: (batch: CleanupBatch) => Promise<void>
  retryBatchClose: (receipt: CloseReceipt) => Promise<void>
  // Crash recovery for defects raised by key handlers; production passes requestFatalShutdown.
  onDefect: (cause: unknown) => void
  isOptionSetting: (field: SettingsFieldId) => boolean
  openSettingOptions: (field: SettingsFieldId) => void
  openSettingEditor: (field: SettingsFieldId) => void
  settingPaneView: SettingPaneView | undefined
  openSettingPane: (collection: SettingCollection) => void
  handleSettingPaneAction: (action: SettingPaneAction, direction: 1 | -1) => Promise<void>
  closeModal: () => void
  requestKillSession: (item: Item) => void
  requestMarkedClose: () => Promise<void>
  toggleMark: (item: Item) => void
  togglePinnedSession: (item: Item) => Promise<void>
  movePinnedSession: (item: Item, direction: 'up' | 'down') => Promise<void>
  openRenameModal: (item: Item) => void
  openCommandsModal: () => void
  toggleDetails: () => void
  openSettingsModal: () => void
  refreshItems: (forceViewMode?: ViewMode, nextConfig?: Config | null) => Promise<void>
  refreshList: () => Promise<void>
  handleSelect: (item: Item) => Promise<void>
  launchPlanned: () => Promise<void>
  launchProjectRow: (item: Item) => Promise<void>
  handleLastSession: () => Promise<void>
  handleRootSession: (item?: Item) => Promise<void>
  handleEditTarget: (item?: Item) => Promise<void>
  setAppMode: Dispatch<SetStateAction<AppMode>>
  setViewMode: Dispatch<SetStateAction<ViewMode>>
  setCursor: Dispatch<SetStateAction<number>>
  setAgentCursor: Dispatch<SetStateAction<number>>
  setSearchQuery: Dispatch<SetStateAction<string>>
  setAllItems: Dispatch<SetStateAction<Item[]>>
  setItems: Dispatch<SetStateAction<Item[]>>
  setPrefixActive: Dispatch<SetStateAction<boolean>>
  showToast: ShowToast
  acknowledgeToast: () => void
}

export function useAppKeyboard(options: UseAppKeyboardOptions) {
  const owner = ActionOwner.create({
    report: cause => options.showToast({ kind: failureKind(cause), message: cause.message }),
    onDefect: options.onDefect,
  })

  const keyboardContext: KeyboardHandlerContext = {
    runAction: owner.run,
    appMode: options.appMode,
    viewMode: options.viewMode,
    items: options.items,
    regularSessions: options.regularSessions,
    agentSessions: options.agentSessions,
    cursor: options.cursor,
    agentCursor: options.agentCursor,
    searchQuery: options.searchQuery,
    actionContext: options.actionContext,
    prefixKey: resolvePrefixKey(options.config),
    projectItems:
      options.sessionCandidateItems.length > 0
        ? options.sessionCandidateItems
        : options.projectSourceItems,
    sessionItems: options.sessionItems,
    prefixActive: options.prefixActive,
    prefixTimeoutRef: options.prefixTimeoutRef,
    setAppMode: options.setAppMode,
    setViewMode: options.setViewMode,
    setCursor: options.setCursor,
    setAgentCursor: options.setAgentCursor,
    setSearchQuery: options.setSearchQuery,
    setAllItems: options.setAllItems,
    setItems: options.setItems,
    setPrefixActive: options.setPrefixActive,
    refreshItems: options.refreshItems,
    refreshList: options.refreshList,
    requestKillSession: options.requestKillSession,
    requestMarkedClose: options.requestMarkedClose,
    toggleMark: options.toggleMark,
    togglePinnedSession: options.togglePinnedSession,
    movePinnedSession: options.movePinnedSession,
    handleSelect: options.handleSelect,
    launchPlanned: options.launchPlanned,
    launchProjectRow: options.launchProjectRow,
    handleLastSession: options.handleLastSession,
    handleRootSession: options.handleRootSession,
    handleEditTarget: options.handleEditTarget,
    openRenameModal: options.openRenameModal,
    openCommandsModal: options.openCommandsModal,
    toggleDetails: options.toggleDetails,
    openSettingsModal: options.openSettingsModal,
    showToast: options.showToast,
  }

  // The renderer only logs errors thrown from key callbacks, so the owner routes them instead.
  useKeyboard(key => owner.run(() => handleKey(key, options, keyboardContext, owner)))
}

type AppKey = Parameters<Parameters<typeof useKeyboard>[0]>[0]

// A waiting close sees every key first. Returns whether it consumed the key; otherwise the key
// goes on to the mode handler as usual.
function handlePendingClose(
  key: AppKey,
  options: UseAppKeyboardOptions,
  keyboardContext: KeyboardHandlerContext,
  owner: ActionOwner
): boolean {
  const target = getActionTargetItem(options.actionContext.target)

  const step = PendingClose.onKey(options.actionContext.pendingClose, key, {
    targetKey: target && getItemKey(target),
    prefixActive: options.prefixActive,
    prefixKeyPressed: matchesPrefixKey(key, keyboardContext.prefixKey),
  })

  switch (step.kind) {
    case 'pass':
      return false
    case 'cancel-and-pass':
      options.setPendingClose(PendingClose.none)

      return false
    case 'cancel':
      clearPrefix(keyboardContext)
      options.setPendingClose(PendingClose.none)
      key.preventDefault()

      return true
    case 'confirm':
      clearPrefix(keyboardContext)
      options.setPendingClose(PendingClose.none)
      key.preventDefault()
      owner.run(() => options.confirmCloseReview(step.plan))

      return true
  }
}

function handleKey(
  key: AppKey,
  options: UseAppKeyboardOptions,
  keyboardContext: KeyboardHandlerContext,
  owner: ActionOwner
): void {
  if (!options.active) return

  options.acknowledgeToast()

  const keybindMode = options.config?.keybindMode || 'vim'
  const focus = FocusOwner.of(options)

  if (focus.kind !== 'modal' && handlePendingClose(key, options, keyboardContext, owner)) return

  if (focus.kind === 'modal') {
    const consumed = handleModalKeyboard(key, {
      modalState: options.modalState,
      filteredCommandEntries: options.filteredCommandEntries,
      commandsCursor: options.commandsCursor,
      setCommandsCursor: options.setCommandsCursor,
      filteredSettingsEntries: options.filteredSettingsEntries,
      settingsCursor: options.settingsCursor,
      setSettingsCursor: options.setSettingsCursor,
      filteredSettingOptions: options.filteredSettingOptions,
      settingOptionsCursor: options.settingOptionsCursor,
      setSettingOptionsCursor: options.setSettingOptionsCursor,
      closeModal: options.closeModal,
      openSettingsModal: options.openSettingsModal,
      openSettingOptions: options.openSettingOptions,
      openSettingEditor: options.openSettingEditor,
      isOptionSetting: options.isOptionSetting,
      setModalState: options.setModalState,
      setSettingEditorError: options.setSettingEditorError,
      insertSettingEditorNewline: () => options.settingEditorTextareaRef.current?.newLine(),
      setSettingEditorValue: options.setSettingEditorValue,
      iconsFormEntries: options.iconsFormEntries,
      handleIconsChange: options.handleIconsChange,
      runAction: owner.run,
      executeCommand: options.executeCommand,
      showToast: options.showToast,
      handleSettingOptionSubmit: options.handleSettingOptionSubmit,
      handleSettingsEditorSubmit: options.handleSettingsEditorSubmit,
      handleSettingStep: options.handleSettingStep,
      handleSettingReset: options.handleSettingReset,
      settingsSearchQuery: options.settingsSearchQuery,
      setSettingsSearchQuery: options.setSettingsSearchQuery,
      handleRenameSubmit: options.handleRenameSubmit,
      handleOutcomeRetry: options.handleOutcomeRetry,
      confirmBatchClose: options.confirmBatchClose,
      retryBatchClose: options.retryBatchClose,
      settingPaneView: options.settingPaneView,
      openSettingPane: options.openSettingPane,
      handleSettingPaneAction: options.handleSettingPaneAction,
    })

    if (consumed) key.preventDefault()

    return
  }

  let consumed = false

  if (options.appMode === AppMode.Normal) {
    handleNormalMode(key, keyboardContext, keybindMode)
  } else if (options.appMode === AppMode.Search) {
    consumed = handleSearchMode(key, keyboardContext, keybindMode)
  } else if (options.appMode === AppMode.NewSession) {
    consumed = handleNewSessionMode(key, keyboardContext, keybindMode, options.newSession)
  } else if (options.appMode === AppMode.AgentsManage) {
    handleAgentsManageMode(key, keyboardContext, keybindMode)
  }

  // A consumed key must not also edit the search text.
  if (consumed && focus.kind === 'search-field') key.preventDefault()
}
