# mux-sesh: focused session-manager rework

Status: design defaults confirmed; proposed delivery plan; implementation not authorized.
Date: 2026-10-02.
Scope: fast session launch, switching, creation, rename, and reviewed cleanup. Herdr-first;
tmux core supported. Dedicated Agents section retained. Minimal UI and live themes retained.

## Recommendation

Improve the existing application incrementally, not through a framework/backend rewrite:

1. Establish trustworthy behavioral, rendered-UI, and performance baselines.
2. Upgrade OpenTUI and remove the entire OpenCode statistics pipeline.
3. Build one explicit launch plan shared by the displayed action and its execution.
4. Introduce Effect around commands, session operations, and owned background work.
5. Redesign the session and new-session screens around one selection and one viewport.
6. Extend existing recovery/reporting into safe, operation-aware error screens.
7. Finish reliable rename/close/cleanup, compatibility coverage, and continuous lint gates.

Keep React, Bun tests, the backend seam, project rules, fuzzy search/FFF, and theme assets.
Treat “ai-slop” as the anti-slop Oxlint rules. Do not add a second Result library alongside
Effect's error channel and v4 `Result` without a separate demonstrated need.

## Grounding and limitations

- mux-sesh inspected at `a3e7d2a`, version `1.10.0`; working tree initially clean.
- OpenCode `origin/v2` fetched and pinned at
  `41516c78c8387a86e998a90043265a33a870276d`, committed 2026-10-02.
  Its existing `dev` checkout was not switched or pulled over.
  Pinned source identifies version `2.0.22`, Bun `1.4.2`, OpenTUI core/keymap/Solid `0.5.14`,
  and Effect `4.0.0-rc.112`; do not confuse those pins with stable Effect `4.0.0`.
- Installed Herdr `0.9.1`: inspected command help and its bundled static API schema after
  verifying `HERDR_ENV=1`. The bundled schema reports protocol `22`, schema version `1`,
  and includes `agent.focus`, explicit `close_group`, and server endpoint-generation metadata.
  No workspace/pane/agent was created, focused, closed, or otherwise controlled.
  Current website docs identify latest `0.9.3`; their newer features are not assumed to
  exist in the installed 0.9.1 binary or the project's supported older backend versions.
- Registry checked on 2026-10-02: OpenTUI core/react `0.5.14`; Effect `4.0.0`;
  Oxlint and `@oxlint/plugins` `1.86.0`; `oxlint-tsgolint` `7.0.2003`.
  Recheck compatible releases before installation. Effect v4 was released the previous day.
- Local Bun is `1.4.2`; repository package manager is `bun@1.3.14`.
- Source and test inspection only. No application tests, typecheck, benchmark, or live TUI
  reproduction was run. Findings below are source evidence, not measured regressions.

### Current strengths

- Real Herdr/tmux adapter boundary already exists: `src/multiplexer/types.ts:63`.
- Herdr has a recording command-runner seam, response parsing, stable workspace IDs,
  duplicate-label handling, native agent status, and destructive agent-target guards.
- Existing sessions appear before background project discovery finishes:
  `src/app/state.ts:118-133`.
- Close preserves focus/neighbor selection, with dedicated tests:
  `tests/kill-session-focus.test.ts`.
- Config rules, quoting, bounded visible list slices, fuzzy metadata, and native search
  are useful foundations, not replacement candidates.
- Root recovery, diagnostic copy/issue URL, terminal restoration, and theme following
  already exist: `src/app.tsx`, `src/ui/ErrorScreen.tsx`, `src/util/shutdown.ts`,
  `src/styles/theme-follow.ts`.

### Highest-leverage problems

| Evidence                                                                      | Consequence                                                                                                    | Direction                                                                                           |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `src/app/core-state.ts:9-15`, `src/app/effects.ts:189-234,328-405`            | Several result writers and positional cursors compete. Late results can reset selection.                       | Authoritative source collections, derived results, key-based selection, latest-request publication. |
| `src/handlers/actions.ts:119-162`                                             | One query means URL, path, search, or custom name. Empty query rejects a selected initial candidate.           | Explicit intent and shared prepared launch plan.                                                    |
| `src/projects/session-links.ts:21-48`, `src/handlers/action-helpers.ts:54-59` | Displayed “attach” uses different matching than actual `openOrCreate`; complete agent scope is lost.           | Keep the complete target reference; displayed and executed actions use the same plan.               |
| `bin/mux-sesh:34`                                                             | Wrapper changes cwd to the package. Relative paths and “create here” need not refer to the caller's directory. | Preserve invocation cwd; reproduce through the actual wrapper.                                      |
| `src/multiplexer/tmux-backend.ts:29-74`                                       | tmux ID equals title; most methods bypass its injected runner. Rename changes identity.                        | Native server-lifetime IDs and one testable command seam.                                           |
| `src/multiplexer/resolve.ts:97-99`                                            | Auto mode chooses tmux when both servers are usable.                                                           | Herdr-first tie-break outside multiplexer context.                                                  |
| `src/app/derived.ts:36-40`, `src/handlers/keyboard/search.ts:37-46`           | Standard/Search state does not provide Agents rows to the Agents entry action.                                 | Render/interaction regression using real derived state.                                             |
| `src/multiplexer/command.ts:39-44`, `src/app/effects.ts:220,371,398`          | Transport errors become exit 127; some asynchronous failures have no local owner.                              | Typed failures and scoped/observed operations.                                                      |
| `src/handlers/actions.ts:62-87,108-115`                                       | Successful mutation plus failed refresh/focus is reported as mutation failure or swallowed.                    | Explicit partial outcomes; retry follow-up, not mutation.                                           |
| `src/util/errors.ts:22-76`, `src/ui/ErrorScreen.tsx:30-39,74`                 | Arbitrary values can be serialized; path substitution is not credential redaction; headline uses raw error.    | One bounded sanitized report, local review before sharing.                                          |
| `src/styles/theme.tsx:229-241`, `src/app/controller.ts:98-107`                | System palette filesystem resolution is reachable from ordinary renders.                                       | Resolve on theme/palette epochs, not navigation.                                                    |
| `tsconfig.json:23`, existing helper-test fixtures                             | Source typecheck excludes tests; inspected fixtures have contract drift.                                       | Typecheck owned source and tests; retain meaningful failing behavior tests.                         |

## Product boundary

### In scope

- Find projects and live sessions quickly; attach/focus exact targets.
- Create a useful session using existing naming and startup rules, with visible intent.
- Rename, pin, close, and review explicitly selected cleanup targets.
- Dedicated Agents navigation: native Herdr identity/status, existing tmux agent naming.
- Retain file launch and GitHub clone as secondary creation actions.
- Recoverable startup/action errors, unexpected-failure recovery, safe issue drafts.
- Named/custom/System themes, live preview and changes, Omarchy/terminal following.

