import { createSearchSchema, labelMatches, parseQuery, rankValues } from '../search/matcher'
import type { SettingsEntry, SettingsFieldId } from '../settings/settings-catalog'
import type { ActionAvailability, CommandEntry } from './action-catalog'

export const SETTINGS_CATEGORY = 'Settings'

// One row of the command palette: a command, or a setting that opens as Settings would open it.
// Both carry the fields the palette shows: title, category heading, the value at the right
// (a command's key, a setting's current value), and availability.
export type PaletteEntry =
  | ({ readonly kind: 'command' } & CommandEntry)
  | {
      readonly kind: 'setting'
      readonly id: SettingsFieldId
      readonly category: typeof SETTINGS_CATEGORY
      readonly title: string
      readonly keybind: string
      readonly keywords: string
      // The setting's own group in Settings, such as Sessions, and its description.
      readonly section: string
      readonly description: string
      readonly availability: ActionAvailability
    }

const AVAILABLE: ActionAvailability = { kind: 'available' }

function commandEntry(entry: CommandEntry): PaletteEntry {
  return { kind: 'command', ...entry }
}

function settingEntry(entry: SettingsEntry): PaletteEntry {
  return {
    kind: 'setting',
    id: entry.id,
    category: SETTINGS_CATEGORY,
    title: entry.title,
    keybind: entry.value,
    keywords: entry.keywords,
    section: entry.category,
    description: entry.description,
    availability: AVAILABLE,
  }
}

// Title ×1 and keywords ×0.6 are names; the rest is context, so a context match ranks below every
// title or keyword match. A setting is not matched by its heading or value: `settings` or `on`
// would otherwise list every setting.
const PALETTE_SCHEMA = createSearchSchema<PaletteEntry>([
  { role: 'name', weight: 1, text: entry => entry.title },
  { role: 'name', weight: 0.6, text: entry => entry.keywords ?? '' },
  { role: 'context', weight: 0.5, text: entry => (entry.kind === 'command' ? entry.category : '') },
  { role: 'context', weight: 0.3, text: entry => (entry.kind === 'setting' ? entry.section : '') },
  { role: 'context', weight: 0.25, text: entry => (entry.kind === 'command' ? entry.keybind : '') },
  {
    role: 'context',
    weight: 0.2,
    text: entry => (entry.kind === 'setting' ? entry.description : ''),
  },
])

// With no query the palette lists commands only, in palette order. A query ranks commands and
// settings best first, grouped by category in the order each category's best entry appears, so
// headings never repeat; settings come after every command group, below a comparable command.
export function rankPaletteEntries(
  commands: readonly CommandEntry[],
  settings: readonly SettingsEntry[],
  query: string
): PaletteEntry[] {
  const commandEntries = commands.map(commandEntry)

  if (parseQuery(query).terms.length === 0) return commandEntries

  const groups = new Map<string, PaletteEntry[]>()
  const entries = [...commandEntries, ...settings.map(settingEntry)]

  for (const hit of rankValues(PALETTE_SCHEMA, entries, query)) {
    const group = groups.get(hit.value.category)

    if (group) group.push(hit.value)
    else groups.set(hit.value.category, [hit.value])
  }

  const settingsGroup = groups.get(SETTINGS_CATEGORY) ?? []
  groups.delete(SETTINGS_CATEGORY)

  return [...[...groups.values()].flat(), ...settingsGroup]
}

export function getCommandLabelMatches(entry: PaletteEntry, query: string): readonly number[] {
  return labelMatches(PALETTE_SCHEMA, entry, query)
}
