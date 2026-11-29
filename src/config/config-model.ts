import type { BackendPreference } from '../multiplexer/types'
import type { ThemeColorScheme, ThemeDefinition } from '../styles/theme-model'

export type KeybindMode = 'vim' | 'standard'

export type ZoxideMode = 'off' | 'rank' | 'merge'

export type SortOrder = 'live-first' | 'configured-first' | 'zoxide-first' | 'alphabetical'

export interface IconConfig {
  tmux: string
  herdr: string
  configured: string
  project: string
  opencode: string
}

export interface SessionDefaults {
  startupCommand?: string
  previewCommand?: string
}

export interface ProjectProfile {
  path: string
  sessionName?: string
  startupCommand?: string
  previewCommand?: string
  listed?: boolean
  icon?: string
}

export interface ProjectWildcard {
  pattern: string
  sessionName?: string
  startupCommand?: string
  previewCommand?: string
}

// A name pin keeps every session with that title on top. A Herdr pin follows one workspace by ID,
// whatever its label, and keeps the name it was pinned under for Settings.
export type PinnedSession =
  | { readonly kind: 'name'; readonly name: string }
  | { readonly kind: 'herdr'; readonly workspaceId: string; readonly name: string }

export interface Config {
  backend?: BackendPreference
  projectPaths: string[]
  reposPath: string
  editor: string
  editorCmd: string
  keybindMode?: KeybindMode
  prefixKey?: string
  autoUpdate?: boolean
  searchHistory?: boolean
  dirLength?: number
  hiddenSessions?: string[]
  pinnedSessions?: PinnedSession[]
  zoxideMode?: ZoxideMode
  sortOrder?: SortOrder
  theme?: string
  colorScheme?: ThemeColorScheme
  themes?: Record<string, ThemeDefinition>
  icons?: IconConfig
  defaultSession?: SessionDefaults
  projects?: ProjectProfile[]
  wildcards?: ProjectWildcard[]
}