### Non-goals

- Agent prompting, model execution, billing/token dashboards, chat history, or transcripts.
- Owning Herdr layout, remote machines, integrations, agent supervision, or its server lifecycle.
- Worktree creation/removal, branch deletion, filesystem cleanup, or automatic “stale” closure.
- An OpenCode client/service dependency solely to replace statistics that are being removed.
- A mux-sesh daemon, database, event-sourcing system, plugin framework, or new UI framework.
- Broad unrelated module renames or modernization of the entire release pipeline.

## Choices and trade-offs

| Choice          | Recommendation                                                                            | Alternative and cost                                                                                                                        | Revisit when                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| UI framework    | Keep OpenTUI React.                                                                       | Solid/core rewrite creates a second migration and does not address existing I/O/state problems.                                             | Profiling isolates reconciler cost after orchestration cleanup.                                      |
| Effect adoption | Incremental I/O and operation runtime; pure selectors and JSX remain ordinary TypeScript. | Promise + better-result is lighter but leaves cancellation/resource orchestration manual. Full Effect rewrite has larger verification cost. | The first runner/session slice fails to justify its complexity.                                      |
| Herdr transport | Keep validated CLI snapshots initially; one refresh owner.                                | Direct socket/event subscription may reduce process overhead, but adds reconnect/schema/lifecycle complexity.                               | Measured CLI overhead dominates. Subscribe-before-snapshot is required for Herdr's live-only events. |
| Layout          | List-first; useful compact context; optional wider details.                               | Permanent 50/50 panels reduce list space and trigger unnecessary preview work.                                                              | User feedback establishes previews as primary rather than supporting navigation.                     |
| New session     | Projects first; explicit path, file, named-here, and clone intents.                       | Mixed everything search remains fast to enter but obscures what Enter will do.                                                              | Usage proves file-first search is the dominant workflow.                                             |
| Agents          | Native targets/status plus tmux naming; no private OpenCode storage.                      | OpenCode API integration adds service/auth/version coupling without a core requirement.                                                     | A specific supported metadata feature is requested.                                                  |
| Quality tooling | Oxlint + anti-slop + type-aware async rules; keep Prettier and Bun tests.                 | ESLint/Vitest/toolchain replacement adds churn without a current need.                                                                      | A necessary rule cannot run correctly in the existing toolchain.                                     |
| Cleanup         | Explicit selection, scope preview, per-target outcomes.                                   | Automatic detached/idle/done cleanup can terminate useful work.                                                                             | Never infer safety from those statuses alone.                                                        |

## Visual and interaction direction

Use one quiet header, semantic color roles, restrained separators, and one active selection.
Retain `Sessions` and `Projects` navigation initially; Projects and `n` share the new launcher
instead of maintaining separate creation logic. Existing keybinding modes remain supported.

### Sessions

```text
mux-sesh                                      Herdr
Search sessions…

Sessions
  dotfiles          ~/…/dotfiles             2 tabs
> mux-sesh          ~/…/mux-sesh              focused

Agents
  codex             mux-sesh                 working
  opencode          docs                     blocked

Selected: mux-sesh · ~/…/mux-sesh
Enter focus   n new   commands   Esc quit
```

- Agents remains a distinct visible section, including while searching, with a direct
  navigation action. Section ownership must not depend on keyboard mode.
- Use one section-aware list viewport, not two lists each allocated the full terminal height.
- One selected target, stable by ID. No simultaneous highlighted primary/agent rows.
- Actual Herdr agent pane targets are distinguishable from whole workspaces and tmux sessions.
  Workspace rows remain manageable even when they contain agents or are named `Agents`.
- Unknown native status is not an idle/safe assertion. tmux rows do not invent native status.
- Wide terminals may show contextual details; narrow terminals show a compact summary or
  explicit inspection screen. Routine navigation does not have to capture pane output.
- Theme/settings/command lists are windowed. Inputs own ordinary text keys while focused;
  `q`, `j`, and `k` must not simultaneously act as commands and typed text.
- Action availability, key hints, palette entries, and execution use one contextual catalog.

### New session

```text
mux-sesh / New session                        Herdr
Find project or enter a path…

Projects
> mux-sesh          ~/…/mux-sesh              Focus existing
  new-tool          ~/…/new-tool              Create

Action      Focus workspace mux-sesh
Directory   ~/…/mux-sesh
Enter focus   options   Esc back
```

1. Show cached/configured projects immediately. Enter works on the selected candidate with
   an empty query. Discovery continues without blocking input.
2. Resolve a candidate into an explicit Focus/Create/Open file/Clone action and directory.
   For creation, show the resolved name and startup command before execution.
3. Keep normal launch one Enter; optional name/startup edits use a compact options view.
4. An explicit invalid/inaccessible path produces a path error, not fallback creation.
5. A custom name requires an explicit “Create named session here” action with invocation cwd.
   Zero matches must not silently convert search text into a session name.
6. File search is available intentionally, with lazy FFF warming rather than indexing every
   root merely because the project picker opened. Keep project search usable if FFF fails.
7. Clone remains explicit and secondary. Validate destination/repository identity before
   reusing an existing directory. Distinguish clone failure from launch failure after cloning.
8. Repeated Enter while launching cannot start overlapping mutations. Do not claim global
   exactly-once creation across separate mux-sesh processes.

### Themes

- Preserve current catalogs and custom config, including OpenCode-named themes and the
  existing `icons.opencode` setting used for all agent rows. These are not statistics code.
- Use semantic roles for text, selection, input, action, and outcome feedback; avoid
  copying OpenCode's entire token system into this much smaller application.
- Resolve palettes on relevant changes, memoize the resulting theme, and keep filesystem
  reads out of selection-only renders.
- Preview/commit/cancel form one lifecycle: preview follows selected option, System preview
  follows live palette changes, cancel restores the saved theme, failed save preserves the
  visible draft and reports that persistence failed.
- Crash fallback uses a small independent palette; normal operation errors use live themes.

## Domain model and contracts

Contract sketches below describe the destination, not a drop-in patch. Keep existing backend
implementations and migrate one public behavior at a time. Opaque ID/path aliases are refined
by boundary schemas/constructors, never established through casts. Backend runtime IDs are
not persisted as cross-restart pin identities.

