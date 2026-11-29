import { useEffect, useRef } from 'react'
import type { Config } from '../config/config-model'
import { PinnedSession } from '../config/pinned-sessions'
import type { Item } from '../items/item'
import type { MultiplexerBackend } from '../multiplexer'
import { fixHerdrName } from './action-feedback'
import { reasonOf } from './action-outcome'
import type { ShowToast } from './notifications'
import type { StartupState } from './startup'

function upgradedMessage(count: number): string {
  return count === 1
    ? '1 pinned Herdr workspace now stays pinned by workspace, and its name no longer changes with the directory'
    : `${count} pinned Herdr workspaces now stay pinned by workspace, and their names no longer change with the directory`
}

// Saves the upgraded pins first: a pin by ID works even if Herdr then refuses a name.
async function applyPinUpgrade(
  config: Config,
  backend: MultiplexerBackend,
  sessionItems: readonly Item[],
  saveConfig: (config: Config) => Promise<void>,
  setConfig: (config: Config) => void,
  showToast: ShowToast
): Promise<void> {
  const upgrade = PinnedSession.upgrade(config.pinnedSessions ?? [], sessionItems)

  if (upgrade.kind === 'none') return

  const next = { ...config, pinnedSessions: upgrade.pins }

  try {
    await saveConfig(next)
  } catch (cause) {
    showToast({
      kind: 'warning',
      message: `Could not save pins by Herdr workspace: ${reasonOf(cause)}. Your pins still work by name, and the settings file was not changed.`,
    })

    return
  }

  setConfig(next)

  if (upgrade.fixed.length === 0) return

  const failures: string[] = []

  for (const pin of upgrade.fixed) {
    const failure = await fixHerdrName(pin, backend)

    if (failure !== undefined) failures.push(`'${pin.name}' (${failure})`)
  }

  const upgraded = upgradedMessage(upgrade.fixed.length)

  showToast(
    failures.length === 0
      ? { kind: 'success', message: upgraded }
      : {
          kind: 'warning',
          message: `${upgraded}, except that Herdr did not keep the name of ${failures.join(', ')}. Those names may still follow the directory; rename them to fix it.`,
        }
  )
}

// Pins saved before 2.0.3 are names; once the first inventory is on screen, the ones that can
// only mean one Herdr workspace move to its ID. Runs once per picker, and only for Herdr.
export function usePinUpgrade(
  startup: StartupState,
  config: Config | null,
  backend: MultiplexerBackend | null,
  sessionItems: readonly Item[],
  saveConfig: (config: Config) => Promise<void>,
  setConfig: (config: Config) => void,
  showToast: ShowToast,
  onDefect: (cause: unknown) => void
): void {
  const done = useRef(false)

  useEffect(() => {
    if (done.current || startup.kind !== 'ready' || !config || !backend) return
    done.current = true

    if (backend.kind !== 'herdr') return

    applyPinUpgrade(config, backend, sessionItems, saveConfig, setConfig, showToast).catch(onDefect)
  }, [startup, config, backend, sessionItems, saveConfig, setConfig, showToast, onDefect])
}