```ts
import type { Effect } from 'effect'

type SessionRef =
  | { readonly backend: 'tmux'; readonly id: TmuxSessionId }
  | { readonly backend: 'herdr'; readonly id: HerdrWorkspaceId }

type CreatedSessionReceipt =
  | { readonly backend: 'tmux'; readonly id: TmuxSessionId; readonly rootPaneId: TmuxPaneId }
  | { readonly backend: 'herdr'; readonly id: HerdrWorkspaceId; readonly rootPaneId: HerdrPaneId }

interface HerdrAgentRef {
  readonly backend: 'herdr'
  readonly workspaceId: HerdrWorkspaceId
  readonly tabId: HerdrTabId
  readonly paneId: HerdrPaneId
}

type FocusTarget =
  | { readonly kind: 'session'; readonly ref: SessionRef }
  | { readonly kind: 'agent'; readonly ref: HerdrAgentRef }

type LaunchIntent =
  | { readonly kind: 'candidate'; readonly candidate: LaunchCandidate }
  | { readonly kind: 'path'; readonly input: string }
  | { readonly kind: 'named-here'; readonly name: string }
  | { readonly kind: 'clone'; readonly input: string }

type LaunchCandidate =
  | { readonly kind: 'project'; readonly directory: DirectoryPath }
  | {
      readonly kind: 'configured'
      readonly directory: DirectoryPath
      readonly profile: ProjectProfile
    }
  | { readonly kind: 'file'; readonly path: FilePath }
  | { readonly kind: 'linked'; readonly target: FocusTarget }

interface CreateSessionInput {
  readonly name: SessionName
  readonly directory: DirectoryPath
  readonly startup: StartupCommand
}

type StartupCommand =
  | { readonly kind: 'shell' }
  | { readonly kind: 'command'; readonly command: string }

type LaunchPlan =
  | { readonly kind: 'focus'; readonly target: FocusTarget }
  | { readonly kind: 'create'; readonly input: CreateSessionInput }
  | {
      readonly kind: 'clone'
      readonly repository: GitHubRepository
      readonly destination: DirectoryPath
      readonly name: SessionName
      readonly startup: StartupCommand
    }

type ProjectLaunchOutcome =
  | { readonly kind: 'focused'; readonly target: FocusTarget; readonly next: TerminalTransition }
  | {
      readonly kind: 'created'
      readonly receipt: CreatedSessionReceipt
      readonly next: TerminalTransition
    }
  | {
      readonly kind: 'created-followup-failed'
      readonly receipt: CreatedSessionReceipt
      readonly stage: 'startup' | 'focus'
      readonly failure: SessionFailure
    }

type LaunchOutcome =
  | ProjectLaunchOutcome
  | {
      readonly kind: 'repository-launched'
      readonly repository: RepositoryReceipt
      readonly launch: ProjectLaunchOutcome
    }
  | {
      readonly kind: 'repository-launch-failed'
      readonly repository: RepositoryReceipt
      readonly failure: SessionFailure
    }

type RepositoryReceipt =
  | { readonly kind: 'cloned'; readonly directory: DirectoryPath }
  | { readonly kind: 'reused'; readonly directory: DirectoryPath }

type TerminalTransition =
  | { readonly kind: 'exit-picker' }
  | { readonly kind: 'attach-backend'; readonly target: FocusTarget }

interface SessionActions {
  prepareLaunch(intent: LaunchIntent): Effect.Effect<LaunchPlan, SessionFailure>
  launch(plan: LaunchPlan): Effect.Effect<LaunchOutcome, SessionFailure>
  rename(target: SessionRef, name: SessionName): Effect.Effect<RenameOutcome, SessionFailure>
  close(target: SessionRef): Effect.Effect<CloseOutcome, SessionFailure>
  cleanup(plan: CleanupPlan): Effect.Effect<CleanupOutcome, SessionFailure>
}
```

- `LaunchCandidate` is not the current optional-field `Item` bag. Linked candidates retain
  complete scope; display/search metadata is a separate row projection.
- Pure synchronous parsing uses Effect v4 `Result`; I/O preparation uses the typed Effect
  channel. Schemas own domain ID/path/name refinements. Raw config/Herdr DTOs and tmux text
  are parsed before construction; no internal caller reconstructs a ref from loose fields.
- `SessionFailure` carries typed operation/recovery context, not arbitrary objects or raw
  command output. Relevant shape:

```ts
type SessionFailure =
  | {
      readonly kind: 'backend-unavailable'
      readonly backend: BackendKind
      readonly reason: 'missing' | 'stopped'
    }
  | { readonly kind: 'protocol-mismatch'; readonly backend: BackendKind }
  | {
      readonly kind: 'invalid-input'
      readonly field: 'path' | 'name' | 'repository'
      readonly message: string
    }
  | {
      readonly kind: 'invalid-response'
      readonly backend: BackendKind
      readonly operation: SessionOperation
    }
  | { readonly kind: 'conflict'; readonly existing: readonly SessionRef[] }
  | {
      readonly kind: 'unsupported'
      readonly operation: SessionOperation
      readonly target: FocusTarget
    }
  | {
      readonly kind: 'command-failed'
      readonly operation: SessionOperation
      readonly failure: SafeCommandFailure
    }
  | { readonly kind: 'timeout'; readonly operation: SessionOperation }
  | {
      readonly kind: 'outcome-unknown'
      readonly operation: SessionOperation
      readonly reconcile: ReconciliationTarget
    }

type RenameOutcome =
  | { readonly kind: 'renamed'; readonly target: SessionRef; readonly name: SessionName }
  | {
      readonly kind: 'renamed-followup-failed'
      readonly target: SessionRef
      readonly name: SessionName
      readonly failure: SessionFailure
    }

type CloseOutcome =
  | { readonly kind: 'closed'; readonly target: SessionRef }
  | {
      readonly kind: 'closed-followup-failed'
      readonly target: SessionRef
      readonly failure: SessionFailure
    }
```

- `SafeCommandFailure` contains a classified failure code and bounded sanitized description,
  never a generic cause/object/stdout/stderr bag. `ReconciliationTarget` distinguishes a
  known ref, requested creation name/directory, and clone destination when no ref exists.
- Rename returns the backend's actual normalized name. Rename/close outcomes separately
  describe completed mutation plus failed refresh/focus/config follow-up.
- Superseded read cancellation is not an ordinary error screen. Defects and interruption stay
  distinguishable from Effect's expected error channel at the UI bridge. Mutation interruption
  cannot be treated as proof that its side effect never happened.
- Creation yields the created reference before startup/focus follow-ups. Subsequent failures
  must not erase that fact or offer a blind create-again retry.
- Successful launch returns a terminal transition rather than starting an inherited-stdio
  client inside the backend operation. The entrypoint owns that transition after closing the
  picker/input scope and restoring the terminal; attach failure retains the launch receipt.
- Clone preparation includes the post-clone name/startup; its directory is the plan's one
  destination, not a second independently configurable path. Outcomes preserve both directory
  and any focused/created session receipt, including startup/focus follow-up failure. The
  existing `openOrCreate(): Promise<void>` cannot prove which effect occurred; replace it in
  the touched launch path rather than wrapping it and inventing a receipt.
- Capture the invocation directory once at startup. Pass it explicitly to named-here and
  relative-path parsing rather than consulting changing ambient cwd inside service logic.

### UI state and data ownership

Replace `AppMode × ViewMode × independently mutable result lists` in touched paths with
explicit screen/interaction states. Keep ephemeral UI state in React; do not add another
state framework or make Effect own every keystroke.

```ts
type Selection = { readonly kind: 'none' } | { readonly kind: 'target'; readonly key: TargetKey }

type StartupState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly config: Config; readonly backend: BackendKind }
  | { readonly kind: 'failed'; readonly failure: StartupFailure }

type OperationState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'running'; readonly operation: SessionOperation }
  | {
      readonly kind: 'failed'
      readonly operation: SessionOperation
      readonly failure: SessionFailure
    }

interface SessionInventory {
  readonly sessions: readonly ManagedSession[]
  readonly agents: readonly AgentTarget[]
  readonly revision: number
}
```

One owner publishes each inventory/search/preview stream. Pure selectors derive filtering,
sections, row actions, visible slices, and cursor position from a selected key. A request
generation includes screen/query/config revision; late work cannot overwrite a newer state.
Retain the last successful inventory during a transient refresh outage and mark it stale.

## Seams, implementations, and ownership

### Backends

- Evolve `src/multiplexer` in place rather than creating another complete backend framework.
- Required destination contract for inventory/launch, migrated in place:

```ts
interface MultiplexerLaunchBackend {
  list(): Effect.Effect<SessionInventory, SessionFailure>
  focus(target: FocusTarget): Effect.Effect<void, SessionFailure>
  create(input: CreateSessionInput): Effect.Effect<CreatedSessionReceipt, SessionFailure>
  start(
    receipt: CreatedSessionReceipt,
    command: StartupCommand
  ): Effect.Effect<void, SessionFailure>
}
```

`list` emits workspaces and agent targets separately; it must not first flatten or hide
workspaces by label. `focus` is strictly non-interactive. `create` returns a confirmed created
receipt with the actual root-pane ID, never reuses a target silently, and does not attach.
`start` targets that captured pane, not a newly looked-up focused pane; its failure leaves
the session reference intact. These are changes to the existing seam, not an
additional permanent adapter layer. Ordinary rename/close/details methods evolve alongside it.

- Resolution: current Herdr context → current tmux context → explicit preference outside
  context → compatible running Herdr → running/installed tmux → recoverable startup failure.
- Explicit Herdr remains strict; never start its server or silently fall back after failure.
  Explicit tmux must not fail merely because the unused Herdr probe is malformed.
- tmux uses `#{session_id}` for runtime identity; title becomes a display/name property.
  Use exact native IDs for focus/rename/close and the selected socket context, not `pgrep`.
- Correct attached-client counts; distinguish focused, attached, agent state, and cleanup
  eligibility. None alone proves a target is safe to close.
- Match verified directory/name references; ambiguity or a tmux name collision yields a
  visible choice, not attachment to an unrelated directory. Exact selected references win.
- Use native `herdr agent focus <pane-id>` for identified agent targets where supported;
  installed 0.9.1 help documents this. Do not claim exact pane focus when only focusing a tab.
- Preserve target-level rename/close restrictions. Native agent-row capabilities and
  whole-workspace capabilities are different; status changes must not change target scope.
- Empty `Agents` workspaces must remain visible. Workspace labels must not determine whether
  a workspace exists in the inventory.
- Keep the existing supported Herdr floor until captured current-version response fixtures
  establish an intentional compatibility change. Do not guess endpoint-generation rules.

### Effect tracer bullet and command lifetime

First adoption: existing injected command runner → one Herdr inventory refresh → observed
UI publication/failure. Then extend the same seam to launch and tmux, one behavior at a time.

- One runtime/layer composition at the application boundary, not one runtime per hook or row.
- `Effect.tryPromise` classifies Promise failures; it does not itself cancel subprocesses
  or synchronous native FFF calls. Wire cancellation/finalizers to the resource that owns work.
- Separate bounded captured queries, mutations, and interactive terminal handoff. Drain
  stdout/stderr concurrently; bound capture and deadlines; observe process completion.
- Missing executable, spawn/read failure, timeout, and nonzero command exit are distinguishable.
  Nonzero exit may be ordinary probe data; transport failure is not fabricated exit 127.
- On a timed-out or interrupted mutation, reconcile target state and expose uncertainty. Never automatically
  retry create/rename/close/clone/startup commands without proven idempotency.
- Interrupt superseded read work where supported; otherwise suppress stale publication and
  measure remaining cost. Single-flight inventory/discovery; bounded root/preview work.
- Resource scopes own pollers, watchers, timers, native finders, and captured child processes.
  Dispose FFF finders on app retry/exit; failed initialization must not poison a permanent cache.
- In-backend switching completes before picker exit. Outside-backend attachment starts only
  after input handlers stop and the renderer restores the terminal. Session processes are
  not resources to kill when the picker scope closes.
- Dispose scopes on retry and ordinary exit. Fatal restoration cannot wait indefinitely for
  cleanup; reporting/teardown failure must still leave a usable terminal and bounded exit.
- Initially keep Promise compatibility bridges local to the composition boundary. Convert
  public methods as their end-to-end slices land; do not maintain duplicate full APIs.
- Effect v4 Schema handles config/protocol/JSON boundaries. Decode into typed values once;
  missing fields can retain defaults, but supplied invalid fields must not disappear silently.
  Keep existing config shape and generate/update the JSON schema from the same contract.
- Prefer the existing Bun runner scoped with Effect initially. Add `@effect/platform-bun`
  only if its platform adapter replaces meaningful lifecycle machinery. v4 process APIs
  under `effect/unstable/process` need pinned isolation, not direct UI imports.

### Cache/refresh policy

- Snapshot, project discovery, file search, and preview caches have explicit owners, keys,
  invalidation, and request freshness. Mutation/manual refresh invalidates relevant entries.
- Preview keys include config/rule revision. Selection-only navigation is not an inventory
  refresh. Only requested details/preview work runs, coalesced while selection moves quickly.
- Theme/palette changes invalidate colors, not discovery or session plans.
- A visible Agents section can receive bounded native-status refreshes without recreating
  unchanged row objects or moving focus. A hidden section does not need a second poller.

## Error screens and GitHub reporting

Extend existing recovery instead of introducing another reporting system.

| Failure class                          | UI                               | Recovery                                                                |
| -------------------------------------- | -------------------------------- | ----------------------------------------------------------------------- |
| Invalid name/path or conflict          | Form-local feedback              | Preserve draft; correct input/choose target.                            |
| Backend/config startup failure         | Dedicated startup screen         | Retry failed initialization; show config/backend recovery steps.        |
| Expected operation failure             | Dedicated operation panel/screen | Preserve list/draft and exact target; offer safe recovery.              |
| Completed mutation, failed follow-up   | Partial-outcome screen           | State what succeeded; retry refresh/focus only.                         |
| Unknown mutation outcome               | Reconciliation screen            | Inspect/refresh state before allowing repeat mutation.                  |
| Render/handler defect                  | Existing crash screen            | Safe report, retry UI with old scopes disposed, or quit.                |
| Process/native/render fallback failure | Restored terminal output         | Bounded sanitized fallback and issue instructions; no trapped terminal. |

### Report contract

Create one immutable `DiagnosticReport` from allowlisted, bounded, sanitized values before
rendering the fallback. Its preview, headline, clipboard text, issue title/body, and fatal
scrollback use the same payload.

```ts
interface DiagnosticReport {
  readonly schemaVersion: 1
  readonly summary: SafeDiagnosticText
  readonly failureTag: string
  readonly operation: DiagnosticOperation
  readonly runtime: DiagnosticRuntime
  readonly trace: readonly SafeDiagnosticFrame[]
  readonly preserved: readonly SafePreservedOutcome[]
  readonly truncated: boolean
}
```

`DiagnosticRuntime` is the explicit runtime allowlist below; version availability is a
known/unavailable union, not invented data. Safe text/frame/outcome values are constructed
only by the report sanitizer. `DiagnosticOperation` includes startup/render/handler/process
failures as well as named session operations; it does not serialize arbitrary operation state.

Include:

- App/Bun/OpenTUI versions, OS/architecture, terminal dimensions/capabilities, resolved backend.
- Already-known Herdr version/protocol or tmux version, with explicit unavailable/unknown state.
- Failure tag, operation/stage, safe cause/component stack, and completed/preserved outcomes.
- A small bounded ring of safe operation descriptors/timings if needed for reproduction;
  never raw argv, stderr, previews, prompts, or configuration objects.
- A place for user-written reproduction steps and expected behavior.

Exclude default collection of secrets, full environment/config, pane captures, file content,
OpenCode databases, chat/messages, git remotes with credentials, and arbitrary error objects.
Strip terminal controls including OSC, escape Markdown delimiters, redact credentials and
sensitive URL components, and bound causes/capture before formatting.

Opening a prefilled URL sends its diagnostics to GitHub and browser history before issue
submission. Therefore preview locally, display that sharing warning, and require explicit
confirmation. Automated redaction is best-effort; user review remains required. Keep a blank
issue/manual-copy fallback. If a URL is truncated, state that clearly and retain the complete
sanitized local report for copy/manual attachment; never auto-submit or auto-upload.

Clipboard wording distinguishes “OSC 52 write attempted” from an acknowledged host write.
Browser/copy failure must not claim success. Recovery reporting must work with no config,
backend, custom theme, network, browser, or clipboard, and must not run new diagnostic commands.

After report construction, screens receive `DiagnosticReport`, not the raw exception; they
must never call `describeFailure` or independently reformat raw causes. Keep the report in
memory unless the user explicitly copies/shares it. Sanitize and bound any user-entered
reproduction text as well. Sharing has a distinct local-preview → confirmation → opening →
opened/failed state; clipboard/browser failure is its own truthful result.

These recovery guarantees cover catchable JavaScript/renderer failures. A native segfault,
SIGKILL, or abrupt terminal/process loss cannot reliably run JavaScript finalizers or show an
error screen. Document manual terminal recovery and optional, explicitly reviewed native
diagnostics; do not promise automatic reports or introduce a crash-monitor daemon here.

## Rename, close, and cleanup invariants

```ts
interface CleanupPlan {
  readonly targets: readonly SessionRef[]
  readonly inventoryRevision: number
}

type CleanupTargetOutcome =
  | { readonly kind: 'closed'; readonly target: SessionRef }
  | { readonly kind: 'failed'; readonly target: SessionRef; readonly failure: SessionFailure }
  | { readonly kind: 'disappeared'; readonly target: SessionRef }
  | { readonly kind: 'outcome-unknown'; readonly target: SessionRef }
  | { readonly kind: 'unattempted'; readonly target: SessionRef }

type CleanupOutcome =
  | { readonly kind: 'finished'; readonly results: readonly CleanupTargetOutcome[] }
  | {
      readonly kind: 'followup-failed'
      readonly results: readonly CleanupTargetOutcome[]
      readonly failure: SessionFailure
    }
```

Construct the plan from explicit review/confirmation. Execute only stored refs; never rebuild
targets from a changed filter or “idle” status. Revalidate target identity/scope against the
review revision; changed scope requires new review, not extra closures. Agent refs cannot be
passed as closable refs. Preserve prior focus once and refresh once after a batch where
possible; do not repeat a full focus-restoration/refresh sequence for every target.

- Selection and mutation identity survive rename; use the backend's returned normalized name.
- Do not silently rewrite wildcard/configured launch rules. Handle existing title-based pin
  metadata explicitly: update only an unambiguous reference; otherwise preserve config and
  show how to re-pin. Do not persist tmux `$id` across server restarts.
- Close confirmation names backend, target, and whole-session/workspace scope. An agent pane
  reference can never flow into whole-workspace close by losing its target discriminator.
- Cleanup starts with no automatically selected “safe” targets. Current, pinned, attached,
  working/blocked-agent targets are clearly marked; user selects and reviews exact targets.
- No directory/worktree/branch removal. Current Herdr docs separate `workspace close` from
  `worktree remove`; installed close help also exposes explicit `--group` intent.
- Do not automatically add `--group` when Herdr refuses parent-workspace closure. Report the
  intact group and leave group/worktree management to Herdr in this workstream.
- Batch closure records each completed/failed/unattempted target. Partial retry never repeats
  successful closes. Preserve current focus where possible; expose failed restoration as a
  follow-up failure, not a claim that closure failed.

## Call stacks and data flow

### Startup/list/Agents

```text
CLI invocation + cwd/env snapshot
  → config JSON codec → typed Config
  → backend resolution/probes → selected adapter or StartupFailure
  → scoped captured command → parsed native snapshot/session rows
  → SessionInventory { sessions, agent targets, revision }
  → filter/group/window selectors + selected TargetKey
  → Sessions screen / dedicated Agents section
```

Backend commands stay inside adapters. Native DTOs do not enter JSX. Status refresh failure
preserves the previous inventory; interruption publishes nothing; retry does not duplicate
pollers. Startup config/backend failure has its own retry path.

### Launch

```text
New screen input/selected candidate
  → LaunchIntent
  → path/repository/name codecs + existing config rules + current inventory
  → LaunchPlan (same value supplies action label and review summary)
  → observed SessionActions.launch; guard duplicate submission
  → exact focus OR create → created ref → startup/focus follow-ups
  → LaunchOutcome / SessionFailure / interrupted Exit
  → operation screen OR picker exit / restored-terminal attachment
```

Clone is an execution side effect, not a search/preview side effect. Existing destination
identity is verified. Failure after successful clone preserves its directory; failure after
successful create preserves its session reference. Revalidation can report stale/conflicting
plans but must not substitute an unrelated target or silently reinterpret intent.

### Rename/close/cleanup

```text
contextual command + exact SessionRef
  → validate capability/name OR reviewed CleanupPlan
  → backend mutation
  → mutation receipt
  → cache invalidation + focus restoration + inventory refresh
  → completed / completed-with-follow-up-failure / failed / outcome-unknown
  → stable selection + truthful feedback
```

### Failure/reporting

```text
typed expected failure OR classified unknown defect at framework boundary
  → bounded safe DiagnosticReport + preservation/recovery projection
  → local error screen/preview
  → explicit copy OR confirmed prefilled issue opening
  → safe fallback when clipboard/browser/formatter fails
```

### Theme change

```text
theme picker preview / saved config / Omarchy signal or watch / renderer palette event
  → ThemeSelection + palette epoch
  → resolved semantic colors once per relevant change
  → ThemeProvider
  → existing/new screens without resetting query/selection/draft
```

## Files to add/change/delete

Use these as change areas, not permission for a wholesale tree rearrangement.

| Area                     | Likely changes                                                                                                                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tooling                  | `package.json`, `bun.lock`, `tsconfig.json` or a dedicated test config, new `oxlint.config.ts`, `tools/oxlint/anti-slop/`, CI lint/test gates.                                                                           |
| Entry/resource lifecycle | `bin/mux-sesh`, `src/index.tsx`, `src/app.tsx`, `src/util/shutdown.ts`; one application runtime composition seam.                                                                                                        |
| Domain and launch        | Small `src/sessions/session-target.ts`, `launch-plan.ts`, `session-actions.ts`; evolve `src/projects/session-links.ts`, `src/files/target.ts`, existing config rules.                                                    |
| Backend contracts        | `src/multiplexer/{types,command,resolve,tmux-backend}.ts`, `src/herdr/{protocol,backend}.ts`, touched tmux operation/list/details modules.                                                                               |
| UI state                 | Consolidate touched `src/app/{core-state,state,runtime,effects,derived,operations,controller}.ts`; add screen/operation state and contextual command catalog where they remove actual duplicated policy.                 |
| Screens                  | Evolve `src/app/screen.tsx`, lists/details/search/modals; add focused new-session, startup/operation error, and cleanup-review components. Reuse existing primitives.                                                    |
| Diagnostics              | Evolve `src/util/errors.ts` into a cohesive report module, optionally `src/diagnostics/diagnostic-report.ts`; reuse browser/clipboard helpers and existing ErrorScreen.                                                  |
| Search/themes            | `src/search/fff.ts`, discovery/preview owners, `src/styles/{theme,theme-follow}.tsx/ts`; retain existing theme assets. Move backend-neutral project discovery out of `src/tmux` only when that code is actually touched. |
| Stats deletion           | `src/ui/OpencodeStatsPanel.tsx`, `src/app/opencode.ts`, stats callbacks/pollers/fields, then all unreferenced `src/opencode/*` and statistics-only tests.                                                                |
| Docs                     | README, configuration/keybinding/theme/workflow docs, schema/examples, screenshot after visual approval.                                                                                                                 |

Stats removal is feature retirement, not deletion of a failing test to hide a bug. Replace
statistics-only coverage with explicit retained-Agents/no-statistics-work coverage. Before
deleting the directory, search every consumer; retain agent naming, icons, static themes,
unrelated performance instrumentation, and any independent behavior discovered during work.

## Delivery order: runnable vertical slices

Effort labels are relative scope, not calendar promises. Total work is cross-cutting (XL),
but no step requires a big-bang rewrite.

| Deliverable                                  | Size | Depends on | Visible result / exit gate                                                                                                                                                                                |
| -------------------------------------------- | ---- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1: baseline and reproductions               | M    | —          | Source/tests both typed; reproduce empty-query launch, caller cwd, standard Agents wiring, report leakage, and partial outcomes. Capture actual latency/work counts; retain existing meaningful failures. |
| D2: OpenTUI upgrade                          | M    | D1         | Core/react upgraded together to a checked compatible stable version; current UI still works. Headless resize/input/theme/error cleanup coverage. No framework rewrite.                                    |
| D3: stats retirement                         | M    | D1         | Agents/themes retained; no stats panel, stats polling, private OpenCode reads, model/export subprocesses, or stats item fields.                                                                           |
| D4: owned Herdr launch tracer                | L    | D1, D3     | One Effect runner/inventory/launch path, exact target plan, empty-query candidate launch, typed startup/partial failure. Caller cwd preserved. Existing interface bridges localized.                      |
| D5: tmux and async consistency               | L    | D4         | Stable tmux IDs and runner contract; correct exact focus/create/rename/close and terminal handoff. One search/refresh publication owner, deliberate cache invalidation.                                   |
| D6: minimal screens and live themes          | L    | D2–D5      | List-first responsive UI, persistent Agents section, new-session summary/options, windowed modals, correct text focus, theme preview/commit/cancel and live following.                                    |
| D7: recovery/report and lifecycle completion | L    | D4, D5, D6 | Dedicated expected/partial error screens, reviewed safe issue flow, robust crash fallback, truthful rename/close, explicit cleanup review and partial completion.                                         |
| D8: final gates and docs                     | M    | D2–D7      | Lint/typecheck/tests and backend conformance checked; docs/schema agree with behavior; measured baseline comparison and accepted visuals.                                                                 |

Report privacy/terminal-safety reproductions in D1 must be addressed before shipping any
expanded reporting path; they need not wait for D7's full visual treatment. Likewise, enable
lint on each new/refined seam as it lands; D8 is full-project enforcement, not first adoption.

D2 is an isolated compatibility lane and may run alongside D3/core work; it is not a
prerequisite for D4/D5's backend/state changes. Full legacy lint cleanup is not their blocker
either. Exact new dependency APIs must pass short installed-type/import smoke checks before
their tracer slice uses them; successful upstream docs lookup is not a repository test result.

Use a dedicated test typecheck configuration and CI step rather than changing the published
source config indiscriminately. Keep real terminal handoff checks in explicit opt-in isolated
harnesses; normal `bun test` remains fixture/recording-runner based and never touches user work.

### OpenTUI upgrade details

- Current dependency `0.4.5` → checked stable `0.5.14` on the audit date. Pin core/react together.
- Relevant upstream improvements include renderer/input-handler error events, redraw after
  resize bursts, portal teardown and text-resource fixes, terminal/tmux capability routing,
  lower text/FFI work, and clipboard/paste support. These are reasons to test the upgrade,
  not evidence that mux-sesh gets a particular speedup.
- Route `render:error` and `handler:error` into bounded recovery; never expose a trapped
  automatic debug console. Confirm exact behavior against installed pinned types.
- Keep one renderer owner. React root unmount and renderer destruction must cover every
  exit/retry/handoff path; use the existing terminal fallback only as fail-safe.
- Reuse built-in React `testRender`/core test renderer for frame/input/resize tests.
- Align package Bun engine documentation with OpenTUI's `>=1.3.0` requirement and actually
  tested Bun versions. Source-only TypeScript changes need no native build; packaging smoke
  checks are separate from routinely compiling the CLI.

### Anti-slop adoption

- Vendor the bundled generic plugin into `tools/oxlint/anti-slop/`, preserving its license
  and reviewed source. Install checked-compatible Oxlint/plugin versions with Bun.
- Enable all generic anti-slop rules at error severity; add its optional Effect rule when
  Effect is a direct dependency. Relative-import service rule does not enforce alias imports.
- Add type-aware no-floating-promises with `ignoreVoid: false`, no-misused-promises, unsafe
  type/nonnull checks, and exhaustive tagged-state checks where supported. `void` is not an
  async ownership strategy. Verify options with the installed tool before committing config.
- The generic plugin deliberately rejects broad unknown parameters/runtime shape checks;
  use schema decoders at the I/O site and typed internal contracts, not laundering casts.
  Its explicit `cause: unknown` exception supports classified failure enrichment.
- Start execution over the new/refined corridor while recording legacy findings; expand
  to owned source/tests through the slices. Do not blanket-ignore legacy application files,
  weaken rules, or suppress meaningful findings merely to get a green gate.
- Ignore generated/vendored/agent-tooling assets, not whole owned boundaries. Keep Prettier
  as the existing formatting authority and `bun test` as the test runner.

## RGR test plan

One failing observable behavior → minimal implementation → refactor while green; do not
write a horizontal pile of tests before any working path. Replace dependencies through the
production runner/backend/runtime seam, not module mocking.

1. **Launcher contract:** actual wrapper preserves caller cwd; selected initial project
   launches with empty query; literal path errors cannot become unrelated creation.
2. **Plan identity:** row's Focus action opens the same complete reference; duplicate Herdr
   labels and tmux name/path conflicts do not select arbitrary targets.
3. **Retained Agents:** rendered standard/vim/search modes show and navigate Agents; native
   same-tab panes remain distinct; empty `Agents` workspace exists; stats access count is zero.
4. **Command ownership:** nonzero exit versus spawn failure, bounded concurrent stderr/stdout,
   timeout, interrupted read, late completion, and query resources released once. Mutation
   uncertainty is not automatically retried. Test owned disposable subprocesses only.
5. **Backend conformance:** recording command fixtures for both adapters; exact target IDs,
   duplicate names, multi-client counts, missing/stopped/incompatible backend, native error
   envelopes, server change, and capability-driven controls.
6. **Lifecycle outcomes:** created workspace followed by failed startup; clone followed by
   failed launch; rename followed by failed refresh; close followed by failed focus. Assert
   preserved resources and recovery wording.
7. **Async publication:** query A finishing after B, inventory refresh overlapping view
   changes, cached discovery/config changes, stable selection across incremental results.
8. **UI/focus/resize:** headless frames at 60×18, 80×24, 120×36; one viewport/selection, long
   paths/names, empty lists, modal windowing, typed text versus commands, textarea reset.
9. **Themes:** named theme stays pinned; System changes live; preview/cancel/failed commit;
   no reset of query/selection; no palette filesystem read during selection-only navigation.
10. **Reporting:** secrets inside message/stack/causes/URLs, hostile/circular values, OSC/CSI,
    Markdown fences, large Unicode reports, absent runtime context, unavailable browser/copy,
    local confirmation, URL truncation, formatter/teardown failure. No raw-error headline.
11. **Cleanup:** no implicit selection; exact scope guards; target disappearing mid-review;
    group-close refusal leaves group intact; partial batch retry skips completed targets.
12. **Terminal handoff:** disposable tmux server / explicitly user-approved isolated Herdr
    session, never real unrelated workspaces. Restore terminal before external attach.

Use temporary filesystem fixtures and captured protocol responses for ordinary tests.
Property tests are useful for report sanitization, query publication/selection transitions,
and path/name codecs; add fast-check only where those tests justify the dependency.

## Acceptance and performance evidence

- [ ] Core launch/switch/create/rename/close paths pass on both backend adapters.
- [ ] Herdr wins outside-context auto selection when compatible/running; explicit preference
      and current multiplexer ownership remain deterministic and documented.
- [ ] Agents section, exact native targets, tmux naming, and existing themes remain functional.
- [ ] No statistics-side SQLite access, OpenCode model/export call, or stats timer remains.
- [ ] Enter with a selected empty-query candidate works; intent and executed target agree.
- [ ] No stale request resets newer query/results/selection; no overlapping submission.
- [ ] Expected failures stay recoverable; partial effects and uncertainty are accurately shown.
- [ ] Opening an issue requires local review/confirmation; all report surfaces are sanitized.
- [ ] Theme change/preview works on all new screens without application-state resets.
- [ ] Cleanup never deletes files/worktrees/branches or expands to an unreviewed group.
- [ ] Retry/exit releases app-owned resources; terminal fallback remains usable if cleanup fails.
- [ ] Owned source and tests pass typecheck, Bun tests, and lint without unsafe escape hatches.

D1 measures cold start → first usable frame, cached projects → first results, warm query →
frame p50/p95, native FFF query cost, detail latency, command counts, and idle/resource work.
Use repeatable 200-session/5,000-project fixtures plus the user's real configured roots with
their permission. Benchmarks use the same host, Bun version, dimensions, and warm/cold state;
do not convert noisy wall-clock benchmarks into brittle CI tests.

Structural performance gates are deterministic: no navigation-only backend query or theme
filesystem read, zero statistics work, one single-flight inventory task, one latest-query
publisher, bounded visible rows/output/root concurrency, and complete owned-resource cleanup.
Compare measured latency before/after; choose absolute latency budgets from that baseline,
not from an unverified promise that Effect or a framework change makes everything faster.

## Risks and open decisions

| Risk                                                                                                | Mitigation / owner                                                                                                               |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Stable OpenTUI minor upgrade alters native lifecycle/input behavior.                                | Isolated D2, pinned pair, rendered tests and explicit terminal smoke checks; implementer.                                        |
| Effect 4 is newly stable; examples/packages may still target v3 or prereleases.                     | Exact v4 docs/types, pinned adoption slice, no copied beta API assumptions; implementer.                                         |
| Installed Herdr capability/response contract differs from existing protocol-17 adapter assumptions. | Capture sanitized current-version status/schema/operation fixtures in D1; gate native focus by verified capability; implementer. |
| Performance effort grows into a socket client or framework rewrite.                                 | Profile first; direct events/worker/renderer changes require new evidence and approval; maintainer.                              |
| Private data leaks through exception strings despite structured context.                            | Avoid arbitrary serialization, bounded sanitization everywhere, local sharing review; implementer and reporting user.            |
| Close kills work or inadvertently expands to linked workspaces.                                     | Explicit exact scope, no automatic group/worktree cleanup, partial outcome tests; implementer.                                   |
| Existing config normalizations and title-based pins have intentional behavior.                      | Characterize before codec changes; preserve shape and expose ambiguous rename/pin effects; maintainer.                           |
| Scope grows to remote machines, layouts, or agent orchestration.                                    | Leave those to Herdr; separate proposal required; maintainer.                                                                    |

Confirmed by the maintainer in refinement:

1. List-first progressive details, not a permanent two-column default.
2. Project-first New with explicit file/name/clone actions.
3. Cleanup means reviewed session/workspace closure only; no worktree/filesystem deletion.

Deferred optional scope cut, not part of the approved defaults: move automatic package
installation out of picker startup into an explicitly approved update action. Current
`autoUpdate` defaults true and can install globally (`src/config/index.ts:397`,
`src/update/index.ts:49-70`). This is not required for the first rework slices and must not
silently override an existing user's configuration. Owner: maintainer, separate decision.

## What to borrow from current OpenCode v2

Paths below are relative to the upstream OpenCode repository, pinned at the commit above;
they are not mux-sesh files. These implementations were inspected, not just older docs.

1. **Semantic live theme roles, without remounts.**
   `packages/theme/src/tui/types.ts:25-50` separates text, form fields, actions, and feedback.
   `packages/tui/src/theme/component.ts:5-46` supplies live getters;
   `packages/tui/src/context/theme.tsx:385-395` changes surfaces without remounting children.
   Translate the small useful role set into mux-sesh's existing theme context. Do not import
   hue scales, syntax tokens, or the whole resolver. Preserve query/selection/dialog state.
2. **One focus owner and typed action eligibility.**
   `packages/tui/src/ui/dialog.tsx:90-113,170-174` suspends background shortcuts, remembers
   focus, and restores only a surviving target. `packages/tui/src/ui/dialog-select.tsx:48-64`
   distinguishes selection-required actions from global actions. New must still work when
   a list is empty. Borrow the rules, not the plugin-aware keymap framework or its type escapes.
3. **Compact, bounded creation steps.**
   `packages/tui/src/ui/dialog.tsx:14-17,64-67` bounds preferred dialog sizes to terminal width.
   `packages/tui/src/ui/dialog-prompt.tsx:31-50,82-96` guards submit/focus while busy.
   Use this for project-first New, compact optional fields, and explicit file/name/clone
   actions. Keep search/selection when cancelling back; do not copy a chat navigation hierarchy.
4. **Fixture-driven real components.**
   `packages/tui/src/feature-plugins/system/storybook/session-location-missing.tsx:16-34,61-70`
   renders the production recovery component with local fixture actions.
   `packages/tui/test/cli/tui/dialog-select.test.tsx:161-197,222-239` drives input, waits for
   observable frames/focus, and destroys the renderer. Build a small React fixture harness,
   not the storybook plugin/router infrastructure; do not copy its unsafe assertions.
5. **Scoped processes and local operational errors.**
   `packages/util/src/process.ts:57-68,121-196` separates successful exit from completion,
   scopes the handle, drains bounded streams concurrently, and supports timeout/cancellation.
   `packages/tui/src/component/dialog-session-list.tsx:78-121` degrades transient transport
   errors locally and falls back to usable cached/local data. Port those principles through
   the Bun runner; do not import global Node layers or expose raw command/stderr errors.

**Do not copy blindly:** the pinned TUI uses Solid and Effect `4.0.0-rc.112`, not this repo's
React or the proposed stable Effect `4.0.0`. Port behavior and validate installed APIs.
`packages/tui/src/component/error-component.tsx:221-257` budgets encoded issue URLs well,
but puts message/stack directly into issue parameters without redaction at that builder.
Keep mux-sesh's stronger local-review/sanitization boundary instead. No daemon, generated
client, plugin bus, message storage, global service graph, or statistics should come across.

### Additional repository guidance

The latest fetched v2 [`AGENTS.md`](https://github.com/sst/opencode/blob/41516c78c8387a86e998a90043265a33a870276d/AGENTS.md)
was inspected directly. Its useful guidance is transferable without copying OpenCode's
application architecture:

- **Semantic theme roles:** use feedback colors for actual outcomes/status, form-field
  colors for inputs/selection, and action colors for actions. Test light/dark defaults and
  custom-theme fallback when the token surface changes. Translate into existing mux-sesh
  tokens rather than importing a complete foreign theme framework.
- **Real-component stories:** fixture-driven states render production components, with
  local-only side effects, explicit controls/reset, and narrow/wide layout checks. A small
  mux-sesh development fixture entrypoint is enough; no plugin/storybook framework needed.
- **Decode at the owner boundary:** parse once; pass typed values inward; keep synchronous
  parsing/policy synchronous rather than wrapping everything in Effect.
- **Explicit dependency direction:** schema/protocol and core/service ownership are separate.
  Apply the smaller UI → session operations → adapter/codec direction here, not its server,
  generated client, SDK, or durable-event architecture.
- **Startup-sensitive imports:** lazy-load heavy branch-specific code only where needed.
  Already-used FFF laziness is worth retaining; consider backend/theme catalog laziness only
  after the cold-start baseline identifies their cost.

Apply the verified guidelines and behavior patterns above, not an architectural transplant.

## External references

- [OpenTUI v0.5.14 release](https://github.com/anomalyco/opentui/releases/tag/v0.5.14),
  [v0.5.0 upgrade boundary](https://github.com/anomalyco/opentui/releases/tag/v0.5.0),
  [renderer lifecycle](https://github.com/anomalyco/opentui/blob/v0.5.14/packages/core/src/renderer.ts).
- [Effect v4 runtime](https://www.effect.website/docs/v4/runtime),
  [expected failures](https://www.effect.website/docs/v4/error-management/expected-errors),
  [Schema](https://www.effect.website/docs/v4/schema/getting-started).
- [Anti-slop](https://github.com/dmmulroy/anti-slop),
  [Oxlint type-aware rules](https://oxc.rs/docs/guide/usage/linter/type-aware).
- [Herdr CLI reference](https://herdr.dev/docs/cli-reference), installed `0.9.1` help;
  [current Herdr source/docs](https://github.com/herdrdev/herdr).
- [tmux native IDs](https://github.com/tmux/tmux/blob/master/format.c).
- [OpenCode v2 docs](https://opencode.ai/v2/docs/) and pinned `origin/v2` source.
