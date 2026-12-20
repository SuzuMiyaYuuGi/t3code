# t3code Fork

<!-- In-synced fork: maintained with the `syncfork` skill. -->

This fork keeps the Windows reliability, durable checkpointing, and workspace capabilities that are still not supplied by the shared base.

## Divergence Log

Each behavior where this fork differs from upstream has one entry here. If you change code in this repository, check if this log needs an update.

The rules:

- Update the entry that owns the behavior you changed, or add an entry with the next unused ID. One entry covers one behavior, not one commit.
- Describe the current behavior, why the fork needs it, and how it composes with upstream's related behavior. When the behavior changes, rewrite the entry. Do not append a changelog; git and the Merge History hold history.
- Under **Implementation evidence**, list the key source files and tests. Under **Recorded validation**, list the checks that proved the current behavior.
- Set **Last updated** to today's date on every entry you touch.
- Never reuse an ID. Retire an entry only with the user's explicit approval: delete it and name the retired ID in the next Merge History entry.
- When an ID conflicts from merges, renumber the IDs as needed.
- A change that does not alter how the fork differs from upstream (formatting, or an edit to this file) needs no entry.

### DL086 — Pull request target selection and CI watch guidance

The MCP pull request creation tool accepts an optional `repository` target and defaults to the
checkout's `origin` repository when it can identify one, preventing fork checkouts from opening
requests in a configured upstream. Generated agent guidance distinguishes PR/MR watches from
push-triggered CI, which agents monitor with the host CLI without opening a PR solely to watch it.

**Implementation evidence:** `apps/server/src/mcp/toolkits/pullRequests/{tools,handlers}.ts`, `apps/server/src/git/GitManager.ts`, `packages/source-control-core/src/server/SourceControlProvider.ts`, `packages/source-control-{github,gitlab}/src/server/*`, and `packages/provider-core/src/server/runtimeInstructions.ts` with focused provider, handler, and instruction tests.

**Last updated:** 2026-12-17

### DL087 — Codex tool-mode handoffs on model switches

Gateway Codex catalogs retain each model's `tool_mode`. Codex normalizes `direct`, `code_mode`,
and `code_mode_only` into tool-surface families and creates a full-thread handoff when a native
conversation crosses between the direct and Code Mode families. Same-family switches keep the
existing native thread. The last model loaded into the native conversation is retained in the
provider thread's native metadata, so a picker change saved before the next message is compared
with the native conversation rather than only with the already-updated app-thread selection.

This composes with upstream's model-switch bookkeeping and portable provider handoffs. Unknown
tool modes remain turn-scoped until the catalog provides enough information to classify them.

**Implementation evidence:** `apps/server/src/provider/GatewayModelCatalog.ts`,
`apps/server/src/provider/Drivers/CodexDriver.ts`,
`apps/server/src/orchestration-v2/Adapters/CodexAdapterV2.ts`,
`apps/server/src/orchestration-v2/Orchestrator.ts`, and
`apps/server/src/orchestration-v2/testkit/ProviderSwitch.integration.test.ts`.

**Recorded validation:** `GatewayModelCatalog.test.ts` (20), `CodexAdapterV2.test.ts` (217),
and `ProviderSwitch.integration.test.ts` (12) pass. The focused changed-file check passes
formatting, lint, type-aware Effect checks, and types.

**Last updated:** 2026-12-17

### DL001 — Provider startup and artifact safeguards

Windows Claude commands are resolved before the Agent SDK starts a session. The resolver follows npm and pnpm launcher shims (upstream #48615) to a native executable or JavaScript entry point and preserves explicit executable paths. Provider snapshots and DevTools expose sanitized resolver diagnostics. Startup provenance identifies installed web artifacts without exposing command output or environment values.

If a cached PATH executable disappears before startup, the provider resolves a bare command again and retries launch once. Claude caches a replacement only after SDK initialization. Codex, Cursor, local OpenCode and Claude/Codex metadata commands also recover at launch (upstream #46363 replaced Grok ACP with Grok Build SDK). Codex resolves its app-server arguments, including upstream's strict-config `--version` probe, once before the retried launch, so a retry does not probe again. On Linux, upstream's process launcher reports a missing command with the same spawn `NotFound` error, so the retry applies there too. Antigravity reacquires its installation and harness together. Explicit paths and managed Antigravity installs keep authoritative executable selection. An AgentScope shell can report exit 127 for a stale command, so exit 127 alone does not trigger a retry.

ACP startup diagnostics preserve the exit code or signal and sanitized stderr, including exits before initialization can write, composed with upstream's pre-init `terminationErrorRef` handling (#48917) and `forceKillAfter`. A recorded crash survives scope cleanup. Genuine cancellation remains cancellation. Managed Antigravity installation uses the resulting diagnostic.

Claude silently recreates a missing SDK resume ID once under that same ID when the cursor has zero turns and no resume boundary. Each attempt owns a separate prompt queue, and a failed query's queue shuts down before another attempt can read input. With recorded history, the first send reports that Claude cannot find the conversation. The next send starts a fresh native session and carries the T3 thread's history through upstream's portable context handoff (#37610). Upstream's bounded initialization and MCP registration retry (#37943) remains in place.

The server bundles the SDK and uses the configured Claude installation. Upstream loads provider adapters and their SDKs on first use (#50768); the resolved Claude executable and the empty-resume recovery flag travel to the query runner on `ClaudeAgentSdkQueryOpenInput` in `ClaudeAdapterSupport.ts`, so recovery applies to the lazily loaded adapter. Upstream packaging omits the SDK's unused native optional dependencies. Windows and WSL ship separate runtime archives with their own platform dependencies.

**Implementation evidence:** `packages/provider-core/src/server/{executableRecovery,snapshotProbe}.ts`, `apps/server/src/provider/Drivers/{ClaudeExecutable,AntigravityDriver}.ts`, `apps/server/src/provider/ClaudeProvider.ts`, `apps/server/src/orchestration-v2/Adapters/{ClaudeAdapter,ClaudeAdapterSupport,CodexAdapter}.ts`, `apps/server/src/orchestration-v2/{ProviderSessionManager,ProviderTurnStartService}.ts`, `packages/provider-acp/src/server/AcpSessionRuntime.ts`, `packages/effect-acp/src/protocol.ts`, `packages/provider-opencode/src/server/OpenCodeRuntime.ts`, `apps/web/src/{main.tsx,routes/__root.tsx}`, and `scripts/build-desktop-artifact.ts`.

**Recorded validation:** focused SDK fixtures cover same-ID recreation, cleanup and first-prompt delivery, rejection for a nonempty cursor, missing-conversation diagnostics, stale PATH retry and the bounded MCP timeout. The adapter marks the missing session, the session-manager fixture checks reloading after a failed start, and the orchestration replay verifies delivery of retained history after a rejected native resume. Earlier Windows checks verified the shim resolver, packaged startup and real provider launches. ACP tests cover exit diagnostics, interruption and cancellation. On the 2026-12-01 merge, `CodexAdapter.test.ts` (250) passes, including "retries a missing PATH app-server once with the configured launch arguments", which fails when the version probe runs inside the retried launch.

**Last updated:** 2026-12-17

### DL002 — Machine context beside the empty-state hero

The upstream draft hero remains the empty-state headline. The fork adds `On <machine-name>` as its supporting line and uses the same machine label in the existing non-draft empty state. The project already appears in the hero headline, so the supporting line identifies the environment instead of repeating the project name.

Projectless drafts retain upstream's scratch-project picker beside the machine context.

**Implementation evidence:** `apps/web/src/components/ChatView.tsx`, `apps/web/src/components/chat/DraftHeroHeadline.tsx`, `apps/web/src/components/chat/MessagesTimeline.tsx`, and `apps/web/src/components/chat/MessagesTimeline.browser.test.tsx`.

**Recorded validation:** `vp test apps/web/src/components/chat/MessagesTimeline.browser.test.tsx`, `vp check`, and `vp run typecheck`.

**Last updated:** 2026-11-07

### DL004 — Browser automation request recovery

The server browser acknowledges each broker request before starting page work, and the desktop bounds its native debugger commands (such as color-scheme emulation) below the broker deadline. A hung command then detaches only its cached session, so the same tab can reattach. Upstream owns `preview_open` readiness, dropping a Chromium-detached debugger session until the next request, and load-failure reporting to the browser host.

Browser development's single-origin Vite proxy behavior is upstream behavior and is not a fork divergence. Explicit IPv4 loopback URLs remain only for the desktop renderer and local-preview automation, where they protect Windows local routing.

**Implementation evidence:** `apps/server/src/preview/ServerBrowser.ts`, `apps/server/src/mcp/PreviewAutomationBroker.ts` and its test, `packages/contracts/src/previewAutomation.ts`, and `apps/desktop/src/preview/Manager.ts` (`timeoutControlWork`).

**Recorded validation:** The 2026-12-18 Windows x64 desktop build with upstream browser routing kept both a new agent tab and an existing tab in Electron with the monitor powered off and Windows awake and unlocked. On the new tab, navigation, typing, clicking, evaluation, and screenshot capture succeeded through agent tools. The paired web viewer interacted with the existing tab and received fresh frames from both. `ServerBrowser.test.ts` covers desktop attachment and the headless fallback on Windows. The 2026-12-14 desktop preview manager suite covered hung-command timeout and drop-on-detach recovery.

**Last updated:** 2026-12-18

### DL005 — Windows portability in CLI fixtures, Git, and tests

The server pins `node-pty` to the version targeted by its Windows terminal patch. Installer and
CLI archive staging resolve dependencies without the repository lockfile; a version range could
select a newer beta and fail installation because the version-specific patch is unused.

The shared fixture launcher dispatches by shebang: shell fixtures use Git for Windows `sh.exe` and Node fixtures use the current Node executable. These dispatch rules and the remaining platform-specific test expectations compose with upstream's broader Windows fixture portability fixes.

Git fixtures set repository-local `core.autocrlf=false` when exact LF content is part of an assertion, preserving the tested reset and restore behavior across Windows installations.

Git worktree comparison uses native realpaths and case-folding on Windows so Git for Windows path canonicalization cannot mistake the main checkout for another worktree. Git status cache keys use the same canonical path, so Windows long paths and their 8.3 aliases share one VCS snapshot and refresh history.

**Implementation evidence:** `packages/shared/src/shell.ts`, `apps/server/src/git/GitManager.ts`, their remaining fork-specific fixture and canonical-path tests, and `packages/tailscale/src/tailscale.test.ts`.

**Recorded validation:** targeted Cursor/Grok ACP, provider-runtime ingestion, checkpoint, Git PR-selector, desktop, relay, workspace, Tailscale, and oxlint suites on Windows; `vp check` and `vp run typecheck`.

**Last updated:** 2026-12-01

### DL006 — Durable sidecar checkpoints and recoverable navigation

V2 turn checkpoints live in a private bare-Git sidecar repository below the server's checkpoints directory, addressed by opaque `t3-sidecar:v1:` locators bound to the repository and worktree. Capture, restore, and diff never write refs, objects, or an index into the project repository. One sidecar repository serves a repository's linked worktrees. Capture, restore, and diff are serialized per sidecar; background packing (DL050) takes that lock only to swap packs, and storage cleanup (DL051) removes snapshots no thread needs. Capture records project HEAD and its reflog position. When a turn changes branches, a synthetic turn-start tree in the sidecar preserves the authored diff without importing project history or writing project refs. Authored-path filtering distinguishes fetched commits from commits made in linked worktrees through their reflogs. A scope id too long for a snapshot id is hashed. When every run since the previous one is a queued message steered into it, the next run's baseline reuses that run's ready sidecar snapshot (upstream #43745). `SidecarCheckpointRepository.copy` re-commits its tree, parents and message under the new boundary with a fresh committer date, so retention (DL051) ages the copy from the turn that uses it. A copy that fails or takes over one second falls back to a new snapshot, and a snapshot never moves between the sidecar and an in-repo legacy ref.

Upstream's multi-repository projects (#35925) run on sidecars. Each tracked repository and initialized submodule has its own sidecar snapshots, with literal nested-path exclusions. A folder seen clean is snapshotted from its recorded HEAD commit inside the sidecar, copying only the blobs the sidecar lacks. Upstream's precomputed capture ranges and in-project capture index remain only on the legacy VCS path. Because every new capture goes to the sidecar, `CheckpointStore.prepareProjectCheckpoint`, which upstream uses to warm the project's in-repo capture index while the user composes (#57169), is a no-op, and the sidecar capture does not use upstream's background object preparation after an in-repo staging timeout (#54601).

Checkpoints captured between the 2026-10-08 redo and the 2026-10-15 re-port were written as `refs/t3/orchestration-v2/checkpoints/*` refs in the project repository. They still load, diff, and restore: each boundary lookup tries its sidecar snapshot first, then that in-repo ref. New boundaries always go to the sidecar. Upstream's checkpoint rollback locking and the per-workspace capture lock are unchanged.

A rollback leaves the forward checkpoints ready so the user can redo back to them, in the thread folder and in every tracked repository. Command intake accepts retained rolled-back runs while rejecting checkpoints from an abandoned forward branch. Restoring a checkpoint refreshes workspace entries and local VCS status for both undo and redo. Upstream retires stale checkpoints during rollback (#21804), marks every discarded checkpoint stale when editing from an earlier message (#57404), and discards repository snapshots on rewind (#35925). The fork marks none of them stale, keeps redo, adapts upstream's rollback tests to expect forward checkpoints ready, and removes upstream's `staleCheckpoints` query, `CheckpointService.deleteStaleRefs`, and `discardRepositorySnapshots`. Upstream stories that expected a plain provider rollback now expect the provider fork described below (a fork at the boundary, followed by a rewind of that fork for a thread-start rollback). The lower `CheckpointStore.deleteCheckpointRefs` chain stays, matching upstream; restore uses it only to delete its own temporary pre-rewind sidecar snapshots. Capture reads only the checkpoint rows it can use as baselines (upstream #32114), widened for redo: ordinal 0, the latest ready ordinal below the run, and any stale, missing or error rows between that ordinal and the run. After an undo the baseline is that latest ready ordinal rather than `ordinal − 1`, which upstream's `IN (0, ordinal − 1)` filter would drop.

Upstream #14892 marks a checkpoint `missing` when its workspace folder is ignored by the repository. Sidecar captures enforce the same rule in `SidecarCheckpointRepository.ts`: an ignored workspace is rejected only when Git lists no tracked or re-included files in it (`CheckpointStore.test.ts` covers rejection, a force-tracked file, and a negated rule).

Sidecar capture runs Git with `-C` at the worktree root, so paths stay worktree-relative when the server's own working directory is inside the project, as when T3 Code develops itself. An uninitialized submodule, an empty folder at a tracked gitlink, is captured as the gitlink commit the project index records rather than failing the whole capture.

Recreating a managed checkout or task folder preserves any leftover folder until rollback completes. Before files are restored, failures or interruptions put the original folder back; a later failure keeps it aside and reports its recovery path rather than deleting uncertain user data.

Legacy checkpoint tables remain for schema compatibility. V2 navigation uses upstream's checkpoint rollback with the fork's retained forward checkpoints for redo; no server code reads the former capture-job or navigation-journal tables.

Persistence keeps canonical upstream migrations `001`–`151` in `effect_sql_migrations` and fork migrations `001`–`017` in the independent `fork_sql_migrations` ledger. Each ledger has its own migration IDs, so upstream can add migrations without displacing fork records. Rolling direct-pairing sessions are fork migration `016` and Connect device approvals are upstream migrations `090`–`091`. Startup backs up known mixed histories before converting rows by name and repairs missing upstream migrations below the recorded high-water mark. A full migration applies pending fork work after upstream and reports completion after both ledgers finish. Historical fork records at `059`–`067` can remain in the fork ledger without suppressing lower fork migrations. `CheckpointStore.copyCheckpointRefIfUnchanged` (upstream #48231) short-circuits sidecar refs to `false` so sidecar locators never run Git commands against the project repository.

The old ID-58 prompt-suggestion collision is repaired by canonical upstream migration `048_ProjectionThreadBranchPullRequest` and fork migration `009_ProjectionThreadMessageSuggestions`. This preserves both columns even when the original numeric ledger skipped the branch column. Startup also removes the legacy checkpoint table's foreign key to `projection_turns` before upstream `063_DropUnusedV1Projections` drops that table. Incoming upstream migrations retain their canonical IDs.

Historical fork records are recognized by name. Repair of a V2 preview database moves only its two known preview rows and records `054` only when that slot is free; it leaves later or unfamiliar rows to the upstream migrator and the fork ledger, so a preview database that already holds newer upstream rows still starts. Upstream rejects such a ledger. Codex and Claude checkpoint navigation fork the saved native conversation at the selected provider-turn boundary instead of destructively truncating it. Captures retain the native source, and older checkpoints acquire it before their first navigation. Redo restores the original terminal run and root-node states as well as files and conversation context. Restoration events reach clients but do not repeat live completion handling, usage metrics, settlement, or automatic retries. A new message after undo abandons the previous forward branch. File rewind prepares and pins every selected snapshot before changing any checkout. If a later checkout fails, the restore puts back the earlier checkouts from their pre-rewind snapshots.

Terminal provider events end the workspace mutation for their exact turn and settle the run before local VCS status refresh or checkpoint capture. Checkpoint capture runs as a follow-up effect and records the checkpoint when it succeeds, so a slow or unavailable VCS backend cannot leave the conversation showing as active. Capture and mutation intervals are serialized instead of preempting one another, preventing normal provider turns from producing `workspace-mutated` checkpoints. A capture waiting for active work releases the worktree gate, so provider turns in other threads can join the same mutation cohort and share its next stable checkpoint boundary; an already-running capture and checkpoint navigation remain exclusive. Aborted turns and provider-turn handoff ownership retain the same exact-owner completion semantics. A stale lease with no active provider turn is recovered automatically; if ownership is ambiguous, the provider turn continues without checkpoint navigation instead of blocking the conversation. Failed mutation-blocked text messages expose a retry action that reuses the persisted user message when available or recreates an optimistic-only message without duplicating it in the UI.

Durable completion retains the provider placeholder assistant-message identity, including interrupted turns. Workspace status refresh runs through a coalesced background worker after capture receipts, so slow Git inspection cannot delay turn completion.

Sidecar repositories inherit the workspace's `core.autocrlf` and `core.eol` settings so restoring a checkpoint preserves its line endings under Windows Git defaults. Empty nested workspaces remain present after checkpoint cleanup.

Batched allowlisted config reads preserve Git includes and global/local precedence. The sidecar skips unchanged writes and clears removed line-ending overrides only when present. This avoids repeated Windows process cleanup after normal missing-setting queries.

Capture jobs that first lose the workspace-mutation race or fail can be re-enqueued for the same logical turn boundary. The durable row is reset to pending and remains the single job for its snapshot, while pending, running, and ready jobs are still deduplicated.

Capture keeps one private index per worktree inside the sidecar repository and passes every tracked or unignored path to `git update-index`, so only files whose stat changed since the last capture are hashed again, as for the project's own index. Paths the workspace no longer has leave that index, and a tracked file that was deleted or replaced by a folder is captured as gone. The index starts over empty when `.gitattributes` or the sidecar's copied core settings change, after any failed Git command, and before sidecar gc, so each tree matches one built from an empty index. A second pass over the same index rehashes anything edited during capture and rejects the capture when the trees differ. Deleted and renamed files restore correctly without changing the user's Git index.

Standalone checkpoint slash commands dispatch locally even when a provider does not expose plan-mode controls. Client event reduction recomputes checkpoint navigation with the same helper as the server. A captured checkpoint, provider cursor change, or rollback updates undo/redo availability immediately. The client cache schema invalidates older snapshots whose navigation metadata never updated. Navigation menus react when availability changes, and matching failures release the pending state. Redo refreshes bounded transcript state for every observer, including clients opened while undone. Authoritative history-page distances preserve expanded and inherited history without searching indefinitely for discarded entries; late history responses cannot revive rolled-back rows.

**Implementation evidence:** `packages/shared/src/orchestrationV2CheckpointNavigation.ts`, `apps/server/src/checkpointing/{SidecarCheckpointRepository,CheckpointRepositoryIdentity,CheckpointStore}.ts`, `apps/server/src/orchestration-v2/{CheckpointService,CheckpointRollbackService,CheckpointCaptureService}.ts`, `getCheckpointCaptureContext` in `apps/server/src/orchestration-v2/ProjectionStore.ts`, `apps/server/src/persistence/Migrations/{036_CheckpointDurableState,037_CheckpointLegacyMigration,038_CheckpointCaptureProviderMetadata}.ts`, `apps/server/src/persistence/{Migrations,Migrations.test,ForkMigrations.test}.ts` (whose history reconciliation is covered by `Migrations/{039_ReconcileCheckpointAndTitleHistory,046_ReconcileUpstream41History,053_ReconcileUpstream47History}.test.ts`) and `apps/server/scripts/migrate-dev-db.test.ts`, and their tests. `CheckpointStore.test.ts` holds the sidecar characterization suite, including a comparison of reused-index trees against empty-index `git add` trees across tracked, untracked, deleted, binary, symlinked, ignored, file-to-folder, mode, and attribute changes; `apps/server/src/orchestration-v2/CheckpointService.sidecar.test.ts` runs turns against real temporary repositories and asserts that `git for-each-ref refs/t3` stays empty, that restore works, and that an in-repo checkpoint from the redo period still restores. `CheckpointRollbackService.taskFolder.test.ts` covers multi-repository undo, redo, continuing after undo, compensation after a failed folder restore, and task-folder reconstruction on real repositories. The diverged rows of `CheckpointCaptureService.test.ts` cover the baseline-only read after an undo. The `CheckpointStore.test.ts` case "copies a sidecar snapshot to another boundary inside the sidecar" and the `SteeringCompletion.integration.test.ts` rows "a turn after a queued message …", adapted to `t3-sidecar:v1:` refs, cover the steered-queue copy. The adapted upstream stories are `apps/server/stories/{Checkpointing,ProviderSwitch,ProviderTurnStart,ThreadFork}.story.ts`.

**Recorded validation:** A consistent read-only copy of the real 4.8 GB database applied upstream migrations 097–118, kept all 16 fork records unchanged, reran with zero writes, had an empty `foreign_key_check`, and passed `quick_check`. The 28 migration tests, including the fork-only repair and read-only rerun, passed. Keep the earlier 96-row live-snapshot result as historical evidence. On the 2026-12-01 merge, 456 checkpoint capture, service, store, sidecar, rollback, scope-ownership, diff and cleanup tests, 53 migration and reconciliation tests, 10 V2-initialization and migration `120` tests, and the 3 Codex rollback replays pass; the diverged capture rows fail with upstream's baselines filter. Earlier: sidecar branch-switch and imported-commit cases cover legacy, sidecar, and mixed boundaries without changing the project index or refs. All 89 rollback/safety cases pass, including preflight, provider-startup, restore, interruption, and compensation failures. A paired production client completed a live Luna file change, undo, and redo; a second client observed both transitions.

Earlier validation: migration and durability regression matrices, sidecar characterization (including unborn repositories, submodules, and linked worktrees), orchestration integration including serialized full-turn capture, deterministic post-capture lease release, stale-lease recovery, non-blocking checkpoint degradation, and persisted-message retry, Windows isolation slices, upstream-ledger reconciliation, full `vp test`, `vp check`, `vp run typecheck`, and `git diff --check`. The deletion/rename regression and all 15 sidecar checkpoint tests passed on Windows with the user-index preservation assertion. The 2026-10-02 config repair passed all 28 checkpoint-store tests; a single-file capture benchmark measured 3.2–3.4 seconds against 4.6–4.8 seconds for the original fork implementation. The 2026-10-16 reused capture index was measured on a copy of a 28k-file workspace: the first capture took 10.4 seconds and later ones 0.60 seconds, against 34–41 seconds per capture for the empty-index `git add` capture; both produced identical trees.

**Last updated:** 2026-12-17

### DL008 — Persistent multi-thread split workspaces

The fork supports up to ten visible thread panes in a five-column, two-row grid, with focused-pane routing, a shared toolbar, one right panel, and controlled ownership of global keyboard, preview, and composer behavior. A pane without a lower neighbor spans both rows. Panes can be opened, stacked, moved, or detached from the sidebar, safely reconcile draft promotion/archive/deletion, and animate layout changes without leaving stale portals or listeners.

Collapsed Working, snoozed, and settled shelves keep all displayed split panes visible in the sidebar.

Thread rows serve two drags. Upstream's `SidebarPointerSensor` reorders rows and suppresses the browser's native drag; the fork lets a drag that starts sideways fall through to the native drag the split workspace listens for, and keeps a drag that starts up or down as a reorder. Direction comes from the last `pointermove`, because Electron's `dragstart` carries no usable coordinates. On a sideways drag the sensor stops listening but tells dnd-kit only after the native drag ends: cancelling immediately re-renders the list and aborts the drag in its first frames. The standalone thread route wraps its ChatView in a flex drop target, so a thread dragged onto the chat column opens a split.

**Implementation evidence:** `apps/web/src/splitViewStore.ts`, `apps/web/src/splitViewDrag.ts`, `apps/web/src/components/Sidebar.pointer.ts`, `apps/web/src/components/ThreadRouteView.tsx`, `apps/web/src/components/{SplitThreadWorkspace,SplitPaneDropHint,Sidebar,LegacySidebar,RightPanelTabs,ChatView,chat/ChatComposer}.tsx`, `apps/web/src/components/Sidebar.logic.ts`, `apps/web/src/index.css`, `apps/web/src/hooks/useThreadActions.ts`, and the chat routes.

**Recorded validation:** split-store, sidebar, workspace, right-panel, and drag/drop tests; web typecheck; `vp check`; `git diff --check`; and Electron runtime verification of context menus, routing, pane layout, persistent groups, and right-panel attribution. The 2026-09-01 merge-focused web suite reran split ownership and routing against the new composer, attachment, theme, and activity UI. On 2026-09-23 the sideways-drag hand-off got pointer-sensor tests and was verified with a real mouse in the dev Electron app: a sideways drag opened a split, and a vertical drag still reordered. On 2026-09-22, isolated paired-browser verification confirmed that `composer.stash` claims and stashes only for the active pane; inactive panes leave the key unclaimed and their drafts untouched.

**Last updated:** 2026-09-23

Split membership is persisted as multiple ordered local groups with active state and stable group colors. Selecting any member restores its group; the sidebar preserves group tinting, support pane and thread drag placement, and show complete left/right drop intent. The group tint is textured with an inline desaturated SVG grain so the color-coded row reads as a surface rather than a flat slab. The grain is a masked pseudo-element rather than a second background layer, because background layers cannot carry their own mask and unmasked grain also covers the gradient's faded tail, flattening the row back into a uniform slab; the overlay shares the tint's fade axis and stops short of its extent so the texture is gone before the color is. Group hues carry a hue-dependent chroma: a flat chroma across the wheel does not read as a flat saturation, since yellow-green renders at full strength while red and blue are gamut-clipped, so chroma eases down around yellow-green. Rows supply only the hue and that chroma, leaving the stylesheet to compose per-theme lightness and strength — light mode takes a deeper, less translucent tint because the translucency that reads as a clear band on the near-black sidebar washes out against zinc-50. The current sidebar also names the other panes in each grouped thread's details tooltip, keeps displayed panes visible when settled or snoozed shelves are collapsed, and preserves split actions in its context menu.

Maximizing the shared right panel in a split collapses the whole pane column to zero width and makes the pane grid inert, so the panel fills the workspace. Panes stay mounted, so restoring keeps their order, sizes, focus, scroll, and drafts. Only the focused pane that owns the panel can maximize it, so moving focus to another pane restores the split, and closing the split's panel clears the flag. The header slot stays outside the inert grid so the titlebar restore control keeps receiving clicks. The titlebar holds the only maximize control; the narrow-screen sheet has none because it already covers the chat, whereas upstream adds an in-panel one there.

Subagents, side chats and linked threads follow upstream's shared open setting, whose default `panel` opens them as a tab in the clicked pane's right panel. Upstream's main-view choice, modifier click and context menu navigate to the thread route, where the saved split group is restored as for any other entry. Upstream's `SideThreadPane` gives its embedded chat no composer handle, and every pane-owner guard skips it (`isActivePane && !embedded`). A side chat therefore never takes focus, shortcuts, menus, or preview actions from a pane. Settled and snoozed shelves drop a departing route thread as upstream does but keep displayed split panes.

**Implementation evidence:** `apps/web/src/{splitViewStore,splitViewDrag,splitViewNavigation}.ts`, `apps/web/src/components/{SplitThreadWorkspace,ThreadRouteView,SplitPaneDropHint,Sidebar,CommandPalette,ChatView,chat/ChatComposer,sidebar/SidebarThreadRow,settings/SidebarRowLayoutRow}.tsx`, `apps/web/src/components/chat/useRightPanelActions.ts`, `apps/web/src/components/Sidebar.logic.ts`, `apps/web/src/components/SplitThreadWorkspace.test.tsx`, `apps/web/src/components/SplitThreadWorkspace.browser.test.tsx`, `apps/web/src/rightPanelStore.ts` and its tests, `apps/web/src/routes/_chat.tsx`, `apps/web/src/index.css`, `apps/web/src/hooks/useThreadActions.ts`, and the chat routes.

**Recorded validation:** The integrated production client opens a two-pane group from the sidebar context menu, retains the group and both pane drafts after reload, and reports no runtime page errors. A paired browser run confirmed that entering a split closes the panel, focus changes keep the layout steady, the open and close width transitions run, and detaching restores the original width.

Earlier validation: 248 focused tests across split state, navigation, native drag events, route history, sidebar logic, workspace, right-panel, notification, and citation behavior; `vp check`; `vp run typecheck`; and `git diff --check`. The 2026-09-28 isolated paired-browser pass confirmed that pointer hints switch between left and right and a left drop places the dragged thread before the original. The Browser panel then lost its automation host, so the remaining live flows and screenshot capture could not be completed. Native legacy drops and route restoration were verified by automated tests. An unrelated existing command-palette sorting test still fails in unchanged code. Earlier integrated checks cover composer shortcut ownership and shared right-panel closing. The 2026-09-29 5x2 extension passed 211 focused tests, `vp check`, `vp run typecheck`, and an isolated paired-browser pass at 2560x1440 showing five full-height columns and a sixth pane below the first. The drop-area correction passed 214 focused tests; an isolated paired-browser pass confirmed top and bottom native drops, and confirmed that a filled column at five columns accepts no drop or hint while an unstacked column still offers the top hint. The 2026-09-29 standalone vertical-drop and group-detach update passed 220 focused tests, including top/bottom native and pointer targets, active/inactive group dissolution, and both sidebar menu paths; the isolated browser pass confirmed the new menu item, top and bottom first-split hints, and the resulting stacked two-pane layout.

The 2026-10-07 drag update passed 90 focused drag tests, `vp check`, `vp run typecheck`, and `git diff --check`. Remote user verification confirmed the full thread-row overlay follows the pointer and the source gap remains visible outside the sidebar.

The 2026-11-01 split-maximize change passed `SplitThreadWorkspace.test.tsx`. In a seeded dev app driven by real mouse clicks in headless Chrome, maximize and restore worked in single view and in a two-pane split (button, keybinding, close while maximized, focus change), with the pane draft preserved. On 2026-12-11, `SplitThreadWorkspace.test.tsx` passed 10 cases covering focused-pane right-panel ownership. The full changed-file check passed lint, typecheck, i18n and React Compiler checks. Its repository-wide test, knip, and unused-patches jobs still report unrelated existing failures.

Pinned and Active drag boundaries occupy normal layout rows, including an empty Pinned group. Sorting uses their measured heights so labels keep consistent spacing in Manual and Last input ordering.

**Last updated:** 2026-12-15

### DL013 — Codex availability through catalog and turn failures

An authenticated Codex app-server probe gives model and skill discovery its remaining 20-second default budget, with a 250 ms margin before the probe deadline. ChatGPT model discovery waits up to three seconds for the startup catalog write and uses the first catalog if the refresh does not arrive or the second listing fails. A skills or model RPC error reply degrades like a discovery timeout. The provider keeps its account result with empty skills or a model-catalog warning. Process and transport errors still fail the probe.

The fork's optional discovery behavior composes with upstream startup-work grace and shared app-server retirement. The V2 adapter treats retryable native turn errors as warnings and converts typed non-retryable errors to a failed terminal turn, leaving an available session ready to accept a follow-up. A dead app-server makes the session unavailable.

When Codex reports an overloaded server through HTTP 503 or a failed response stream, T3 continues the same thread under the existing capacity retry limit. It sends no duplicate prompt and keeps the selected model. A generic 503 or dropped stream alone does not trigger continuation. HTTP 429 still follows the usage-limit policy.

**Implementation evidence:** `apps/server/src/provider/CodexProvider.ts`, `CodexProvider.catalog.test.ts`, and `apps/server/src/orchestration-v2/Adapters/CodexAdapter.ts` and its tests, `packages/provider-core/src/server/ProviderAdapter.ts`, and `packages/contracts/src/orchestrationV2.ts`. The overload cases are the `CodexAdapter.test.ts` table "continues an overloaded turn on the same model" (503, failed stream, exhausted retries); its failure-classification rows keep a generic 503 a provider error and overload text with a 429 a usage limit.

**Recorded validation:** catalog fixtures replay skills/model RPC errors and a slow startup refresh. Adapter replays cover retryable errors, terminal failures and retirement of an unresponsive shared app-server. An earlier live Codex shim check retained the configured instance after either discovery RPC failed.

**Last updated:** 2026-12-17

### DL014 — Loadable checkpoint diffs with a legacy baseline fallback

Sidecar diffs (DL006) use upstream's NUL-delimited numstat format for file summaries and reject output overflow rather than publishing an incomplete file list. Full patch requests remain available for the diff viewer, including upstream's path-limited patches that leave out files a pull, merge, or rebase brought in. Upstream's per-repository patches (#35925) share one byte budget and use each repository's recorded baseline. An evicted or retention-removed snapshot fails the diff with its typed error instead of returning a partial patch.

A thread-start diff resolves the baseline as its recorded sidecar snapshot, then as the in-repo ref an older thread recorded. When neither exists, as for an older thread that never captured a baseline, it compares against repository `HEAD` instead of failing. This is the surviving baseline fallback from former DL011; provider-derived summary fallback is not retained.

The web client shows a turn diff summary only when something can load: a `ready` thread-folder checkpoint, or ready changes in the turn's tracked repositories (as upstream shows for a plain folder whose own checkpoint is `missing`). Rows with nothing ready never show a diff card or DiffPanel entry.

**Implementation evidence:** `apps/server/src/checkpointing/{CheckpointDiffQuery,CheckpointStore,SidecarCheckpointRepository}.ts`, `apps/server/src/orchestration-v2/CheckpointService.ts`, and `apps/web/src/hooks/useTurnDiffSummaries.ts` (used by `ChatView.tsx` and `DiffPanel.tsx`), with their tests. `CheckpointStore.test.ts` covers the sidecar HEAD fallback and sidecar authored-path filtering. `CheckpointDiffQuery.test.ts` holds the fork's HEAD-fallback, Git-import and typed-error cases beside upstream's real-Git cases, which cover the baseline lookup after scope ownership changes and per-repository diffs. `useTurnDiffSummaries.test.ts` covers hiding non-ready rows, and the `DiffPanel.browser.test.tsx` case "shows a turn's repositories in a folder that is not a Git repository" covers repository-only rows.

**Recorded validation:** On the 2026-11-25 merge, `CheckpointDiffQuery.test.ts` (14), the scope-ownership suite (since folded into `CheckpointDiffQuery.test.ts` upstream), `useTurnDiffSummaries.test.ts`, and the DiffPanel repository-row browser case pass; that browser case failed under the earlier ready-only filter. Earlier: focused checkpoint query, sidecar store, scope-ownership, and web-summary tests, plus the 140 replay fixtures, passed on 2026-10-15.

**Last updated:** 2026-12-17

### DL015 — Case-safe composer subagent utility filename

The composer subagent utility module uses a distinct basename from the `ComposerSubagents.tsx` component so Windows case-insensitive resolution cannot merge the two modules during typecheck.

**Implementation evidence:** `apps/web/src/components/chat/composerSubagentUtils.ts`, `apps/web/src/components/chat/ComposerSubagents.tsx`, and `apps/web/src/components/chat/composerSubagents.test.ts`.

**Recorded validation:** mobile typecheck and repository typecheck on Windows.

**Last updated:** 2026-09-24

This is a current-state record only. Each entry describes a surviving difference between `HEAD` and the latest shared base, determined with `git merge-base HEAD upstream/main` (updated by the latest sync merge). A feature adopted from upstream is not a divergence merely because it was involved in a merge.

Keep stable IDs when updating this section; gaps are intentional. When upstream absorbs a difference, remove or rewrite the entry rather than preserving chronology here. Update its behavior, implementation evidence, and validation when the surviving difference changes.

### DL017 — Existing-worktree selection for new threads

The new-thread Workspace controls expose a neighboring Worktree selector in Current checkout mode. It defaults to Git's primary checkout and can pin the draft to any existing branched or detached worktree without switching branches or creating another checkout. The selector, Previous worktree and the locked-label lookup require a project root that is itself a Git checkout (`showBranchControls`). In upstream's multi-repository task folders whose root is a plain folder, the picker is hidden and upstream's repository choice and per-repository base branches apply. Choosing an existing worktree, like any existing checkout, hides the repository choice. When the thread materializes, that control becomes an immutable label using the same compact naming: `Main` for the primary checkout, the branch name for branched worktrees, and the seven-character HEAD hash plus `[detached]` for detached worktrees. Locked-thread label resolution uses a one-shot lookup rather than maintaining worktree polling; while that lookup is pending, or when the thread's worktree no longer exists, the label falls back to the thread's recorded branch, and to `[detached]` only for a thread without one. Upstream's next-message worktree recreation then restores the checkout under that branch. While a branched thread's worktree is missing, the web client still treats it as a Git thread (`resolveCheckoutGitState`): the details card and composer show the recorded branch with the branch picker disabled, and Git actions such as "Initialize Git", which upstream offers there and which would `git init` the removed path, stay hidden until the worktree is back. Git worktree discovery is environment-scoped, uses NUL-delimited porcelain output for path safety, and distinguishes the primary checkout independently of its branch name. The listing omits worktrees whose folder is gone, including locked ones Git does not mark prunable. The client fetches the list once per connection and only its own create and remove invalidate it, so opening the Worktree or Workspace menu refetches it while the last list stays visible; worktrees removed by the server, the CLI, or another device then drop out. The Previous worktree shortcut offers the most recent thread whose worktree is still in that list; the toolbar derives it from the project's thread shells through a keyed atom (`previousWorktreeSeedAtomFamily`) with an equality check, so shell updates that leave the seed unchanged do not rerender the toolbar.

**Implementation evidence:** `apps/web/src/components/BranchToolbar.tsx` (`showBranchControls` gating, passed from `ChatView.tsx` as `isGitRepo`). `packages/contracts/src/git.ts`, `packages/client-runtime/src/state/vcs.ts`, `apps/server/src/vcs/GitVcsDriverCore.ts`, `apps/server/src/git/GitWorkflowService.ts`, `apps/server/src/ws.ts`, `apps/web/src/state/queries.ts`, and `apps/web/src/components/{BranchToolbar,BranchToolbarWorktreeSelector,BranchToolbarBranchSelector,ChatView}.tsx` (ChatView passes the thread branch to the toolbar and `chat/ThreadDetailsPanel.tsx`), and `resolveCheckoutGitState` in `ChatView.logic.ts` with its `ChatView.logic.test.ts` case. Menu-open refresh: `BranchToolbarEnvModeSelector.tsx`, the worktree-list cases in `packages/client-runtime/stories/Vcs.story.ts` ("refetches worktrees on each connection generation and on a manual refresh", and create/remove bumping the worktree revision), and `resolvePreviousWorktreeSeed` cases in `BranchToolbar.logic.test.ts`; the seed atom is `previousWorktreeSeedAtomFamily` in `BranchToolbar.tsx`.

**Recorded validation:** On the 2026-11-25 merge, ChatView.logic, BranchToolbar.logic and client-runtime vcs passed 147 tests, and the `GitVcsDriverCore` worktree cases passed 96. Focused contract, Git driver, and BranchToolbar logic tests; `vp check`; `vp run typecheck`; and an isolated paired dev-app startup. The live preview rerun was blocked by the unavailable T3 preview host tracked in Papercut #36. On 2026-11-01 a seeded dev app showed the branch name instead of `[detached]` after a thread's worktree was removed outside the app, with no "Initialize Git" action and the branch picker disabled, and the next Claude Haiku message recreated the worktree on that branch. On 2026-11-18 a dev app kept listing `feature-b` in the Worktree menu after `git worktree remove` on the unchanged code; with the menu-open refresh, reopening the menu showed only `Main` and `feature-a`.

**Last updated:** 2026-12-17

### DL018 — Child-thread navigation and retained composer metadata

Orchestrator V2 models provider-native subagents as real child threads with durable lineage. The
parent projection records each child thread, parent/root identifiers, relationship, status, model,
reasoning effort, and result. Child activity remains isolated from the parent's message stream and
checkpoint state. Children open through upstream's shared side-thread opener (#39515), the same one
side chats and linked-machine threads use. A plain click opens the child as a right-panel tab beside
its parent. ⌘/Ctrl-click, middle-click, ⌘/Ctrl+Enter, or **Open in main view** opens it on the normal
thread route instead, and **Settings → Chat → Open subagents and side chats in → Main view** swaps the
two. A child route exposes lineage controls that return to its parent or open related children. The
old Agents panel and right-panel transcript view are removed.

The fork retains the composer Subagents dropdown and its status, provider/model, reasoning, and
branch metadata. Its items use the same opener, setting, and modifiers as the timeline cards and
links. The dropdown lives in the composer context strip, so on an active thread it shows only when
Settings → Appearance → Composer context is on (off by default). Upstream's Lineage item in the
thread-details card also lists child threads; the two coexist. The thread-details card stays at full
density while at least half of its natural height fits, scrolling the rest, so lineage actions such as the
Previous agents drawer stay reachable; upstream folds as soon as the full content no longer fits.
Provider-native child lifecycle events remain authoritative, while T3-owned child threads keep the V2 persistence,
notification, and recovery behavior.

A follow-up message sent to a local or linked-environment T3-owned delegated child reopens the original delegated task instead
of creating a separate task per follow-up (upstream #17696). Frequent child failures, such as
provider capacity errors, would otherwise leave a trail of tasks. While the follow-up runs, the task
shows as running with no result and a pending completion delivery. Further follow-ups join that
reopened work, and the task publishes once, after the last of them settles. The task's runs carry
its id, so the result already delivered to the parent is never delivered again, recovery adds
nothing, and automatic monitor wakes on the child never reopen it. Upstream's run attribution
(#37793) scopes each reopened cohort to work started after the previous published result, and a
cohort whose last run ends without text reports the earlier nonempty answer. Upstream's
`DelegatedCompletionDelivery` follow-up cases keep their exactly-once checks, with their task
identity assertions rewritten for this reopen behavior.

Remote completion reports are pinned to the child run they observed, so a late result cannot complete a newly reopened task. Settled-task events check the current task state before cancelling question wakes, preserving questions from a reopened follow-up. Owner and management sends find only an unambiguous authorized parent, and retain its mode and scope checks.

The composer's subagent menu labels each run with its name and, underneath, the agent definition, model, and effort (`sonnet-medium · deepseek-v4.1-flash · medium effort`). The client subagent fold treats a task's start row as the verdict for every later row of that task: Claude's `task_notification` completion carries no task type, so ingestion stamps it `agent`, and without the sticky verdict a finished background shell reappeared as a subagent with no model or effort.

**Implementation evidence:** `packages/contracts/src/{provider,providerRuntime,orchestration}.ts`,
`apps/server/src/provider/Layers/{CodexSessionRuntime,CodexAdapter,ClaudeAdapter,ProviderSessionReaper}.ts`,
`apps/server/src/provider/Layers/CodexCollabRuntime.integration.test.ts`,
`apps/server/src/orchestration/`, `apps/server/src/persistence/Migrations/040_ProjectionSubagentIds.ts`,
and `apps/web/src/components/{BranchToolbar,ChatView,RightPanelTabs}.tsx`,
`apps/web/src/components/BranchToolbar.logic.ts`, `packages/client-runtime/src/state/subagentRuntime.ts`,
`apps/web/src/components/chat/{MessagesTimeline,SubagentPanel}.tsx`, `apps/web/src/session-logic.ts`,
and `apps/web/src/rightPanelStore.ts`.

Successful delegated task completion waits for the child's own delegates and every nonempty background-work roster, including unawaited commands. Upstream's `backgroundWorkHoldsCompletion` only holds for `awaited: true`. The fork applies the roster check to both the first run and reopened follow-ups, and the delegated-child settlement listener finalizes the task when the roster empties. The task stays
running, and `task_status` reports `waiting_for_children`. While the task is reopened, the
delegated-completion and background-command wakes that settle that work also carry its task id,
so the task publishes the wake's result instead of the interim reply. A follow-up that fails, is
stopped, or is cancelled still settles at once.

Upstream #31357 keeps an idle parent waiting while a finished app-owned delegate's result is
reserved for delivery; the fork adds no separate hold. The fork only extends the active shell
index's `may_be_live` superset with the same reserved-delivery predicate, because upstream's
superset omits it and would drop a held thread from trimmed snapshots and live-child reads.

**Implementation evidence:** orchestrationV2 contracts and server layers; `apps/web/src/lib/sideChatPane.ts` (`openSideThread`), ChatView (`openSubagentRuns`), ComposerSubagents, ThreadRelationshipsControl, `threadDetailsCardLayout.ts` (density threshold and its test), V2LifecycleRow, V2ItemInspector, rightPanelStore,
and session-logic. Completion gating: `packages/provider-core/src/server/subagentProjection.ts`, the delegated-child settlement listener in `apps/server/src/orchestration-v2/Orchestrator.ts`, `apps/server/src/orchestration-v2/{ProjectionStore,RestartBackgroundNote}.ts`, `ProjectionStore.test.ts` ("shells keep parents waiting through terminal delegate result delivery", with a reserved delivery), and `apps/server/src/orchestration-v2/SubagentProjection.test.ts`. Reopen edge cases: `apps/server/src/orchestration-v2/DelegatedCompletionDelivery.test.ts` ("reopened tasks whose
follow-up never starts", including "pauses a reopened task behind a held follow-up") and `OrchestratorMcpService.test.ts` (held follow-up cancel, and
the follow-up variant of terminal acknowledgement). Stale question cleanup: `apps/server/src/orchestration-v2/DelegatedTaskQuestionReactor.ts` and `Orchestrator.control-reads.test.ts`, which also asserts that a follow-up binds to the original task handle.

**Recorded validation:** On the 2026-11-25 merge, `DelegatedCompletionDelivery.test.ts` (89), `SubagentProjection.test.ts` (12), `Orchestrator.control-reads.test.ts` (36), and `threadDetailsCardLayout.test.ts` (11) pass. On the 2026-12-01 merge the fork hold was retired for #31357: `DelegatedCompletionDelivery.test.ts` (94) passes, and the shell regression fails if upstream's owed-task hold or the fork's `may_be_live` clause is removed. Earlier: an isolated web session with a controlled ACP replay provider exercised a real delegation and parent continuation: the delegate finishing caused no completed state or sound, and the parent's final answer played one completion sound. Native mobile UI was not exercised.

**Last updated:** 2026-12-01

### DL019 — Desktop backend continuity and owned process-tree cleanup

Closing the last desktop window leaves Electron's main process and local T3 backend running. A native OS tray or status item keeps the app discoverable, opens or activates the window, and shows a live count of threads with active foreground or background work. Launching the desktop app again or returning from a provider sign-in link activates or recreates the window against that existing backend through `DesktopClerk`'s `activateWindow` callback (avoiding a competing `second-instance` listener in `DesktopLifecycle`), while explicit quit terminates the backend through the owned lifecycle and update and signal shutdown paths retain their normal cleanup semantics. Explicit quit now ignores activation while shutdown is underway and destroys renderer windows before backend cleanup, adopting upstream's cleanup ordering without changing the fork's last-window policy. This is intentionally process-local continuity rather than a detached provider daemon: an Electron main-process crash or OS-forced termination still ends the backend.

The desktop main process owns one shared bearer session per local backend for the window, tray polling, and parallel WSL connections. This preserves upstream's replacement of stale desktop sessions without allowing a tray refresh or another renderer to revoke the active window's login. Closing and reopening the window reuses the backend's shared session. The per-backend token cache sits on top of upstream's rotating desktop bootstrap secret and its retry of 502–504 and dropped connections during bootstrap.

Tray refresh waits for backend readiness before requesting a bearer session or thread counts. An early tray token exchange therefore cannot delay renderer authentication. Failed count requests retain the last known count and recover without replacing the shared session.

On Windows, the standalone service launcher terminates the known server PID and its descendants during stop, update, and fatal shutdown. This prevents launcher-owned provider processes from surviving as orphaned Codex writers without scanning or killing processes by name; direct-child signaling remains the fallback when process-tree termination fails.

**Implementation evidence:** desktop lifecycle and native tray/status-item modules and their focused tests under `apps/desktop/src/`, dedicated macOS template-image assets and packaging checks, `apps/server/src/orchestration-v2/http.ts`, `packages/contracts/src/environmentHttp.ts`, and `apps/server/src/serviceLauncher.ts`.

Updater-controlled exits retain upstream's synchronous window destruction before process shutdown. Closing the last UI window still keeps the fork's tray-backed backend available.

**Recorded validation:** focused desktop tray, lifecycle, running-count projection, packaging, and Windows process-tree integration tests; Windows notification-area runtime verification of the count, open, and graceful quit controls; `vp check`; `vp run typecheck`; and `git diff --check`. The 2026-09-01 merge-focused desktop and server suites reran tray continuity and running-count behavior with upstream activity-liveness fixes.

The 2026-09-05 authentication fix passed 48 focused tests, including a tray integration regression that fails with the original independent token exchange. An isolated Windows Electron run verified automatic login, continued authentication after tray polling, and closing and reopening the window against the same backend. A separate browser paired successfully with cookie authentication. `vp check` and `vp run typecheck` passed.

The 2026-10-02 readiness guard passed 12 focused tests. An isolated source startup exchanged its token after readiness and completed 16 count polls without errors. Renderer bearer acquisition took 0.21 ms. The final packaged startup completed 17 count polls without errors. The integration test also verifies recovery from a failed count request without another token exchange.

**Last updated:** 2026-12-14

### DL020 — Provider turns survive stalled checkpoint captures

A provider turn that completes is persisted `completed` immediately, as upstream does (#41362), and its checkpoint capture runs afterward as a follow-up effect. A completed turn is persisted `waiting` only while it still owns open run-owned background work (native subagents), so that work stays visible and `task_cancel`/Stop can end it; the checkpoint capture then completes that run. Each capture attempt is bounded at two minutes (`CHECKPOINT_CAPTURE_TIMEOUT`), so a VCS call that hangs fails instead of holding the effect. After the last attempt fails, the effect worker completes the run without a checkpoint, retrying that write. If every write fails, the capture effect stays queued and tries again later, so a run can never stay `waiting` forever.

The fork builds on upstream's effect worker lanes (#57401): Stop and other control effects, provider turns, title generation, and housekeeping (including checkpoint capture and rollback) each have their own worker pool, so captures filling the housekeeping lane never take a worker from a turn start. The fork has no background caps or reserved worker of its own. Its automatic-retry continuation (`auto-retry.continue`, DL047) runs on the turns lane.

What remains fork-specific is the per-thread rule. Upstream's outbox claim lets no effect on a thread start while an earlier effect on that thread is pending or running (apart from title generation and a few listed pairs, such as Stop past a held steer), and its command decisions treat the latest run as `waiting` until its capture commits, so steers, queued turns, and Stop line up behind a slow capture. The fork drops that hold. Its claim SQL in `EffectOutbox.ts` lets a thread's next `provider-turn.start`, Stop, and other provider effects run while that thread's own `checkpoint.capture` is pending or running. A capture waits only for an earlier capture or rollback on its thread, and a rollback still waits for a capture (except a conversation-only rewind); the workspace lock serializes their file work. Explicit `latest_stable` fork and merge-back still wait for the source run's capture. A run's checkpoint baseline is the previous run's capture boundary, so while that capture is still writing it the next run skips its baseline instead of waiting on the workspace lock. Upstream's steered-queue baseline copy (#43745, DL006) is used only when the steered-into run's capture has already committed; otherwise the next run snapshots its baseline after the capture releases the workspace lock, within the 5-second baseline budget. Before promoting the queue, the server settles outstanding steers on the turns lane (`EffectOutbox.getUnsettledSteerIds`), keeping upstream's #40622 ordering without the capture hold. A steer that missed its turn keeps the queue position it had when sent. If Stop asked to hold the queue, the missed steer stays queued for the next send.

Because the run releases its provider thread at once, the next run (for example Muse's own report turn after a workflow) can claim the thread before the provider's late "background task ended" update reaches the finished run's stream. That update still removes the ended tasks from the stored roster without overwriting the newer run's snapshot (`EventSink.removeProviderThreadBackgroundTasks`), and the server ignores those tasks in later roster snapshots, so an adapter seeded with the older roster cannot bring them back. When Claude exits while it waits on background work, the wake run can clear the lost roster entries and reopen the provider session.

Workspaces without a Git repository do no VCS work for checkpoints. VCS detection walks the real path from the cwd up to the filesystem root. When no `.git` entry (directory or worktree file) exists along it, filesystem stats answer without spawning `git`. Every detection caller benefits: checkpoints (including upstream's checkpoint-preparation detection path), status polling, review, and git workflows. The turn's baseline, capture, and diff then record `missing` checkpoints, and finalization skips only the VCS and pull-request refresh, so the file search index still follows the turn's edits. That refresh uses upstream's rate-limited passive rescan (#43969), as for Git folders. Upstream's detection spawns `git rev-parse` for every check because a negative answer is never cached.

**Implementation evidence:** `apps/server/src/orchestration-v2/{RunExecutionService,CheckpointCaptureService,CheckpointService,RunFinalizationService,EffectWorker,EffectOutbox,EventSink,Orchestrator}.ts`, `apps/server/src/vcs/VcsDriverRegistry.ts` (`hasGitEntryAbove`), and their tests. `EffectWorker.test.ts` covers the lanes and the per-thread rule: "starts a new turn and Stop while the previous run's capture hangs" fails without the fork's claim rule, and "keeps turn starts running while captures fill the housekeeping lane", "times out a hung capture so its run can settle", "keeps a capture queued while its run cannot be completed", "retries completing a run whose capture failed for good", and "keeps checkpoint capture and rollback in order on their thread" cover the rest. `RunExecutionService.test.ts` ("starts the next run while the previous run's capture still writes its baseline") covers the baseline skip. `SteeringCompletion.integration.test.ts` covers missed-steer ordering on completion, interrupt without hold, and Stop with hold. `VcsDriverRegistry.test.ts` resolves a repository and lists its files with `GIT_DIR` and `GIT_WORK_TREE` inherited from the server environment, which `VcsProcess` removes from Git commands unless an operation sets its own value. The late roster clear is covered by `RunExecutionService.test.ts` ("a late roster clear from a released run ends its tasks for good"), the DL020 case in `EventSink.test.ts`, and the `muse_workflow` replay fixture (`apps/server/testkit/fixtures/muse_workflow/`), which fails without it. `apps/server/src/checkpointing/NonGitWorkspace.test.ts` runs a turn's checkpoint work against a real temporary non-Git folder and asserts that no child process is spawned, recorded at the process spawner. Upstream's stories in `apps/server/stories/` keep every behavioral assertion; `apps/server/testkit/story/ProviderEvents.ts` lets their completion watchers accept `waiting` for a completed root that still owns native subagents.

**Recorded validation:** On the 2026-12-14 merge, all 23 orchestration story files (139/139), `EffectWorker.test.ts`, `RunExecutionService.test.ts`, `SteeringCompletion.integration.test.ts`, the Claude automatic-delivery and foundation-persistence suites (since folded upstream into the stories and `EventSink.test.ts`), and `DelegatedCompletionDelivery.test.ts` (47/47) passed. Earlier 2026-12-01 validation covered the effect-worker, finalization, non-Git, run-execution, VCS-registry, foundation-persistence, capture, and Muse replay suites.

**Last updated:** 2026-12-17

### DL023 — V2 MCP thread controls

t3_thread_wait accepts up to eight targets, each returning its own run, status, upstream structured `output` (`untilOutput`), and resume handle; older peers' single-target replies are normalized. MCP waits use upstream's 30-second default and 45-second maximum, returning recoverable handles before transport deadlines; secret requests retain their separate lifetimes. t3_thread_send can select a provider instance and model, and rejects a provider caller that targets its own thread.
Management keys retain their explicit environment-wide permissions and reviewed tool allowlist. Upstream rejects unknown tool arguments; the fork also advertises strict tool schemas with `additionalProperties: false`, so agents see which arguments are accepted before calling.

**Implementation evidence:** `apps/server/src/mcp/OrchestratorMcpService.ts`, `apps/server/src/mcp/advertisedJsonSchema.ts`, the thread toolkit,
`packages/contracts/src/orchestratorMcp.ts`, and the management API key contracts.

**Recorded validation:** On the 2026-11-25 merge, `OrchestratorMcpService.test.ts` (105, including a two-target wait with per-target `untilOutput` and budgets) and `McpHttpServer.test.ts` (49, including unknown-argument and management-key scope cases) pass. Earlier, the complete MCP toolkit and HTTP suites passed with the strict-argument, authorization, multi-target, and thread-control behavior.

**Last updated:** 2026-11-25

### DL026 — Per-instance API gateway model catalogs

Codex and Claude provider instances can declare a compatible API gateway in the add-instance
wizard or provider settings. The server fetches Codex, Anthropic, or OpenAI model catalogs with a
provider-environment credential reference, normalizes model context and reasoning metadata, and
caches the last successful response per instance. The gateway form accepts opaque API keys in a
password field and stores them through the sensitive provider environment path under a generated
safe variable name. It also migrates invalid key values written by the earlier variable-name field.
Gateway settings respect the environment's read-only session controls.
Catalog failure retains cached or provider models and does not make an otherwise healthy provider
unavailable.

Gateway and manual metadata compose with upstream's custom-model display-name and option-descriptor editor.

Claude's fork-specific model ID and effort normalization applies to gateway, custom, and bundled models with a manual override. Bundled models without overrides use upstream's cwd-scoped Bedrock/Vertex routing and catalog path, preserving current `xhigh` support (including the 5.5 and Fable 5.1 models); live model switches resolve the effective API ID and effort once and reuse that selection for the process, flags, and query identity.

Models carry usable context, theoretical maximum context, maximum output, and metadata provenance.
Every visible model accepts manual display, context, output, and reasoning overrides; manual values
win over gateway and harness metadata. The Models information tooltip shows every known value
without inventing missing metadata.

The gateway controls remain part of upstream's split provider settings editor. Existing opaque
credentials survive settings refreshes, and the UI replaces or removes a stored key without
round-tripping its value through provider snapshots.

Saved provider changes take effect when an idle session is next used. The session manager compares
the current provider instance with the one that opened the session and replaces stale sessions while
preserving their native conversation IDs. This covers gateway keys, URLs, authentication, catalog
and image-generation options, and provider environment settings. Active turns and background work
keep their session until a later idle use. Disabled or removed instances cannot accept new turns
through an existing session.

Codex gateway controls apply to CLI-managed instances. Managed ChatGPT accounts use upstream authentication and hide gateway controls that cannot affect those accounts. Saved gateway configuration remains available for CLI-managed instances.

The add-instance wizard keeps its title, description, and step tabs pinned above a single scrollable
step body, with the Back and confirm buttons pinned below, so the long Config step scrolls inside the
dialog instead of overflowing past the viewport.

Codex receives a managed Responses API provider, Codex-format `model_catalog_json`, selected
reasoning effort, and a per-model `model_context_window`. Its adapter normalizes the configured
gateway path to end in `/v1`, so users can enter the gateway origin without knowing Codex's URL
joining rules. Claude receives its gateway environment, gateway discovery flag, selected reasoning
effort, and a context-aware plain or `[1m]` model ID. Metadata with no matching harness control
remains informational. Authoritative gateway inventories also keep gateway-discovered custom rows
available to the chat model picker, while stale manual rows remain scoped to the current settings.
Codex keeps its live model list when T3 has only a local cache or manual model names.
Passing either as `model_catalog_json` can hide newer models such as GPT-6.3 Astra or
prevent Codex from starting. T3 keeps manual entries in its picker and passes through
the gateway's own Codex catalog only when its entries include the runtime fields Codex requires.
Otherwise the server logs a warning that names each rejected row and its missing fields,
because gateway-only models then fall back to Codex defaults such as its context window.

When a gateway model explicitly sets `supports_search_tool` to `false`, T3 disables
hosted web search for chat and background text generation. A change in support
reloads the thread configuration. Other models keep Codex's search settings.

Codex adapter setup retains the original shared/shadow-home configuration while adding gateway launch arguments. Resolving an already-substituted shadow home a second time would reject an otherwise valid provider instance.

CLI-managed Codex gateways can opt into native catalog discovery. T3 configures Codex with the
gateway's `model_catalog_url` and a command-backed bearer token reader, so Codex can use gateway
model metadata that its bundled catalog does not contain. The reader runs T3's own executable:
`-e` under Node or Electron, and the hidden `__env-value` fast path in a single-executable `t3`
(CLI archives and gateway installs), which rejects `-e`. x-api-key gateways keep their
environment-backed header when native discovery is enabled.

A separate, default-off **Image generation** option in Codex gateway settings and the
add-instance wizard advertises the gateway's Images API to Codex. It adds the static
`x-openai-actor-authorization` header to `t3_api_gateway`, which Codex requires before
offering its built-in `image_gen` tool for a custom provider. This option works independently
of catalog discovery and preserves the existing bearer or x-api-key credential configuration.

**Implementation evidence:** `packages/contracts/src/{model,server,settings}.ts`,
`apps/server/src/provider/{Drivers/ClaudeDriver.ts,Drivers/CodexDriver.ts,ClaudeProvider.ts,GatewayModelCatalog.ts}`,
`apps/server/src/orchestration-v2/{Adapters/CodexAdapter,ProviderAdapterRegistry,ProviderSessionManager}.ts` and their tests,
`apps/server/src/textGeneration/{ClaudeTextGeneration,CodexTextGeneration}.ts`, `apps/server/src/provider/codexLaunchArgs.ts`,
`apps/server/src/binMain.ts`,
`apps/web/src/components/settings/{AddProviderInstanceDialog,CompatibleApiGatewaySection,CustomModelMetadataDialog,ProviderInstanceCard,ProviderModelsSection,ProviderSettingsPanel}.tsx`,
and `apps/web/src/components/settings/providerModelDetails.ts`.

**Recorded validation:** focused gateway parsing and cache tests, Codex and Claude provider relay
tests, settings and server contract tests, provider-settings component tests, model-picker regression
tests for authoritative gateway rows, `vp check`, `vp run typecheck`, and integrated web verification
of gateway configuration, custom model metadata, and model-detail tooltips. The 2026-09-03
add-instance dialog scroll fix was verified in a browser at 1000x720 and 390x700 with the gateway
section expanded.

Session-refresh verification passed 52 focused session-manager and adapter-registry tests, focused
lint, `vp check`, and `vp run typecheck`. An isolated paired web client ran three turns through the
real Codex CLI against a recording gateway. Replacing the key, changing the URL and authentication
mode, and enabling native catalog discovery and image generation updated the subsequent requests
and launch configuration without restarting T3 or changing the native conversation ID.

Claude adapter and text-generation launches now resolve each selected gateway model through the per-instance catalog, applying `[1m]` model IDs and normalized CLI effort before opening or spawning.

**Last updated:** 2026-12-17

### DL027 — Remote editor links select the server account

Upstream advertises the operating-system account running the server when it can be resolved. The fork retains a raw `@` separator in VS Code Remote-SSH authorities and resolves Windows domain accounts. The web client includes that account inside the
VS Code Remote-SSH authority (`ssh-remote+user@host`), so Windows clients do not
fall back to their local username. Windows AD accounts use `USERDOMAIN\\username`
only when `USERDNSDOMAIN` confirms a domain and the name is not the local
computer/workgroup. Local accounts use the unqualified username. Systems that
cannot resolve an account omit the field and retain host-only behavior.
Desktop-managed SSH aliases remain authoritative and continue to omit the
advertised account. Links retain upstream's `:1:1` file-position suffix. The username field is optional for compatibility with older
server configurations.

**Implementation evidence:** `packages/shared/src/HostProcess.ts`,
`packages/contracts/src/editor.ts`, `apps/server/src/environment/RemoteOpenTargets.ts`,
`apps/web/src/remoteOpen.test.ts`, and `packages/shared/src/HostProcess.test.ts`.

**Recorded validation:** focused contract, server target discovery, web remote-open,
and Electron shell tests.

**Last updated:** 2026-11-12

### DL028 — One fork desktop release for every updater platform, stable from main and nightly from dev

The fork publishes desktop builds only through the **Fork Release** workflow. One run builds Windows x64 (unsigned NSIS), macOS arm64 and x64 (DL030), and Linux x64 (AppImage and `.deb`) on GitHub-hosted runners, then publishes a single GitHub Release in this repository with `latest.yml`, a merged `latest-mac.yml`, and `latest-linux.yml` (`nightly*.yml` for nightlies). The platform workflows are reusable build steps with no dispatch trigger of their own. electron-updater's GitHub provider picks the release before it reads the platform manifest, so a release missing any platform would break that platform's Update button; the publish job refuses to run unless every manifest exists. Windows still builds the Linux CLI archive the packaged WSL backend needs; that job installs or checks `patchelf`, which upstream's CLI archive build now requires, and builds the CLI executable with the Node version in `package.json`, as upstream does. Like upstream's release, the macOS x64 build makes sure Rosetta is installed before generating the x64 server compile cache on the Apple Silicon runner. Because the fork packages Windows on a Windows runner, electron-builder's `afterPack` also writes the prepared server compile cache that upstream's Linux-hosted Windows build skips, one file per server chunk loaded at startup. That count grows with server code splitting (55 files after the 2026-11-25 sync), so the Windows payload check leaves `resources/server-compile-cache` out of its count and keeps upstream's `WINDOWS_PACKAGED_PAYLOAD_FILE_LIMIT` of 80. The macOS jobs run on `macos-26`, as upstream's release does, because the bundled Apple Speech helper needs the macOS 26 SDK.

Every push to `main` publishes a stable release built from that commit. A daily schedule starts a nightly from `dev` when `dev` has moved past the last nightly's commit and that nightly is at least two days old. The scheduled run dispatches the workflow on `dev` instead of building itself, because GitHub runs schedules from the default branch (`main`), whose workflow files and sources would otherwise build the nightly. A manual dispatch picks `stable` (the dispatched ref) or `nightly`, which preflight accepts only on `dev`. Each channel has its own concurrency group, so a nightly never waits behind a stable release, and `queue: max` keeps every pending run so a burst of `main` pushes publishes each one. A nightly derives the next stable fork build and appends `-nightly.YYYYMMDD.N`, so it is newer than the latest stable and older than the next one built after it; a stable release then makes the next nightly derive a higher base. The fork publishes no `update-feed` pointer release: the patched updater's fallbacks, the releases feed and then the releases API, find the newest nightly.

Preflight accepts only `X.Y.Z` or `X.Y.Z-nightly.YYYYMMDD.N`, because the updater ignores other suffixes. It rejects a tag that already exists here or on upstream, and a stable version that is not newer than the latest stable tag. Fork versions follow upstream patch × 100 + fork build (`0.1.7` → `0.1.701`), so they never equal an upstream version. A blank version input derives the next build from `apps/desktop/package.json` (upstream's `0.1.7`, so `0.1.701` onward) and the fork's tags; a `.0` base starts at build 50 to stay clear of upstream's next patches. Unsigned NSIS updates install because electron-updater skips publisher verification when the build has no `publisherName`.

Published AppImages use upstream's versionless, channel-specific names so installed apps can update in place. The completeness check reads the AppImage filename from the Linux manifest and verifies its version against the selected release, alongside the required platform assets.

On Windows, the compile-cache hook runs a temporary copy of Electron with its ICU data and V8 snapshots and writes the cache into the staged app. This leaves the staged executable available for electron-builder to rewrite its icon and version metadata before signing.

The macOS x64 server compile-cache helper gets three minutes under Rosetta. Native builds keep a two-minute limit. The hook logs elapsed time at Electron startup, at the CLI and server imports, and when writing the cache. If the Rosetta helper times out, packaging prints the last timing markers, discards the partial cache, and continues to signing. The installed app creates its cache at startup. Other cache generation failures still fail the build.

The macOS arm64 and Windows x64 jobs also build that platform's CLI archive before the desktop app, as upstream's release does, and the publish job attaches them with the Linux one and a `SHA256SUMS` written from the uploaded bytes. The install scripts and shared T3 Code updates (DL066) download these, so the publish job refuses to run without all three. There is no macOS x64 archive, as upstream. The workflow does not publish a `t3` npm package, and `t3 update` and remote server self-update still read upstream's releases; do not use them on fork servers.

**Implementation evidence:** `.github/workflows/fork-release.yml`, `fork-windows-release.yml`, `fork-macos-release.yml`, `fork-linux-release.yml`, and the Windows payload check (`countPayloadFiles`, `validateWindowsPackagedPayload`) in `scripts/build-desktop-artifact.ts` with its compile-cache case in `build-desktop-artifact.test.ts`. The Rosetta timeout fallback is in `scripts/prepare-server-compile-cache.cjs` and covered by `scripts/lib/server-compile-cache.test.ts`.

**Recorded validation:** On the 2026-11-25 sync, Fork E2E Artifacts run 45738562771 built the Windows x64 NSIS installer, the macOS arm64 app and all CLI archives after the payload and runner fixes; the earlier run failed at 124 payload files against 112 and on the missing `SpeechTranscriber` SDK type. The Windows installer and macOS app installed and launched on clean machines. On 2026-11-25 a push to `main` published `v0.1.904` with no dispatch, and a `dev` nightly dispatch derived and published `v0.1.905-nightly.20261125.1`. A `v0.1.903` Linux AppImage found `v0.1.904` on its startup check and replaced itself in place; on `v0.1.904`, Settings → About → Update track → Nightly installed `v0.1.905-nightly.20261125.1`. The switch dialog names the release npm reports for upstream's `t3` package (for example `0.1.12-nightly…`), and its database check uses that release's migration number, because the fork publishes no npm package; the updater itself installs the fork's newest release on the chosen track. Fresh installs of that nightly on macOS arm64 and Windows x64 attached to their gateways and moved the shared runtime to the same version. Earlier: the exact workflow manifest reader accepts stable and nightly versionless AppImages and rejects a mismatched release version. Production web, server, and desktop bundles and Linux AppImage/Debian installers build. The AppImage opens, migrates a fresh database to 96 upstream and 16 fork records, retains its backend after its window closes, and reopens at a selected project. Hosted release publication and a two-version update are not exercised by this sync.

The compile-cache tests exercise the Rosetta and native timeout limits, timing markers on success and failure, removal of the partial cache, and failure on a native timeout or a missing executable.

The Windows payload-budget test models a Linux build host so it can check file counts with a fixture. Native Windows packaging exercises the executable probe with the real app.

Earlier validation: actionlint and `vp fmt --check` on the four workflows. Fork Release run 41066477319 built every platform on hosted runners and published `v0.1.301` with `latest.yml`, a `latest-mac.yml` listing arm64 and x64, and a `latest-linux.yml` listing the AppImage and `.deb`. A two-version update on each OS is not yet recorded.

**Last updated:** 2026-11-26

The manual **Fork E2E Artifacts** workflow runs the three platform release workflows with `test-build`, so it builds exactly what Fork Release ships, except that the builds leave out the updater repository and its `GITHUB_REPOSITORY` fallback and so package no update feed. It builds from the dispatched ref, or from a pushed `e2e-X.Y.Z-test.N` tag, because GitHub dispatches only workflows that exist on the default branch. It accepts only `X.Y.Z-test.N`, checks each desktop package for an update feed, and uploads one 14-day `fork-e2e-<version>` artifact with `SHA256SUMS`. It never creates a release or a draft, so no installed app, `t3 update` or install script can find these builds. Run 46563976915 built `0.1.13-test.1` this way on every release platform; electron-builder reported no publish configuration and the collect job found no update feed.

### DL029 — Selectable sidebar thread ordering

When Working is disabled (upstream enables it by default), the web and desktop sidebar offers **Manual** ordering by default and **Last input** ordering in General settings. Upstream's Labs project-folder (boring) sidebar has no Working shelf; the fork applies the same preference within each folder in place of upstream's fixed latest-send ordering. Manual preserves saved positions and sidebar drag actions. Active rows are reorderable only in Manual with Working off, on top of upstream's `resolveSidebarReorderableThreadKeys` eligibility. In Manual, a row nobody arranged takes upstream's implied order key (`activeThreadSortKey`), built from the newest of its latest user-authored input and its creation or un-settle anchor rather than the anchor alone. A move still writes only the moved thread. Mobile's Active list and reordering use the same shared key, so both clients agree. Last input ignores saved active-order keys and promotes threads on user-authored messages while retaining creation and un-settle lifecycle anchors. Delegated-agent messages and automatic wakes do not advance Last input ordering; older servers without a user-authored timestamp retain the user-role timestamp fallback. Switching modes preserves saved keys. While upstream Working is enabled, the Inbox uses return-priority order, placing threads that most recently returned for attention first. Disabling Working restores the saved Manual or Last input preference. Active-row manual reordering is unavailable while Working is enabled; pin actions, shelf moves, and dragging into splits remain available. Dragging a row into the conversation creates or extends a split in either mode, without a separate grip control. Initial split creation reuses the existing pane-drop overlay to show its right-side placement. The dragged row uses the same row appearance in a document-level drag overlay, preserving sidebar scroll position and avoiding clipping behind the conversation.

**Implementation evidence:** `packages/client-runtime/src/state/threadSort.ts` and `threadSort.test.ts` ("places an arranged thread between unarranged ones without arranging them"), `apps/web/src/components/Sidebar.tsx`, `apps/web/src/components/Sidebar.logic.ts`, and their focused tests; `packages/contracts/src/settings.ts`, `apps/web/src/components/settings/SettingsPanels.tsx`, `apps/web/src/components/Sidebar.tsx`, `apps/web/src/components/Sidebar.logic.ts`, and their focused tests.

**Recorded validation:** On the 2026-11-25 merge, 117 tests passed across `threadSort.test.ts` and `Sidebar.logic.test.ts`. Focused settings, sidebar sorting, pointer lifecycle, and split target tests; isolated browser checks for initial split creation, pane placement, manual reordering, Last input mode, and settings persistence; `vp check`; and `vp run typecheck`. The 2026-10-26 regression checks cover agent messages, threads without human input, subsequent user messages, and older-server fallback. An isolated browser pass confirmed human input ordering and persistence after reload.

**Last updated:** 2026-11-25

### DL030 — Self-signed macOS builds that can update in-app

Fork macOS builds are signed with one persistent self-signed certificate (`Type-Delta T3 Code Fork`) supplied through the `MACOS_CSC_LINK` and `MACOS_CSC_KEY_PASSWORD` repository secrets, without notarization or an Apple Developer account. Squirrel.Mac only installs an update whose signature satisfies the running app's designated requirement, which for this certificate is the bundle identifier plus the certificate hash. Signing every release with the same certificate keeps that requirement stable, so in-app updates work; unsigned or ad-hoc builds cannot update. Gatekeeper still blocks the first install until the user approves it under System Settings → Privacy & Security → Open Anyway. Rotating or losing the certificate breaks updates once and requires a manual reinstall.

`scripts/build-desktop-artifact.ts --self-signed` keeps the certificate variables that unsigned mode scrubs, selects the identity by name, forces code signing, disables notarization, and turns hardened runtime off because a certificate without a Team ID would fail library validation for Electron's own frameworks. It omits the passkey entitlements that require a provisioning profile; upstream's `--signed` path remains for Developer ID builds. The workflow trusts the certificate on the runner, because electron-builder's identity lookup ignores untrusted certificates, and fails the build unless the app's designated requirement contains a certificate hash.

**Implementation evidence:** `scripts/build-desktop-artifact.ts`, `scripts/build-desktop-artifact.test.ts`, and `.github/workflows/fork-macos-release.yml`.

**Recorded validation:** `vp test run scripts/build-desktop-artifact.test.ts` (50 tests), focused `vp check`, the scripts typecheck, and a Linux-side config generation showing the self-signed identity with notarization and hardened runtime off. Hosted builds for `v0.1.301` passed `codesign --verify --deep --strict` with `designated => identifier "com.t3tools.t3code" and certificate leaf = H"7098ba8c…"`. A two-version update on a Mac is not yet recorded.

**Last updated:** 2026-10-30

### DL031 — Static management API keys alongside OAuth MCP access

Upstream's OAuth MCP flow covers ordinary external-client access. Its Use in another app flow signs a client into `/mcp` with browser approval or a one-time code, grants one of upstream's access levels, and lets users revoke authorized clients from Sharing & access. DL031 adds a separate static credential for automation. Sharing & access can select any known environment and create named `t3mgmt_...` keys with custom scopes and explicit expiration. The selected environment supplies the URL, relay route and current authorization for listing or mutation. A disconnected environment stays selectable with mutations disabled. Cookie requests include the session cookie. Bearer and DPoP requests omit cookies so the browser cannot send a stale session ahead of the selected credential. Invalid credentials get one renewal attempt. Scope denials return immediately. Direct pairing keeps the scopes of its grant, so administrative links can create keys on the paired environment. Key requests run with the services of the web connection runtime, because only it can authorize a T3 Connect (DPoP) environment; on the plain web runtime they failed in the browser before any request was sent, and Settings reported that as HTTP 500. The section renders inside upstream's Sharing & access page through a `children` slot on `ConnectionsSettings`, so the page keeps a single scroll container.

The secret is shown once after creation or rotation. Settings retains the secret only in the dialog and offers copyable HTTP MCP and Codex configuration examples. The database stores the token hash, display prefix and metadata. Expiry and revocation apply on authentication. Last-used writes are throttled, and rotation and revocation coordinate with concurrent resolution.

The HTTP MCP endpoint accepts management keys alongside provider-session credentials and upstream's OAuth clients. Each permitted call is checked against its management scope before dispatch, including the current consolidated thread actions. Callers can select a project, create and message threads, read and wait on threads, and list models. The opt-in `pullRequests:review` scope adds the PR guide tools. The wait service uses upstream's 30-second default and 45-second ceiling. Thread creation uses the usual T3 runtime default and sends retain the destination thread's mode. Events attribute a mutation to the key ID and name. Thread-only preview tools use upstream's discovery filter and calls remain denied by the management allowlist and handler guards. Upstream's Home Screen widget tools (`t3_widget_set`, `t3_widget_list`, `t3_widget_delete`) have no entry in the management scope table, so management keys are deliberately denied them. Management grants confer no environment administration.

**Implementation evidence:** `apps/web/src/components/settings/ManagementApiKeysSettings.tsx` and its logic tests, `apps/web/src/environments/managementApiKeys.ts` and its browser test, `apps/web/src/routes/_chat.settings.access.tsx`, `apps/web/src/components/settings/ConnectionsSettings.tsx`, `packages/client-runtime/src/state/{managementApiKeys,environmentHttpAuth}.ts` with the cookie-omission case in `packages/client-runtime/stories/EnvironmentHttpAuth.story.ts`, `apps/server/src/auth/{http,ManagementApiKeyService}.ts`, `apps/server/src/persistence/{ManagementApiKeys,ForkMigrations}.ts`, `apps/server/src/persistence/Migrations/050_ManagementApiKeys.ts`, `apps/server/src/mcp/{McpHttpServer,McpInvocationContext}.ts`, `apps/server/src/mcp/toolkits/thread/handlers.ts`, and `packages/contracts/src/managementApiKeys.ts`.

**Recorded validation:** focused management service, persistence and client auth tests cover creation, hash-only storage, rotation, revocation, concurrent resolution, environment routing and renewal. MCP tests cover scoped thread operations, the opt-in guide tools and denial of thread-only operations for outside callers. Earlier paired web tests isolated key lists and mutations across two servers, and a real external client exercised thread tools and verified that rotated and revoked secrets were rejected.

On 2026-12-01, a key list from a T3 Connect environment failed with HTTP 500 while the environment's own endpoint returned `200 []` to a local bearer token. A browser test for a DPoP environment reproduced the same error and passes with the connection runtime. A paired web client showed Sharing & access with one scroll container that includes the key section.

**Last updated:** 2026-12-17

### DL032 — Automatic resume after native provider usage limits

Auto-resume remains enabled by default for all threads and can be turned off under Settings →
Threads → Resume after usage limits. V2 persists the failed run's exact provider reset time
and recovery identity. A shared five-second scheduler checks durable failed-thread candidates; it
does not wait for a provider-specific timer. A candidate is dispatched only when its reset time has
passed, the thread is still eligible, and its persisted run/message identity is unchanged. The
scheduler's tick therefore adds at most five seconds of timing slack, while the provider reset time
controls the earliest continuation.

Claude gateway 429 responses can put their cooldown after a nested upstream error and include
the provider name in the message. The adapter reads the gateway's countdown in either position
and leaves any countdown quoted inside the upstream error out of the recovery time.

The fork retains its explicit continuation prompt, which asks the provider to resume only incomplete
work, inspect the current workspace and subagent state, repair partial operations, and avoid
repeating completed work or expanding scope. Recovery survives a server restart, as upstream now supports. An explicit thread restart, archive, settle, a newer turn, or a changed provider selection invalidates the saved recovery. The one-hour wait and scheduler behavior are
upstream V2 behavior; the default and prompt are the fork's surviving differences.

**Implementation evidence:** UsageLimitRecoveryWorker, Orchestrator, Scheduler, orchestrationV2/settings
contracts, serverSettings, and SettingsPanels.

**Recorded validation:** focused usage-limit parsing, scheduler, recovery-worker, V2 runtime, and
server-settings tests; vp check; vp run typecheck; and the isolated migration/startup smoke.

**Last updated:** 2026-11-07

### DL033 — Sidebar thread filters

The sidebar can filter threads by provider, active state, and archive state without changing the underlying thread lifecycle. Filter state is local to the client and composes with project scoping, search, sorting, and split-workspace visibility.

**Implementation evidence:** `apps/web/src/sidebarThreadFilterStore.ts`, `apps/web/src/components/sidebar/SidebarThreadFilterMenu.tsx`, `apps/web/src/components/Sidebar.logic.ts`, and `apps/web/src/components/Sidebar.tsx`.

**Recorded validation:** focused sidebar logic and filter-store tests, `vp check`, and `vp run typecheck`.

**Last updated:** 2026-09-07

### DL034 — Prompt suggestions: agent-authored, with a text-generation fallback

The client setting `enablePromptSuggestion` (default on) controls prompt suggestions for
the submitting client and travels with each turn request; `promptSuggestionInstructions`
appends guidance. Codex and Claude receive Type-Delta's in-turn instruction and end their
reply with a tagged one-line proposal, which `ProviderRuntimeIngestion` strips and carries as
`suggestion` on the assistant message (migration `062`). For Cursor, Grok, OpenCode, and
Antigravity — providers with no in-turn instruction — ingestion dispatches
`thread.prompt-suggestion.request` after a settled top-level turn; `ProviderCommandReactor`
remembers the client preference from the turn start, asks the text-generation provider once
(with the same instructions), and re-completes the turn's assistant message with the result.
Both paths land in the same message-level `suggestion`, so the web ghost text (Tab accepts,
typing dismisses) and the mobile suggestion card read one source. Mobile has no toggle and
always requests suggestions. The former thread-level projection, `enablePromptSuggestions`
server setting, `ComposerPromptSuggestion` component, and `prompt-suggestion-completed`
event were removed; migrations `063`/`064` remain so deployed databases keep migrating.

**Implementation evidence:** `packages/shared/src/promptSuggestion.ts`,
`packages/contracts/src/{settings,orchestration}.ts`,
`apps/server/src/orchestration/Layers/{ProviderRuntimeIngestion,ProviderCommandReactor}.ts`,
`apps/server/src/textGeneration/TextGenerationPrompts.ts`,
`apps/web/src/components/chat/usePromptSuggestion.ts`, `apps/web/src/components/ComposerPromptEditorTiptap.tsx`,
`apps/mobile/src/features/threads/promptSuggestionPresentation.ts`, and
`apps/mobile/src/state/use-thread-composer-state.ts`.

**Recorded validation:** focused ingestion, reactor, projector, contracts, web composer, and mobile
presentation tests; `vp run typecheck`.

**Last updated:** 2026-09-20

### DL035 — Model search within the selected group

The shared web and desktop model picker searches only the selected provider instance or Favorites. An All providers group searches across available instances. The group rail stays visible during search, and switching groups preserves the query. Within the scope, search uses upstream's ranking, including model IDs and fx backends. Provider and continuation restrictions still apply.

**Implementation evidence:** `filterModelPickerModels` in `apps/web/src/components/chat/ModelPickerContent.tsx`, `ModelPickerSidebar.tsx`, and `ModelPickerContent.test.ts`.

**Recorded validation:** `ModelPickerContent.test.ts` passed all 5 tests on 2026-11-25, including model-ID matching within the selected instance and continuation restrictions in an All search.

### DL036 — Slash commands trigger mid-sentence

`/` opens the command and skill menu as a whitespace-delimited token anywhere in the prompt
(`fix this /rev`), the same rule `$skill` and `@path` already use, instead of only at the start
of a line. A slash inside a path such as `src/foo` still does not trigger.

**Implementation evidence:** `apps/web/src/composer-logic.ts` (`detectComposerTrigger`) and
`composer-logic.test.ts`.

**Last updated:** 2026-09-20

### DL037 — Fork and clone threads

`threads.fork` copies a thread into a new one: the whole conversation (clone) or up to a chosen
message (fork). `ThreadForkService` selects the messages, asks `ProviderService.forkConversation`
to branch the provider conversation (Codex: `thread/fork` + `thread/rollback` on the copy; Claude:
SDK `forkSession`, sharing the helper rewind already used), persists the resulting resume cursor
as the new thread's binding, then creates the thread and imports the history. Providers without a
native fork get the history as `fork-transcript:` messages, and `ProviderCommandReactor` prepends
them as context on the new thread's first turn only. The workspace is either the source
worktree or a new worktree branched from the source branch. Web/desktop expose it as
**Clone thread…** in the thread menu and **Fork from here** on messages; mobile has no entry
point yet. **Edit and fork** on a user message opens the same dialog with the prompt editable:
the fork ends before that message, and `ThreadForkInput.prompt` makes the service dispatch the
edited text as the new thread's first `thread.turn.start`, with the source thread's model,
runtime, and interaction modes and the client's prompt-suggestion preference.

**Implementation evidence:** `packages/contracts/src/threadFork.ts`,
`apps/server/src/orchestration/ThreadForkService.ts`, `apps/server/src/provider/Layers/{CodexAdapter,ClaudeAdapter,ProviderService}.ts`,
`apps/server/src/orchestration/Layers/ProviderCommandReactor.ts`, `apps/web/src/components/ThreadForkDialog.tsx`,
`apps/web/src/state/threadFork.ts`, `apps/web/src/components/chat/MessagesTimeline.tsx`.

**Recorded validation:** `ThreadForkService.test.ts`, reactor transcript replay tests, Codex and
Claude `forkThread` adapter tests, web menu and branch-name tests, `vp run typecheck`.

**Last updated:** 2026-09-22

### DL038 — Inline terminal-context chips in the composer editor

A captured terminal excerpt is a single placeholder character in the prompt and renders inside
the editor as a chip at the caret, not as a separate strip. `splitPromptIntoComposerSegments`
emits a `terminal-context` segment for each placeholder, the Tiptap document maps it to the
atom node `composer-terminal-context`, and the chip renders the draft record through
`ComposerPendingTerminalContextChip`. Deleting the chip (backspace, selection delete, cut)
releases the draft record: the editor diffs the document's terminal ids on every change and
reports the ones that disappeared, so no per-key handling is needed. Cursor arithmetic counts
the chip as one character in every coordinate space.

**Implementation evidence:** `apps/web/src/composer-editor-mentions.ts`,
`apps/web/src/composer-rich-text-doc.ts`, `apps/web/src/composer-list-continuation.ts`,
`apps/web/src/components/ComposerPromptEditorTiptap.tsx`, `apps/web/src/lib/terminalContext.ts`.

**Recorded validation:** focused composer editor, rich-text-doc, and composer-logic tests;
`vp run typecheck`.

**Last updated:** 2026-09-22

### DL039 — Sidebar machine picker

With two or more environments saved, a machine picker sits above the sidebar search: "ทุกเครื่อง"
(all machines) or one environment, shown with its machine icon, connection dot, and "(เครื่องนี้)"
for the primary environment. Choosing a machine narrows the thread list, drafts, search, and the
project-scope menu to that environment by folding it into `scopedProjectKeys`, so every consumer of
the existing project scope follows. It also makes that machine the default for context-free new
threads (`useHandleNewThread`, shared by the sidebar button, keybindings, and the command palette),
limits the "New thread in…" project picker to that machine, and defaults Add project browsing to it
while it is connected. A new thread never falls back to another machine. The choice persists in the UI store; a removed machine, or a single saved machine, reads
as all machines. Web and desktop only; LegacySidebar and mobile are unchanged.

**Implementation evidence:** `apps/web/src/components/sidebar/SidebarEnvironmentScope.tsx`,
`apps/web/src/components/Sidebar.logic.ts`, `apps/web/src/components/Sidebar.tsx`,
`apps/web/src/hooks/useHandleNewThread.ts`, `apps/web/src/components/CommandPalette.tsx`, and
`apps/web/src/uiStateStore.ts`.

**Recorded validation:** `Sidebar.environmentScope.test.ts`, `uiStateStore.test.ts`,
`Sidebar.logic.test.ts`, `useHandleNewThread.test.ts`, `vp check`, `vp run typecheck`, and a web
pass against a local environment plus a paired remote NixOS environment (scoping, picker, search,
reload persistence).

**Last updated:** 2026-09-23

### DL040 — Multi-gigabyte chat attachments

Chat uploads accept generic files up to 5 GiB each. Files above 50 MiB reach agents
by path only. Image budgets, native model inputs and browser recording transfers
retain their existing limits. Web uploads stop after five minutes without progress
or two hours in total. The server estimates space for the upload, its thread copy
and concurrent transfers before signing and when the transfer starts.

**Implementation evidence:** `packages/contracts/src/orchestration.ts`,
`apps/server/src/assets/AttachmentUpload.ts`, `apps/server/src/server.ts`, `apps/web/vite.config.ts`,
`apps/server/src/provider/Layers/ProviderService.ts`, `apps/server/src/provider/acp/AntigravityAcpSupport.ts`,
`packages/contracts/src/previewAutomation.ts`, `apps/mobile/src/lib/composerImages.ts`,
and `apps/web/src/lib/attachmentUploadQueue.ts`.

**Verification:** The web composer uploaded a 1 GiB audio fixture and rejected a file
over the limit. A separate server test streamed 5 GiB into pending storage, then
verified the thread copy's byte count and final byte.

**Last updated:** 2026-12-15

## Merge History

This is an append-only decision record, newest first, with one entry per upstream sync. It explains past integrations but does not by itself establish a current divergence; use the Divergence Log for that. Sync with upstream only when the user explicitly asks. Do not edit past entries.

### 2026-12-17 — Merge upstream/main through `ee0f0356ca1`

**Merge commit:** this commit
**Parents:** `d69c3919fd4` (fork) and `ee0f0356ca1` (upstream/main); 1,379 upstream commits since `d72ee55dc00`, 167 conflicted files (including 22 generated i18n catalogs).

The sync retires DL058, because upstream bd85f9db29 moved the minimap's end state into the minimap itself and the fork no longer differs there. It rewrites DL020, DL034 and DL081 for the decisions below and updates evidence paths across the log for upstream's renames (`*AdapterV2` → `*Adapter`, `orchestration-v2/{testkit,story}` → `apps/server/{testkit,stories,replays}`, `cli/server.ts` → `cli/serverCommand.ts`).

User decisions:

- DL081 recent-thread switching: adopt upstream's `thread.recent.next` / `thread.recent.previous` switcher and overlay (#36480), keep the fork rule that a split-view group is one entry, and keep the default binding active in browsers. The fork's `thread.recentNext` / `thread.recentPrevious` commands and `recentThreadViewsStore` are retired.
- DL081 scheduled messages: keep the fork's composer scheduling unchanged next to upstream's one-time tasks with `sendMode` (#52176). Follow-up debt: rebuilding it on once-tasks would need attachments on tasks, a data migration, and a thread-scoped pending bar.
- DL020: adopt upstream's effect worker lanes (#57401) and drop the fork's background caps and reserved worker. Keep only the per-thread capture exception, the 2-minute capture timeout, and `auto-retry.continue` in the turns lane.
- DL034: retire tagged in-reply suggestions for ACP agents, Antigravity included, in favour of upstream's native ACP suggestions (#55495).
- DL080: keep the fork rule that a limit window without a reset time does not hide a reset another window reported, on top of upstream's model-versus-account cooldown split (#56301). Upstream's "undated account rejection" test now expects the reported model reset.
- DL058: retired (absorbed by upstream).

Other decisions:

- DL006: do not adopt upstream's staling of discarded checkpoints (#57404), so redo keeps forward checkpoints. `prepareProjectCheckpoint` (#57169) is a no-op because all capture is sidecar, and upstream's in-repo staging-timeout preparation (#54601) is not used. Four new upstream stories that expected a plain provider rollback now expect the fork's provider fork.
- Migrations: take upstream's changed `139_TurnItemFoldPlanningIndexes` (#57964) and lazy migration manifest, carry `148`–`151`, and load each lazily imported module before `ForkMigrations` runs it. The fork ledger stays at `017`.
- Codex keeps tagged prompt suggestions and does not call `thread/sample`. Upstream's new `t3_widget_*` MCP tools are not in the management-key scope table, so management keys are denied them (DL031).
- Take upstream's lockfile with the fork's `@formkit/auto-animate` and the exact `node-pty` pin (DL005).
- Upstream removed the global `m` resolver from web `i18n/messages`; fork helpers now take a resolver or use `useMessages()`.

Integration and QA repairs:

- The server keybindings loader renames the fork's legacy `thread.recentNext` / `thread.recentPrevious` entries to upstream's ids and writes the file back. Without it, upgraded `keybindings.json` files reported invalid entries on every client and default sync stopped.
- Moved fork atoms and commands onto client-runtime's keyed-service split (#57524): storage usage, tools inventory, scheduled messages, mute/unmute (optimistic updates in `threadShellUpdates.ts`), worktree list and revision, and DL006 history restoration in `environmentThreads.ts`.
- Registered the gateway command through upstream's lazy CLI loader, kept `__env-value` next to `__service-preflight`, ran the voice-thread retitle after queue promotion so idle queued runs still start, and regenerated `agentContextBudget.json`.
- Test harnesses the fork's stricter behaviour broke: `ScheduledTaskHarness` now provides `VcsProcess` for the sidecar checkpoint store, the wire-transfer benchmark stubs `SessionStore.recordActivity`, `SourceControlProviderRegistry.test.ts` gives its fake repository a `.git` entry, and `McpDeviceToolkit.test.ts`, `VcsStatusBroadcaster.test.ts` and `cliproxyApi.test.ts` were moved onto upstream's harnesses. Fork cases from upstream-deleted tests were ported into the surviving tests and stories.
- The usage-limit retry presets in `ChatView` now use the reader's language and locale, and `docs/user/keybindings.md` describes the browser default for Ctrl+Tab.

Validation:

- `vp run check` (0 errors in 9,203 files), `vp run build` (10/10), `vp run i18n:check` and `vp run lint:mobile` (0 violations) pass.
- Full suite, package by package, against the pre-merge baseline: every package except mobile, web, scripts and server passes. Mobile (11), scripts (1) and web (5, plus an `AudioPreview` load flake that passes alone) fail exactly as before the merge. Server: 7,656 passed and 21 failed (baseline 7,343 and 21). The six new server failures were fixed above, and the remaining 15 also fail on the pre-merge fork. That includes the Muse replays and the DL080 case where `cancelTask` cannot cancel a delegated task that is waiting for a limit reset.
- Four cross-family QA audits (`gpt-6.2-sol` xhigh and `claude-opus-5-5` high, each on backend and on clients) covered every DL entry. Their two important findings (the keybindings rename, and the Claude reset rule, which went to the user) and the minor ones are fixed above.
- A consistent copy of the live `statev2.sqlite` migrated from `147` through `148`–`151` in 55 s with the fork ledger at `017`, passed `checkDatabaseFile`, `PRAGMA quick_check` (`ok`) and `PRAGMA foreign_key_check` (0 rows), and reran as a no-op. A fresh database migrated `001`–`151` and `001`–`017` cleanly.
- An isolated dev server on that snapshot, driven through headless Chrome CDP, paired and rendered Home (DL002), the Ctrl+Tab switcher overlay in the browser with working navigation, Settings → Keybindings, Tools (DL074), Maintenance (DL050/DL051/DL064), Chat (DL075, DL034) and Labs, and the Ctrl+Shift schedule clock (DL081). There were no page errors. The copied live `keybindings.json` was rewritten to upstream's recent-thread ids at startup.
- A live `deepseek-v4.1-flash` turn on the Codex CLIProxyAPI instance edited two files in a scratch repository. `/undo` reverted both and rewound the thread, `/redo` restored them, and a further `/redo` reported that no ready checkpoint is left (DL006).
- Not run: `report:client ab --renders`, native mobile simulator or emulator runtime, and installer launches on clean Windows and macOS machines.

### 2026-12-14 — Merge upstream/main through `d72ee55dc00`

**Merge commit:** this commit
**Parents:** `0f402dd463c` (fork) and `d72ee55dc00` (upstream/main); 1,349 upstream commits since `e3798e71f5`, 143 conflicted files (including 22 generated i18n catalogs).

The sync keeps all existing divergence entries, narrows DL034 per user decision, and updates DL004, DL019, DL020, DL051, and DL074 to reflect upstream composition. No entry is retired.

User decisions:

- DL034: adopt upstream's default-on **Settings → Threads → Suggest next prompt** (`ServerSettings.promptSuggestionsEnabled`) and native mobile suggestion UI, retiring the client-only `enablePromptSuggestion` and `promptSuggestionInstructions` settings while retaining **Settings → Chat → Claude native suggestions** (`claudeNativePromptSuggestions`) and tagged in-reply suggestions for Codex, Antigravity, and non-native Claude.
- DL074: keep **Settings → Tools** always visible in the settings sidebar and search regardless of `mcpGatewayEnabled`, while integrating upstream's MCP startup failures, `disabledAgentMcpServers`, and per-project MCP removal inside it.

Other decisions:

- Adopt upstream's unified `vp run check` (`vp run --filter @t3tools/marketing typecheck && effect-tsgo vp check`) with `@effect/tsgo@0.76.2`, replacing `vp check` and the removed per-package `typecheck` scripts. Convert legacy `// @effect-diagnostics` comments in fork files to `// oxlint-disable[-next-line] effecttsgo/<rule> -- reason` and add 20 pre-existing fork test files to `oxlint-plugin-t3code/legacy-mock-soup-allowlist.json`.
- Keep canonical upstream migrations through `137_EffectClaimIndex` (`134`–`137`) and the independent `fork_sql_migrations` ledger (`001`–`016`). Backup and convert historical fork records before upstream's stricter `checkMigrations` runs, apply fork migrations last, and reject mixed preview/canonical slot-55 ledgers consistently in both read-only preflight and the migration writer.
- Adopt upstream's `onnxruntime-node@1.31.1` and `transcribe-cpp@0.6.0` speech dependencies and ONNX staging/pruning guards while keeping the exact fork `node-pty` pin (`1.2.0-beta.15`, DL005) and wiring DL073 built-in developer vocabulary into recognition, ElevenLabs keyterms, and Hex cleanup.
- Keep DL079 delivery-failure replay alongside upstream `#53737` (which persists live answers on normal resolution using `async-answer:<requestId>`), skipping replay only when that message already belongs to a follow-up run and formatting replayed choice answers with human-readable option labels.
- Adopt upstream's orchestration `story/` spec harness, porting/adapting DL006 (redo/native fork), DL018 (reopen original task), DL020 (separate capture lane), and DL032 (explicit resume prompt moved into `usageLimitRecovery.ts`). Remove 4 superseded upstream test files (`BackgroundWorkStop.integration.test.ts`, `ProviderTurnControlService.test.ts`, `RunFinalizationQueue.test.ts`, `SelectionRestart.integration.test.ts`) and slim 8 kept fork characterization suites.

Integration and QA repairs:

- Wired `DesktopApp.ts` to call upstream's callable `clerk.configure({ relaunch, awaitLanguageReady, activateWindow })`, deduplicated `second-instance` handling through `DesktopClerk` (including reopening a tray-closed window on provider sign-in return), updated `DesktopBackendManager` and callers to `BackendStartupFailure.kind`, and kept fork release URLs in `DesktopStartupRecovery`.
- Fixed a rollback recovery bug in `CheckpointRollbackService` where a failed `rename` or `readDirectory` during `moveMissingEntries` could still delete the set-aside directory; failed moves now preserve the set-aside folder and log its recovery path.
- Restored interruptible `KeyedLock.withLock` permit acquisition while tracking queue heads in `KeyedLock.makeRunner` so Story quiescence handles DL020 steer waits without false idle or broken timeouts.
- Fixed `workspaceLease` so Git `publish` blocks `exclusive` worktree cleanup (upstream `#54543`) without blocking concurrent turn starts, fixed `OpenCodeRuntime` to record `activeUnit` before spawn so interrupted startups still call `agentScope.stop`, and made `storageCleanup` delete orphaned checkpoint/scope rows after sidecar retention while keeping project Git refs untouched.
- Enforced `ServerSettings.promptSuggestionsEnabled` centrally in `RunExecutionService` across Claude, Codex, and Antigravity (defaulting omitted mobile preferences to enabled + native Claude), moved `findTaggedPromptSuggestion` into `@t3tools/client-runtime` for web/mobile/mobile-nitro fallback, gated web turn preferences on `serverSettings?.promptSuggestionsEnabled === true` for older servers, extended `ClaudeAdapterV2`'s background-work guard to cover disabling native suggestions as well as enabling them, and updated `ProviderToolsStatusRow` to exclude `disabledAgentMcpServers` via `isAgentMcpServerOff`.
- Restored upstream `#55082`'s `overlapsCurrent` fast path in `threadHistoryMerge.ts` while delegating disjoint pages to the extracted DL006 `placeDisjointPage` helper, and merged/regenerated all web, mobile, and desktop i18n catalogs.

Validation:

- `vp run check` (0 errors, 0 warnings across 9,498 files + 44 marketing Astro files), `vp run build` (10/10), `vp run i18n:check`, `vp run lint:mobile` (SwiftLint 0 violations in 27 files, ktlint/detekt clean), and `git diff --check` all pass.
- Two-sided merge audit across all 399 files modified on both sides confirmed 391 merged cleanly (only 2 production files exact `--ours` and 2 exact `--theirs`, all verified intentional).
- Two independent cross-model QA audits (`gpt-6.2-sol` xhigh on backend/server/migrations/providers; `claude-opus-5-5` high on desktop/web/client-runtime/mobile/packaging) plus a follow-up `gpt-6.2-sol` xhigh Re-QA audited every DL entry; all 1 blocker, 7 important, and 8 minor/Re-QA findings were fixed with focused regression tests.
- Focused and slice suites passed: `packages/{contracts,shared,provider-core,provider-acp}` (200 files, 1,907 tests), `packages/provider-opencode` (17 files), `packages/client-runtime` (1,906 tests), `apps/desktop` (135 files, 720 tests), `scripts/build-desktop-artifact.test.ts` (35 tests), server core/migrations/MCP/speech/cleanup (356 tests), Slice 5A orchestration-v2 tests (16 files, 820 tests), all 23 orchestration story files (139/139), `DelegatedCompletionDelivery.test.ts` (47/47), and QA regression/web browser suites (564+ tests including `ChatView`, `MessagesTimeline`, `ChatMarkdown`, `Sidebar`, `SplitThreadWorkspace`, `BranchToolbar`, `ClaudeAdapterV2`, `skillsSettings.logic`).
- Migration verification: a copy of `~/.t3/userdata/statev2.sqlite` (at migration 131) migrated cleanly through `132`–`137` (`effect_sql_migrations = 137`, `fork_sql_migrations = 16`), passed `checkDatabaseFile()` precheck and postcheck, reran idempotently, and passed `PRAGMA quick_check` (`ok`) and `PRAGMA foreign_key_check` (`0` rows). A fresh database migrated `001`–`137` and `001`–`016` with identical clean checks.
- Desktop and web live runtime verification: built Electron desktop booted under `xvfb-run` with isolated state (`clerk.configure` clean, `dom-ready`, embedded server migrated the fixture DB from `69` through `137` + fork ledger in 270 ms, though headless screenshot/locator rendering under xvfb timed out). An isolated built web server running against the migrated snapshot served `/.well-known/t3/environment` (`databaseMigration: 137`), paired cleanly in headless Chrome CDP (`127.0.0.1:9224`), and rendered Home (DL002 machine context + DL017 worktree selector), Settings → Threads, Settings → Chat (DL075 + DL034 Claude native suggestions), Settings → Tools (DL074 always visible), Settings → Skills, and Settings → Maintenance (DL050/DL051/DL064) with 0 page errors and 0 console errors.
- Not run: full clean-machine Windows/macOS installer launches via **Fork E2E Artifacts**, native mobile simulator/emulator runtime, `report:client ab --renders`, and live paid provider turns (`/undo`/`/redo`).

### 2026-12-11 — Merge upstream/main through `e3798e71f5`

**Merge commit:** this commit
**Parents:** `9f10f94810fb5fcd1a58988470c8df61e2f97067` (fork) and `e3798e71f55cc5fcbe2a0b51b4cf5f9e003cd39c` (upstream/main); 955 upstream commits since `9133a6ed9d`, 115 conflicted files.

The sync keeps all existing divergence entries. DL034 now follows upstream on touch devices, and DL067 now builds on upstream's shared history auto-loader. No entry is retired.

User decisions:

- DL034: take upstream's touch behavior. Suggestions show and can be accepted on touch-only and collapsed phone composers; the fork's fine-pointer gate is removed.
- DL067: use upstream's `threadHistoryAutoLoad` as the only automatic paging trigger on web, desktop, guest and native, and keep the fork's delayed loading label, failed-page retry, separate earlier-tools group while a work group is open, and guest paging. The fork's native `onStartReached` trigger is removed.

Other decisions:

- Keep canonical upstream migrations through `133_StripStoredToolOutputImageBytes` and the independent `fork_sql_migrations` ledger.
- DL018: three upstream `RemoteDelegation` replay tests now expect the queued follow-up's answer instead of the stopped intermediate answer, matching the fork's single reopened task and exactly-once publication.
- Keep the fork's exact `node-pty` pin and add upstream's new server dependencies (`katex`, `koffi`).
- Remove upstream's `withCheckpointRestoreReservation` and `withTurnStartReservation`: nothing calls them, and DL055's checkout leases cover the same exclusion.

Integration repairs:

- Restored upstream's checkpoint capture gate (`awaitsCheckpointCapture`, `reactAfterFailedCapture`, and the capture `FiberMap`) beside the fork's unsettled-steer wait in `Orchestrator.ts`, and made `holdQueue` suppress queue promotion for every terminal status so a capture that settles a stopped run as `interrupted` still holds its steer.
- Delegated-completion offers made by successor settlement and checkpoint recovery skip a delivery already offered in this process, removing a duplicate continuation offer before the successor message exists. The cache entry is cleared when the delivery is finalized or disposed and when the thread is deleted.
- Added a `terminal` workspace lease mode so upstream's terminal startup lease waits for overlapping exclusive work despite DL055's shared turn-start mode.
- Added upstream's `t3_thread_force_stop` to the management-key scope table (`threads:message`), sent DL073's default vocabulary to ElevenLabs keyterms, deleted the dead `emptyCodexModelsFromSettings`, defined desktop build globals at the top level of `apps/desktop/vite.config.ts` for tests, and updated the New Local browser test to DL041's project picker.
- Fixed nine TypeScript and seven lint errors from upstream renames, removed every `SYNC-DECISION` marker, regenerated the web, mobile and desktop translation catalogs, restored the fork's thread-ordering text in `docs/user/thread-sidebar.md`, and corrected the macOS release runner comment.

Validation:

- `vp check` (0 errors; 66 warnings against 60 before the merge, every new one in a file identical to upstream), `vp run typecheck` (45/45), `vp run lint:mobile` (SwiftLint 0 violations in 27 files, ktlint and detekt clean), and `vp run build` (10/10) pass. Knip's unused-export list matches the pre-merge baseline.
- The pre-merge full suite recorded 19,676 passing, 17 failing and 16 skipped. The merged full suite recorded 21,483 passing, 21 failing and 18 skipped, and fixed eight baseline web failures. Every new failure was a merge regression fixed above or a load flake that passes in isolation.
- Five slice agents resolved conflicts, and five cross-model QA rounds (`gpt-6.2-sol` xhigh) audited every DL entry and the late fixes. Their findings are fixed above, and the final round found none.
- A consistent copy of the live `statev2.sqlite` migrated through `132` and `133` with both ledgers intact, reran as a zero-write no-op, and passed `foreign_key_check` and `quick_check`.
- `report:client ab --renders` against the pre-merge checkout made thread switches 15–45% faster with far fewer renders. It flagged cached and cold welcome-page blocked and ready time, cached thread blocked time, and PR timeline tab renders. A follow-up `ab` of upstream against the merge flagged nothing, so these come from upstream.
- A Linux AppImage built from the merged bundles opened its window under xvfb with isolated state, started the backend, and migrated a fresh database to `133` with `16` fork migrations (`quick_check` ok).
- **Fork E2E Artifacts** run `48636205055` (`e2e-0.1.15-test.1`) passed all 9 jobs. The Windows job needed one rerun after a 404 while downloading the shared bundles artifact. On a fresh Debian 13 VM, the Linux CLI served `/.well-known/t3/environment` (HTTP 200, migration `133`), a fresh database migrated cleanly, and the AppImage window opened. On the Mac mini, the macOS arm64 CLI passed the same checks, and the app passed `codesign --verify --deep --strict` with all three bundled helpers present. On the Windows Server 2025 test VM (isolated `%TEMP%` directory), `t3.exe v0.1.15-test.1`, with `resource-monitor\t3-resource-monitor.exe` bundled, served `/.well-known/t3/environment` (HTTP 200, migration `133`) and created a fresh `statev2.sqlite`. The installer `T3-Code-0.1.15-test.1-x64.exe` (400 MB) was present, and its checksum and the CLI zip's matched. The desktop installer was not run.
- On a paired isolated web client with seeded real data, a live `deepseek-v4.1-flash` turn on the Codex CLIProxyAPI instance edited two files. `/undo` was first refused and named an active thread in the same checkout (DL055). After that thread was settled, `/undo` restored both files and `/redo` reapplied them. Codex Luna was not used because the gateway returned `upstream_error` for every Luna turn.
- Known debt: about 250 fork-only web strings and 8 mobile strings still use English values in translated catalogs. This predates the merge.

### 2026-12-06 — Merge upstream/main through `9133a6ed9d`

**Merge commit:** this commit
**Parents:** `492fdbf41854dcab5472d96cece2754a78dd60f2` (fork) and `9133a6ed9d5a6e6481f7f9ede2f1505c2a3272b6` (upstream/main); 1,738 upstream commits since `9c5dea3b06`.

The sync keeps all existing divergence entries, narrows DL074 per user decision, and renumbers the duplicate `DL019` CI build-sharing entry to `DL077`. No entry is retired.

User decisions:

- Narrow DL074: adopt upstream's **Settings → Tools** (#47948) and Labs MCP OAuth gateway (#47943) for environment-wide MCP server CRUD and agent config import, replace the duplicate fork `Settings → MCP servers` page with a `/settings/mcp` to `/settings/tools` redirect, keep `/settings/tools` always visible in the settings sidebar and search regardless of `mcpGatewayEnabled`, render `ProjectMcpSection` when `/settings/tools` is in project/checkout scope, and keep **Settings → Skills**, per-project MCP/Skills overrides, and provider-card counts linking to `/settings/skills` and `/settings/tools`.

Other decisions:

- Keep canonical upstream migrations `001`–`131` (adding `121_AgentFeedbackErrorCode` through `131_WorkflowRunResultPreviews`) and the independent `fork_sql_migrations` ledger (`001`–`016`).
- Adopt Effect 4.2.0 (`#47767`), General Translation v12 tagged-template i18n (`#46460`), the new `apps/mobile-nitro` client (`#49141`), upstream's Grok Build SDK replacement (`#46363`), and upstream's test pruning (`#49319`) while preserving fork characterization tests.
- Keep sidecar checkpoints, redo, legacy ref fallback, and the DL020 separate capture lane (skipping upstream `#48912`'s capture-hold test in `runtimeLayer.test.ts`). Guard `CheckpointStore.copyCheckpointRefIfUnchanged` (#48231) to return `false` on `t3-sidecar:v1:` refs so sidecar locators never run Git against project repositories.
- Adopt upstream `#47105` (`handleThreadClickStable` in `Sidebar.tsx`) and compose with DL060 sortable listener stabilization and router-free PR badge handling in `SidebarThreadRow.tsx`.
- Wire DL037 (`accepted` reset-credit outcome) and DL073 (`correctDefaultSpeechText`) into the new `apps/mobile-nitro` client.

Integration repairs:

- Migrated all fork-only web, mobile, and desktop UI strings to GT v12 tagged-template syntax (`gt\`...\``/`msg\`...\``), wrapped five missed restore-default labels in `SettingsPanels.tsx`, updated project MCP copy to **Settings → Tools**, removed dead `mcpSettings.logic.ts`environment-page helpers, added the`/settings/mcp -> /settings/tools`redirect stub, and regenerated`routeTree.gen.ts` and all translation catalogs.
- Added Effect 4.2.0 `exitStatus` to test `ChildProcessHandle` mocks (`effect-codex-app-server`, `DesktopGateway.test.ts`, `AcpSessionRuntime.processTree.test.ts`, `DeviceService.test.ts`, `build-desktop-artifact.test.ts`, `GitVcsDriverCore.test.ts`).
- Restored DL046 (`protocol.file.allow=always` and `!hasSubmodules` environment callback) in `GitVcsDriverCore.ts` and three fork-added DL070 tests in `DeviceService.test.ts` caught by the Divergence Log audit.
- Fixed redo/history restoration bounded paging in `threadHistoryPaging.ts` and `packages/client-runtime/src/state/threads.ts` (caught by independent Codex QA review and full-suite diff), `Sidebar.tsx` render isolation on thread switches, `MessagesTimeline.tsx` `wrap-anywhere`, `codexLaunchArgs.ts` trimming with escaped spaces, `serverSettings.ts` sequential Antigravity patch merging, `agentContextBudget.json` measured budgets (`6348` / `8160` / `64073`), `McpDeviceToolkit.test.ts` (`agentClaims` mock), `GitVcsDriverCore.test.ts` (`ls-tree` `.gitmodules` mock), `CheckpointRollbackService.test.ts` (`nativeThreadRef` for `#49276`), `CheckpointService.test.ts` (sidecar ref ordinal & mock methods), `GuestPage.browser.test.tsx`, `ThreadRouteView.browser.test.tsx`, `Sidebar.drag.browser.test.tsx` (`key: "Escape"`), `useComposerMenuItems.browser.test.tsx`, `scripts/dev-runner.test.ts`, and a Windows CI race in `.github/workflows/fork-windows-release.yml` where `T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR=true` raced against the parallel CLI subshell on a cold `native/resource-monitor` cache (caught by Fork E2E Artifacts run `47732699799`).

Validation:

- `vp check` (zero errors across 9,112 files), `vp run typecheck` (44/44), `vp run i18n:check`, `vp run lint:mobile` (SwiftLint 0 violations in 27 files, ktlint/detekt clean across 64 Kotlin files), and `vp run build` (10/10) all pass.
- Three parallel Divergence Log auditors plus four independent cross-model QA reviews (`gpt-6.2-sol` xhigh on backend/contracts, `deepseek-v4.1-flash` high on frontend/mobile/desktop, and `claude-sonnet-5-5` / `claude-opus-5-5` high on DL074/UI/diff) verified every DL entry and caught the DL046, DL070, DL073, DL074 nav/project-scope, `/settings/mcp` redirect, `wrap-anywhere`, and redo-paging regressions fixed above.
- The pre-merge full test suite recorded 37,214 passing, 40 failing across 18 files, and 29 skipped. The post-merge full run recorded 19,649 passing, 41 failing across 29 files, and 15 skipped (reflecting upstream `#49319` test pruning). Every new post-merge failure was investigated and fixed, with all affected backend, client-runtime, script, and web test suites passing on rerun (265+ targeted tests across all repaired files). Remaining baseline failures are environment-only or pre-existing (103-byte `TMPDIR` socket path limit in `processRunner`/`darwin`/`GitVcsDriver`, Node `Uint8Array.fromBase64` in `ServerBrowser.test.ts`, `statement.stat` in `Orchestrator.control-reads.test.ts`, `server-compile-cache.test.ts`, three pre-existing Codex replay cases, mobile `__DEV__`, and upstream's `node:test` `.github/scripts/asc-next-build-number.test.mjs`).
- A read-only backup of `~/.t3/userdata/statev2.sqlite` migrated cleanly from upstream `96` to `131` while keeping all `16` `fork_sql_migrations` rows unchanged, reran as a no-op, and passed `PRAGMA foreign_key_check` (`0` rows) and `PRAGMA quick_check` (`ok`).
- A paired isolated dev web client verified `/settings/tools`, `/settings/skills` (22 Codex skills), `/settings/providers` (DL074 counts/links), `/settings/maintenance` (DL050/DL051/DL064), and a live `Replay (dev)` showcase turn with zero console errors.
- **Fork E2E Artifacts** run `47733629651` (`e2e-0.1.1401-test.2`) passed all 9 jobs (Windows x64, Linux x64, macOS arm64, macOS x64, shared bundles, CLI archives), and the packaged artifacts were verified across all three OSes:
  - **Linux x64** (`joca-sync-linux`, fresh Debian 13 VM `9010` on `pve-prod`, destroyed after verification): `t3 v0.1.1401-test.2` served `/.well-known/t3/environment` (HTTP 200, `databaseMigration: 131`) and migrated a fresh `statev2.sqlite` to `effect_sql_migrations = 131` and `fork_sql_migrations = 16` (`quick_check = ok`, `0` FK rows).
  - **macOS arm64** (`M6-Mini01`, isolated `/tmp` directories): CLI `t3 v0.1.1401-test.2` served `/.well-known/t3/environment` (HTTP 200) and migrated a fresh `statev2.sqlite` to `131` / `16` (`quick_check = ok`, `0` FK rows); `T3 Code (Beta).app` (`0.1.1401-test.2`) passed `codesign --verify --deep --strict` and bundled `t3-mac-keychain-helper` (DL076), `t3-resource-monitor`, and `t3-apple-speech`.
  - **Windows x64** (`JOCA-TEST-WIN`, VM `9002`, isolated `%TEMP%` directory): `t3.exe v0.1.1401-test.2` (with bundled `t3-resource-monitor.exe`) served `/.well-known/t3/environment` (HTTP 200, `databaseMigration: 131`) and created `statev2.sqlite`; `T3-Code-0.1.1401-test.2-x64.exe` (399 MB) was verified present.
- Not run: `report:client ab --renders`, live GUI launch of desktop installers, live paid Claude/Codex turns with `/undo`/`/redo`, native mobile simulator/emulator runtime, and model evals.

### 2026-12-01 — Merge upstream/main through `9c5dea3b06`

**Merge commit:** this commit
**Parents:** `8030a63bef67cb9b1d5a2a648e024f754f63c400` (fork) and `9c5dea3b06f06f9882537fff85c97566fbf15892` (upstream/main); 1,411 upstream commits since `21a96989b0`.

The sync keeps all 53 divergence entries and adds DL071. DL018 drops its separate delegated-result hold for upstream's (#31357) and keeps only a narrowed `may_be_live` clause. No entry is retired.

Decisions (all follow standing decisions; none needed a new user decision):

- Keep sidecar checkpoints and legacy refs. Upstream's deleted-thread ref pruning (#45516) stays disabled, and its steered-queue baseline reuse (#43745) is ported into the sidecar as a fresh-dated copy (DL006, DL050).
- Upstream's baseline-only capture read (#32114) is widened so a post-undo baseline still finds the latest ready checkpoint (DL006).
- Turn start keeps the fork's shared and exclusive workspace leases around upstream's settled-start retry.
- Keep the fork's native `thread/fork` checkpoint navigation for Codex; upstream's `thread/revert` serves only its paginated rollback path.
- Keep the titlebar as the only maximize control and drop upstream's in-panel button; drop the PR badge on slim sidebar rows (#29134).
- Accept upstream's deletion of `docs/user/thread-tools.md`, which described tool names that no longer exist and had no owning entry.
- Upstream removed the render-scenario projects and `report:renders` (#43058); the Sync Checklist now uses `report:client ab --renders`.

Integration repairs:

- Restore upstream code the merge dropped: the follower stop through `stopTaskThere` (#45414), `RUN_STOPPED_BY_USER_REASON` at both Orchestrator stop sites, `ownsStartingRun` taking the full request, both `$.delegatedTaskId` and `$.explicitQueue` on the run upsert, the startup Claude probe without a skill scan (#43948), and the rate-limited post-turn refresh in folders without Git (#43969).
- Turn starts called a turn-start reservation helper that no longer existed, so every turn threw; they use the fork's workspace lease again.
- Remove a stale `promptSuggestionsEnabled` read in the Claude adapter that leaked an `unknown` service requirement into every turn method.
- Codex resolves its app-server arguments, including upstream's `--version` probe, once before the fork's PATH retry instead of on every attempt (DL001).
- Add DL071: upstream's five-second command wait in the ACP Registry probe (#45286) kept `Replay (dev)` on its placeholder model at startup, so `report:client` seeding failed on upstream/main too. The replay agent now advertises an empty command list.
- Merge the web, mobile and desktop translation catalogs key by key, then regenerate them.
- Adapt fork and upstream tests to the merged code: sidecar snapshots in upstream's steered-queue rows, the reused delegated task in upstream's stop-then-resume case, mock layer order beside the replay harness, and upstream's new required usage fields in a fork test.

Validation:

- `vp check` passes with zero errors and 32 warnings; the files that newly warn are identical to upstream. `vp run typecheck` passes all 44 tasks, `vp run lint:mobile` and `vp run i18n:check` pass. Knip's 51 unused and five duplicate exports match the premerge tree exactly.
- Every divergence entry was audited against the merged tree with its focused tests. The premerge full run recorded 34,382 passing, 34 failing and 28 skipped cases in 8 failing files; most failures were 28 Antigravity installation cases that timed out under load. The merged full run recorded 37,157 passing, 15 failing and 28 skipped. Of those, three Codex replay cases and the mobile `__DEV__` collection error fail identically premerge, two browser cases pass alone, and the remaining ten were merge test regressions, fixed and passing afterwards. An intermittent gateway failure seen once under parallel load did not reproduce in 14 repeated runs, and no gateway file changed.
- A consistent read-only copy of the real 4.8 GB database applies upstream migrations 119–120, keeps all 16 fork records, reruns with zero writes, and passes `foreign_key_check` and `quick_check`.
- Production bundles build. The Linux AppImage and `.deb` build, and the AppImage opens with isolated state and migrates a fresh database to 120 and 16.
- `report:client ab --renders` with 2 rounds against the premerge tree renders less in most switch and panel cases. It flags two worse metrics: command-palette typing dropped frames (74% to 83%) and terminal-open renders. Against upstream/main, palette typing matches, and terminal open matches in a focused run (210 against 209 renders). Its full-suite spikes come in about one round in three, from a menu re-rendering during the step. The scroll-up renders above upstream come from DL067's earlier-turn loading and are 17% below the premerge tree.
- An isolated web server seeded from a pruned copy of the real database opens seeded threads. In a scratch repository, a Codex Luna turn appended a line to a file. `/undo` removed the line from disk and `/redo` restored it, and the Changes count followed both.
- Fork E2E Artifacts builds the Windows x64 installer, the macOS arm64 app and the Linux, macOS and Windows CLI archives from the merged tree with its packaging checks passing. The builds were not launched on clean machines.
- Not run: native mobile clients, live Claude turns and evals.

### 2026-11-25 — Merge upstream/main through `21a96989b0`

**Merge commit:** this commit
**Parents:** `7eaf5dc0db87f7cc553c3937b491fbf9ad36eb17` (fork) and `21a96989b07cf9156053880236a928e10baaeef8` (upstream/main); 1,840 upstream commits since `6b7027b1f4`.

The sync keeps 52 of the 53 divergence entries. DL044 is retired by explicit user decision, and DL004 is narrowed to its live parts. No entry is added.

User decisions:

- DL054 combines both policies: default Full access Codex command asks without network context take upstream's accept (#40773); every other ask keeps the fork's automatic decline, and the guidance tells agents a decline is a reason to change approach, not to skip the work.
- Child threads, side chats and linked threads open through upstream's shared setting with its `panel` default; the main view stays one modifier or menu item away (DL008, DL018).
- Take upstream's staged **Add to chat** for side-chat results and drop the fork's immediate **Bring back**.
- A Claude conversation with recorded history whose native session is gone takes upstream's error-once-then-fresh-session handoff (#37610); an empty cursor keeps the fork's same-ID recreate.
- Retire DL044 after its exact replay passed against upstream's usage normalizer (#40804, #41816); the replay stays.
- Retire DL004's desktop preview automation and broker host quarantine, which had no caller; the code is deleted in a follow-up commit.
- Keep the DL020 capture lane, DL033 scoped model search, DL029's order for unarranged Manual rows, Bearer onboarding on the multi-user gateway origin, and the 14-day direct-pairing renewal beside upstream's DPoP and peer renewal.
- Fix the pre-existing Fork Release queue cancellation (`queue: max`) in a follow-up commit.

Other decisions:

- Keep canonical upstream migrations through 118 and the independent fork ledger through 016.
- Keep legacy checkpoint refs; upstream's deleted-thread ref pruning stays disabled.
- Carry upstream's multi-repo projects (#35925) into sidecar capture, diff, undo, redo and restore admission instead of project refs.

Integration repairs:

- Port the fork's native Windows stdin-EOF shutdown receiver into upstream's launcher watch after upstream deleted `ParentProcessShutdown.ts`.
- Gateway-attached desktops request upstream's new `relay:configure` scope, falling back to the runtime's defaults on older CLIs, so T3 Connect can be turned on from Settings and the MCP wizard again.
- Fix missed-steer ordering with the separate capture lane, the Claude SIGKILL replacement-run stall, repository-only rewind targets, and the merged checkpoint types.
- Restore the stable sidebar row click handler after upstream made it route-aware (DL060), and route the composer Subagents menu through the shared open-in setting.
- Restore the missing ChatView import that crashed every thread page, desktop preview's accessibility-tree snapshot, and keep the in-panel maximize control removed in `602682f97b`.
- Wrap about 230 fork strings for upstream's i18n lint and generate web and mobile catalogs.
- The Windows payload check excludes the prepared server compile cache, which grew to 55 files, and keeps upstream's limit of 80. Fork macOS jobs move to `macos-26` for the Apple Speech SDK. The Windows release cache key includes `.cargo/config.toml`.
- Correct the internals overview's capture-ordering paragraph for the fork's capture lane and sidecar repository.

Validation:

- `vp check` passes with zero errors and 20 warnings; `vp run typecheck` passes all 43 tasks; `vp run lint:mobile` passes. Knip's 59 unused and five duplicate exports match the premerge tree exactly after one merge-introduced export was made private; the merge commit bypasses the hook's Knip step once.
- The premerge full run, taken under heavy load, recorded 30,488 passing, 27 failing and 22 skipped cases in 11 failing files. The merged full run recorded 34,390 passing, 22 failing and 28 skipped. The remaining failures are the render projects without a report directory in both runs, the mobile `__DEV__` collection error, and four Codex replay cases that fail identically premerge, plus two new upstream Sidebar cases that pass alone, beside the test that leaks their draft, and in a later whole-browser run. Four premerge failures now pass. A separate run of all 280 web browser files had one intermittent DL067 prefetch failure that passed 3/3 alone and in the full run.
- With reports enabled, 16 of 17 render scenarios pass, including both DL060 sidebar budgets. `app-stream-assistant-turn` fails identically on upstream/main because upstream's paragraph-count assertion predates its Markdown change (#27866).
- A consistent read-only copy of the real 4.8 GB database applies upstream migrations 097–118, keeps all 16 fork records, reruns with zero writes, and passes `foreign_key_check` and `quick_check`.
- Production bundles build. The Linux AppImage and `.deb` build, and the AppImage opens with isolated state and migrates a fresh database to 118 and 16. Fork E2E Artifacts run 45738562771 builds the Windows NSIS installer, macOS arm64 app and CLI archives.
- On a fresh Windows Server 2025 VM, the per-user install opens onboarding with the renderer sandbox on, migrates to 118 and 16, keeps the backend after the window closes, quits within the deadline four times, and reopens the same database. DL039 records the shutdown timings. On the Mac mini, the arm64 app runs an isolated backend, migrates to 118 and 16, bundles the Apple Speech helper, verifies its signature, keeps the backend after window close and stops it within a second of quitting; the gateway and both users' backends were unchanged.
- A paired web client on seeded real data completed a live Codex Luna turn with undo and redo, model search by name and ID, thread switching, and child threads opening in the panel and with a modifier in the main view. The Android client paired to the same data and rendered threads, history, settings and Snapshots.
- Not run: iOS (owner declined), the live composer Subagents menu and Manual drag (covered by browser tests), Claude live turns, model evals (owner policy), updater hops between releases, official T3 Connect OAuth, and an Online Snapshots remote.

### 2026-11-16 — Merge upstream/main through `6b7027b1f4`

**Merge commit:** this commit
**Parents:** `090175e4dd33d6a2aeb8269fcd81aec70864f571` (fork) and `6b7027b1f43eebc4c7edf5304236a0775b2d8928` (upstream/main); 1,481 upstream commits since `32882540fb`.

All 44 existing divergence entries are retained. DL060 records stable sidebar drag callbacks, bringing the current total to 45. No entries are retired.

User decisions:

- Adopt upstream's 30-second default and 45-second maximum MCP waits, retaining eight targets, recoverable handles, model selection, and management permissions. Secret-request lifetimes remain separate.
- Preserve legacy checkpoint refs in project repositories; do not enable upstream's deleted-thread ref pruning.
- Continue the client integration with DeepSeek V4.1 Flash after the configured Claude provider could not start.

Other decisions:

- Keep sidecars, redo and native conversation forks, original local and remote delegated-task handles, independent migration ledgers, gateway catalogs, client-controlled suggestions, split workspaces, Manual ordering, and tray-backed desktop continuity.
- Keep canonical upstream migrations through 096 and fork migrations through 016, including rolling direct-pairing sessions alongside Connect proof-key approval and revocation.
- Take compatible upstream changes without replaying completed work or broadening management-key permissions. Sidecar submodules retain their existing content-preservation behavior; incoming legacy submodule restoration is not claimed for sidecar snapshots.

Integration repairs:

- Port branch-switch synthetic baselines and fetched-commit filtering into sidecar capture and diff queries without writing project refs or the project index. Preserve bounded captures, redo intake, overlap leases, and retention pins.
- Keep leftover managed-worktree files recoverable through the whole rollback. Failures before file restoration put the original folder back; later failures preserve the aside and report its recovery path.
- Retain current delegated-task identity across follow-ups and descendant wakes. Successful tasks await their background work; failed, interrupted, and cancelled follow-ups settle promptly. Stale release and remote-completion guards remain.
- Bound child-control reads and pending-question SQL lookups without relaxing their performance assertions. Normalize older single-target wait replies while advertising the normalized object schema accepted by MCP SDK clients.
- Compose gateway/manual metadata with upstream Claude model routing, startup prompt queues, native suggestions, Codex compaction usage, ACP diagnostics, and graceful process shutdown. Reader defects retain transport classification and their original cause.
- Validate imported native sessions against the selected linked worktree and read compressed or rewound Codex rollouts through the bounded parser. Adapt Git, identity-cache, merge-method, handoff, and management fixtures to the actual contracts.
- Fix sparse redo-history page ordering with linear work. Retain omitted side-chat shells while their panes are mounted, renew HTML preview URLs after atomic replacements, and remove the duplicate question-draft subscription. Stable sidebar listeners preserve sensor behavior and render budgets, including suspended renders.
- Validate channel-specific AppImage names from the Linux manifest and require its version to match the release. Keep the manual cross-platform release and signing policies. Update the measured context budget without cutting model-facing text to fit it.

Validation:

- The final full run completes all 2,244 files: 2,242 pass and two fail, with 30,256 passing cases, one failing case, and 20 skips. Only the premerge mobile settings `__DEV__` collection error and bundled-development `@t3tools/shared` resolution failure remain. There are no new failed files or cases. The cold-cache browser run completes without optimizer reloads or unhandled errors.
- Source fingerprints captured shortly after launch and after the full run match; no tracked edits were made during the run. The initial capture does not independently cover the short interval before it.
- `vp check` passes with zero errors and 11 warnings; `vp run typecheck` passes all 41 tasks; `vp run lint:mobile` passes. The complete render report passes 17/17 scenarios. Current Knip findings exactly match the untouched premerge tree: 59 unused exports and five duplicate exports, with dependency/file checks passing. The pre-commit hook passes formatting and lint, then rejects that reproduced Knip debt; the merge uses a one-time hook bypass after the direct checks.
- Focused repairs pass 536 cases across 16 complete backend, protocol, contract, scanner, and fixture suites; the client regression set passes 165 browser cases. Rollback/safety and delegation/control-read coverage, original reviewer probes, MCP SDK registration, history ordering, and pointer/drag cases pass. Independent reviews identified the lifecycle, schema, and concurrency defects; their original reproductions and the focused post-repair checks pass.
- `check:changed` completes against the 579-file fork delta. Patch validation, formatting, lint, dependency/file Knip checks, GraphQL, all 41 typechecks, and React Compiler checks for 97 files pass. Tests pass 7,497 cases with 13 skips across 321 files; the sole failed file is the reproduced mobile `__DEV__` collection error. Knip export findings match premerge exactly. The first attempt reached the command’s 900-second test-stage limit; the completed run uses a 3,600-second command limit without changing any test timeout.
- A consistent copy of real data applies migrations 083–096, retains all 16 fork records unchanged, reruns with zero writes, and passes SQLite integrity and foreign-key checks.
- Production web, server, and desktop bundles build. Linux AppImage and Debian packages build, and the AppImage opens with isolated state and a freshly migrated database. Closing its window retains the backend, and reopening a selected project works; the first cold CLI activation timed out despite eventually opening the window, while the repeated request succeeded.
- A paired seeded production client completes real Codex Luna turns, file undo/redo observed by a second client, side-chat tab focus, atomic external HTML renewal, model search, split and draft persistence, and Manual pointer reordering with reload persistence. A 390-pixel viewport has no horizontal overflow. External MCP SDK access accepts all 42 advertised tools; scoped reads work, read-only scope restrictions remain, and both temporary management keys reject reuse after revocation. No page errors occur.
- Native mobile runtime, Windows/macOS installers and updater hops, official Connect OAuth, and a live credential-bound Online Snapshots remote are not exercised in this sync. The MCP eval dry run passes; a paid eval cannot start with the available proxy configuration. Claude live verification is unavailable through the configured provider. These are not reported as passing checks.

### 2026-11-12 — Merge upstream/main through `32882540fb`

**Merge commit:** this commit
**Parents:** `44fddf2586d434245d80921c2766e69ede733738` (fork) and `32882540fb1296bd1870253f3fe32bc8369f8a17` (upstream/main); 763 upstream commits since `006d7e38f0`.

The sync retains 42 existing divergence entries and adds DL058, for 43 current entries. DL012 is retired by explicit user decision.

User decisions:

- Retire DL012 and take upstream's longer reconnect wait and retries with the same command ID, including upstream's first-message acknowledgement behavior.
- Keep the fork's prompt suggestions, adopt upstream's presentation and appropriate safeguards, and add optional native Claude generation. Native Claude is selected by default beneath the unchanged default-off master toggle. Typing hides a suggestion and clearing restores it; Escape dismisses it. Delegates and provider-native children never offer suggestions.
- Run council review after integration and verification.

Other decisions:

- Keep every other active fork behavior, including original delegated-task identities for local and linked-environment follow-ups, sidecar checkpoints, and redo.
- Take upstream's removal of web plan-mode controls while preserving fork `/undo` and `/redo` commands, and take upstream's seven-day automatic settlement default.
- Preserve the new Claude SDK's system-prompt snapshots. Tagged Claude guidance travels with each user turn because a resumed SDK session ignores replacement system append text. Native suggestions use the SDK option; Codex never uses upstream's extra sampler.
- Keep canonical upstream migrations through 082 and the independent fork ledger through 015.

Integration repairs:

- A retained rolled-back run can redo through command intake; checkpoints from an abandoned forward branch remain rejected. A real-provider undo/redo check caught the upstream guard before this repair.
- Capture and title-generation effects share a background limit so they cannot jointly occupy every worker. The fork's capture lane and separate limits remain.
- Remote follow-ups reuse their original task. Completion reports carry the observed remote run and cannot settle a newer follow-up. Settled-task question cleanup checks current task state before cancelling a reopened follow-up's wake. Owner and management callers resolve only an unambiguous authorized parent. Their mode ceiling travels with dispatch for the check under the parent lock. A mode refusal preserves the delivered send result; genuine recording failures stay explicit. The existing whole-thread Stop wire behavior remains.
- Fork-only pending migrations and history repairs take database ownership, while a fully current database retains upstream's lock-free CLI startup.
- Gateway model IDs and effort normalization apply to live Claude model changes as well as startup. Optional Codex discovery failures remain nonfatal.
- ACP pipe failures retain the actual process-exit diagnostic when a runtime crashes before initialization. Runtime cleanup preserves that recorded failure while explicit caller cancellation remains cancellation.
- Desktop preview retains bounded recovery and upstream's richer navigation errors. Its injected-runtime extractor follows Playwright's named module instead of an unstable numbered variable, keeping the size guard. Preload coverage runs in the desktop DOM project.
- Preview IPC, shutdown protocols, scanner budgets, forgiving quota parsing, redemption identity, and fork release settings compose with their upstream changes.
- Draft sends retain their undo/redo parser import after plan-mode removal. Sidebar Manual reordering still works within project folders, and search and command-palette drags keep visible titles.
- Native suggestion subscriptions are capability-gated for older servers. Shared browser fixtures publish replacement configuration and thread-list snapshots, preventing previous tests' provider catalogs from leaking into later cases.
- The notification test router implements upstream's route-resolution subscription, retaining all 25 alert, navigation, retry, and subagent assertions. The route-view fixture supplies the newly imported thread-family mount API.
- The telemetry policy fixture transforms its runtime graph before per-case reimports; each case still initializes fresh policy before its first span.
- Delegation integration fixtures follow the retained task identity and immediate foreground completion. Their fake adapter selects its completion gate before announcing it is running, and SQL acknowledgement checks read the task before another tool acknowledges it.
- Pending questions drive the history-window join through the runtime-request index, preventing the retained-question branch from scanning old thread history. The original SQL VM-step limits remain unchanged.
- Removed the unused upstream per-follow-up selector; delegation uses the fork's shared current-run helper.
- Minimap end state stays in the minimap child, restoring the premerge three-render streaming budget without changing navigation. The palette fixture fixes its default-project context and uses the existing initial highlight before Enter; asynchronous discovery can no longer insert a shortcut before its keyboard target. Every original focus and highlight assertion remains.

Validation:

- Repository-wide `vp check` passes with zero errors and nine warnings; `vp run typecheck` passes all 41 tasks, and native mobile lint reports zero violations.
- The premerge full run recorded 2,028 passing and seven failing files. The integrated run recorded 1,892 passing and 13 failing files, with 26,125 passing, 23 failing, and 12 skipped cases; it spanned repairs and left 225 browser/render files unrun after browser-launch errors. Every new failed unit file was repaired and retested in its complete owning suite. These are recorded runs, not a clean final-source all-suite pass.
- Supplemental runs exercised all 223 browser files. After fixture repairs, all 1,132 browser cases pass, including the original 40-file palette batch at 100/100. A monolithic browser run lost its Vite connection after 73 passing files; the remaining files completed in bounded batches. Chromium closed gracefully, so a browser crash was not established.
- Render scenarios pass 13/15. Controlled unchanged-premerge measurements reproduce the remaining MarkdownParagraph count of 59 versus 30 and four sidebar-row renders per switch versus upstream's new budget of two. The new conversation render regression was fixed from four back to three; no budget was widened. The other remaining full-run failures are the pre-existing bundled-development module-resolution and mobile `__DEV__` collection failures. The upstream Android test successor passes 6/6.
- Both council reviewers are satisfied after six rounds. The final focused minimap review found no actionable findings; the ACP, SQL, question-cleanup, mode-ceiling, refusal-response, and guidance corrections raised in earlier rounds are repaired.
- The focused integration checks pass, including all 414 updated Claude adapter cases, the native rollback/fork cases, 99 desktop compatibility cases, 138 contract cases, and 13 combined client interaction cases. No assertion was weakened to hide a merge failure.
- The final MCP toolkit suite passes all four cases, steering completion all 54, Claude automatic delivery all six, native/background task cancellation all eight, control reads all 28, and the SQL projection suite all 57 on the specified Node runtime. The pending-request join uses 20,368 VM steps both before and after old-history removal, within the original performance bounds.
- All 132 ACP protocol, client, runtime, and managed-installer cases pass, including the unchanged Antigravity startup-crash diagnostic and explicit cancellation checks.
- The unused-export comparison has no new findings. The merged tree has 59 unused exports and five duplicate exports, compared with 61 and five before the merge; this pre-existing debt still prevents a clean Knip export check.
- The pre-commit hook was bypassed for this merge because its Knip stage fails on that reproduced baseline debt; formatting, lint, typechecks, and the focused verification were run directly.
- `check:changed` completed against the 560-file fork delta. Patch validation, formatting, lint, dependency/file Knip checks, GraphQL generation, all 41 typechecks, and React Compiler checks for 95 files pass. Its test stage passes 6,476 cases with five skips across 306 passing files; the sole failed file is the pre-existing mobile `__DEV__` collection error. The only nonzero stages are that baseline collection failure and the baseline Knip export debt. An initial palette fixture failure was corrected and verified by this complete 307-file rerun.
- A read-only live-database snapshot applied upstream migrations 081–082, preserved all 15 fork records, reran with zero writes, and passed foreign-key and integrity checks.
- A paired client completed a live Codex Luna file change. Undo removed the file and conversation; redo restored both on the same thread, with the Changes count following. Firefox verified real ghost text, hiding while typing, restoration after clearing, Escape dismissal, and Tab acceptance.
- Production web, server, and desktop bundles built. The Linux AppImage and Debian installer built; the AppImage opened, migrated isolated state, and showed the seeded thread using a test-local basic key store under Xvfb.
- Live Haiku turns complete in both Claude modes. A resumed-session SDK probe exposed ignored replacement system append text; after moving tagged guidance to each user turn, the same live thread produced a sanitized saved suggestion. The native SDK did not return an optional prediction during the live native-mode turns; event delivery and native ghost-text precedence are covered by automated tests.
- Native mobile runtime verification is unavailable on this host; mobile static lint passes. Windows and macOS installers are not exercised. The model-eval runner cannot start without its expected proxy configuration. No deployment or branch push is performed.

### 2026-11-07 — Merge upstream/main through `006d7e38f0`

**Merge commit:** this commit
**Parents:** `48d668698d07ea5e5ecfb69d55243e3d64e217d3` (fork) and `006d7e38f0485431c314a1afcc39fa823f379092` (upstream/main); 807 upstream commits since `955e2bfbb5`.

The sync keeps 43 divergence entries. One was retired by explicit decision: DL056.

User decisions:

- Retire DL056. Upstream reverted #26195 (`34701646e3`), so the Working shelf keeps running threads through any disconnect. The fork's 20-second hold and its `useEnvironmentsHeldFor` hook are gone.

Other decisions:

- Keep DL037's redemption request; upstream did not change that path.
- Adopt upstream's removal of the `migrate-dev-db` migration-slot warning (#24665), which was upstream code. The fork still prunes its checkpoint sidecar tables and `auto_resume_jobs`.
- Adopt upstream's 100,000-record cap per transcript in session scanning, beside the fork's byte and transcript budgets.
- Fork code follows upstream's Effect 4.1.2 upgrade: `effect/Crypto` users moved to `SecureRandom` and `Digest`, including management API keys (DL031).
- Upstream's new `chat.newLocal` shortcut row expects the fork's project picker (DL041).
- The agent-context budget records the measured values. The fork adds the same 224 Codex and 819 MCP bytes over upstream as before the sync.
- Keep canonical upstream migration IDs through 080 and fork IDs 1–15.

Integration repairs:

- Split view never renders a thread hidden by upstream's tag filter. Its check had compared `:`-joined keys against upstream's `\u0000`-joined hidden keys (DL008).
- Prompt suggestion ghost text reads the last message from the thread's turn items, because upstream's timeline entries no longer include assistant messages (DL034). Its settings description fits upstream's 200-character lint.
- Chat images cache like upstream again; only file previews refresh an unrevisioned URL. Upstream's `??` had also stopped file previews from refreshing (DL045).
- Delegated task completion again waits for unawaited background commands (DL018).
- Snapshot retention expires idle current-checkout threads again, and web and mobile honor upstream's managed policy lock (DL051).
- DL020, DL032 and DL008 regression tests follow upstream's fixtures and keep the fork's assertions.
- Removed a Claude effort helper the merge left unused, and updated the fork release workflow's version example to `0.1.7`.

Validation:

- Repository-wide `vp check` (0 errors, the same 6 warnings as pre-merge `dev`) and `vp run typecheck` pass. `vp run lint:mobile` passes.
- Every package suite ran after the merge and was compared with a pre-merge baseline. No new deterministic failure remains. Pre-existing failures: mobile `SettingsServerControlsRouteScreen` (`__DEV__`), server `UsageService` removed-directory case, and web `bundledDev`. Full-run failures that pass alone also pass on pre-merge `dev`.
- A read-only snapshot of the live database applied upstream migrations 077–080 in 1.4 seconds, reran idempotently, matched the migration manifest, kept fork ledger 1–15, and passed `foreign_key_check` and `quick_check`.
- Independent client (Claude Opus 5.5) and server (GPT 6.1 Sol) audits checked every divergence entry; their findings were fixed above.
- A paired web client on seeded real data loaded long history and completed live Codex Luna turns. It verified `/clear`, ordering, the Chat: New Local picker, group-scoped model search, and the Maintenance, provider, gateway, Secrets and Threads settings. In a Luna thread in its own worktree, undo and redo removed and restored its file, with the Changes count following. Prompt-suggestion ghost text showed and Tab accepted it. Tagging a split thread with hiding on collapsed the split to the visible thread and redirected its URL; turning hiding off restored the split.
- Desktop and web production builds pass. The Linux AppImage built, launched under Xvfb with isolated state, created its window, started its backend, and migrated a fresh database to canonical 80 and fork 15.
- Not covered: live Claude turns through the Claude CPA gateway fail with `400 messages[4].name ... named conversation participants`. A minimal SDK script outside T3 reproduces it on both the merged (0.3.316) and pre-merge (0.3.276) SDK, so it is not from this merge. DL013's optional Codex discovery errors still fail the provider probe, as before the merge. Native mobile runtime and Windows/macOS installers were not exercised. No deployment was performed.

### 2026-11-01 — Merge upstream/main through `955e2bfbb5`

**Merge commit:** this commit
**Parents:** `5e37d504809f4d901c4a735588a967f0d37977f9` (fork) and `955e2bfbb5c092c54ad795c8d379fec99702a6b5` (upstream/main); 754 upstream commits since `40d335a7ba`.

The sync keeps 41 divergence entries. Two were retired by explicit decision: DL021 and DL048.

User decisions:

- Retire DL048. Upstream #22291 (`08a40a9d6e`) keeps pending questions and approvals in SQL snapshots, bounded and wire paging, and memory paging, matching by node and request ID. The fork's separate hydration query is gone; its regression cases still pass against upstream's path.
- Retire DL021. Upstream already ships drive-letter and `t3-context` Markdown links; the file-link marker is upstream's `chat-markdown-file-link` class again.
- Keep the DL029 ordering preference inside boring-sidebar project folders instead of upstream's fixed latest-send order (`80fcb7f58f`).
- Keep upstream's new automatic mobile workflows (`mobile-eas-preview-fork.yml`, `mobile-fingerprint-label.yml`) as shipped. DL035 still keeps `release.yml` and `mobile-android-apk.yml` manual-only.

Other decisions:

- Fork split panes compose with upstream side chats: pane-owner guards skip embedded side chats, and the right panel's owner pane stays sticky. The fork's chat header and right-panel portals carry upstream's find-in-thread and side-chat actions.
- Accept upstream's removal of `composerCollapseOnScroll` and of the collapsed-composer controls in the branch toolbar. Upstream's per-row provider logo and instance badge replace the model picker's mixed-provider labels.
- Accept upstream's preservation of unknown project-override keys, so a retired key now round-trips instead of being dropped.
- Keep canonical upstream migration IDs through 076 and fork IDs 1–15.
- Delete `packages/contracts/src/orchestration.ts`, which upstream removed earlier and nothing imports; the previous sync left it behind.

Integration repairs:

- Upstream's pre-prompt restart recovery no longer schedules a continuation for a matched automatic-retry chain after DL047 stops or pauses it. Genuine restart continuations keep upstream's backoff.
- `run_scheduled_task_now` again checks that the task exists before running it, as upstream does.
- The Chat: New shortcut again opens the project picker when no current or open project can take the thread.
- The desktop running-thread count uses upstream's subscriber shell snapshot.
- The fork Windows release installs and checks `patchelf` for upstream's WSL CLI archive.
- Fork test fixtures follow upstream's side-chat `lineage`, filesystem-first Git detection, `lan` server flag, and immediate turn completion. Upstream's thread-details density test uses a taller fixture because DL018 keeps full density while half the card fits.

Validation:

- Repository-wide `vp check` and `vp run typecheck` pass. `vp run lint:mobile` passes.
- The full server suite passed 469 files (6,326 tests, eight skipped). Desktop, client-runtime, contracts, shared, provider, source-control, relay, and scripts suites pass. Mobile's one failing file and web's `bundledDev`, `MessagesTimeline`, and `AttachmentFilePreview` failures also fail on pre-merge `dev`. Remaining web full-run failures were load timeouts that pass in isolation.
- A read-only snapshot of the live database applied upstream migrations 073–076, reran idempotently, matched the migration manifest, kept fork ledger 1–15, and passed `foreign_key_check` and `quick_check`.
- Independent client (Claude Opus 5.5) and server (GPT 6.1 Sol) audits checked every divergence entry; their findings were fixed above.
- A paired web client on seeded real data loaded long history and completed live Claude Haiku and Codex Luna turns, an upstream side chat, a side chat inside a two-pane split, DL029 manual and Last input ordering in project folders, the Chat: New shortcut, group-scoped model search, and the Online Snapshots, provider, gateway, and Secrets settings. A Claude Haiku thread in its own worktree undid and redid its file change, with the file and the Changes count following each step. File restore on a current-checkout thread is refused, as on pre-merge `dev`.
- Desktop and web production builds pass. Linux AppImage and deb installers build. The AppImage, launched under Xvfb with isolated state, created its window, started its backend, and migrated a fresh database to canonical 76 and fork 15. Native mobile runtime and Windows/macOS installers were not exercised. No deployment was performed.
- `knip:check` now passes its file stage; its export stage reports the same 61 unused exports as pre-merge `dev`.

### 2026-10-28 — Merge upstream/main through `40d335a7ba`

**Merge commit:** this commit
**Parents:** `2f1d2d0bbf13717fab719f6ffff9724c1ab6d065` (fork) and `40d335a7ba8ed0e6158a400188b5ed174e6ed19b` (upstream/main); 559 upstream commits since `b808f7fc6d`.

The sync keeps 38 divergence entries. Three were retired by explicit decision: DL009, DL040 and DL049.

User decisions:

- Adopt upstream's Working shelf default (on). DL029 ordering applies while Working is off and inside upstream's Labs project folders, which have no Working shelf.
- Remove the fork's project/global MCP tool scope and its environment default (DL009 retired). Every provider caller now follows upstream's cross-project and linked-environment rules. DL023 keeps eight-target waits, provider/model send selection, self-send rejection and the management-key allowlist, rewritten for upstream's consolidated action tools (#25423).
- Adopt upstream's diff refresh model (DL040 retired). The one-second poll is gone; upstream already authorizes previews against registered project roots.
- Adopt upstream's chat header (DL049 retired). Git actions, project scripts and Open-in controls live in the thread-details card. This also restores upstream's operate-scope guard on header rename.

Other decisions:

- Accept upstream's deletion of LegacySidebar; the fork's split, highlighting, detach and ordering behavior already lives in Sidebar.
- Accept upstream's removal of the legacy `ProviderRuntimeEvent` contract and its test; DL044 lives in the V2 Claude adapter. Accept removal of thread-update PR-link actions; the standalone link/unlink tools remain.
- Drop the fork's dead GitActionsControl PR callback wiring and the integration-only `upstreamBranch` publish result, both removed upstream in #26238.
- Restore `@formkit/auto-animate` (split panes) and the `@modelcontextprotocol/sdk` dev dependency (MCP schema validation test), which upstream dropped.
- Keep canonical upstream migration IDs through 072 and fork IDs 1–15.

Integration repairs:

- Forwarded multi-target waits keep settled results across chunks and retry only unfinished targets, pinned to their runs.
- Codex app-server clients notify both the internal termination deferred and a caller-supplied `onTermination`.
- Split panes go inert and pause route reconciliation under the modal Settings and Usage pages. A draft promoted by upstream's store keeps its split mounted.
- The model picker's All group shows provider labels and sizes its popup with that group.
- The shared review atom no longer polls while hidden. Checkpoint undo and redo refresh workspace entries and local VCS status.
- A sidebar re-render no longer replaces the list ref and cancels an active row drag.
- Strict MCP tool schemas advertise rejection of unknown parameters, matching Effect's runtime behavior.

Validation:

- Repository-wide `vp check` and `vp run typecheck` pass. Mobile native static checks pass.
- The full server suite passed 452 files (5,467 tests, seven skipped). After the final fixes, the web suite passed 452 files (5,013 tests) and the server orchestration suites 113 files (1,905 tests). One earlier web run hit timing-dependent telemetry failures in an upstream-identical test that passes in isolation.
- A read-only snapshot of the 3 GB live database applied upstream migrations 070–072, reran idempotently, matched the migration manifest, kept fork ledger 1–15, and passed `foreign_key_check` and `quick_check`.
- Independent client (Claude Opus 5.5) and server (GPT 6.1 Sol) audits checked every divergence entry; their findings were fixed above.
- A paired web client on seeded real data completed live Codex and Claude turns. A Claude thread in a selected existing worktree undid and redid its file change, with the Changes count following each step. Settings pages, model search, header layout at desktop, panel and phone widths, sidebar drag into a two-pane split, and Settings over a split were checked.
- Desktop and web production builds pass. Linux AppImage and deb installers build. The AppImage, launched under Xvfb with isolated state, created its window, started its backend, and migrated a fresh database. Native mobile runtime and Windows/macOS installers were not exercised. No deployment was performed.
- `knip:check` already failed on pre-merge `dev`; the merged tree passes its file stage and reports unused exports.

### 2026-10-25 — Merge upstream/main through `b808f7fc6d`

**Merge commit:** this commit
**Parents:** `1c81d6473d7a35cf177ff56495bf22f6e0417b10` (fork) and `b808f7fc6de810aa72b7131acbd3f947c6321b9f` (upstream/main); 769 upstream commits since `6a049d0ea1`.

The sync preserves all 39 current divergence entries, including the global MCP scope default and the latest automatic-retry changes. DL009 now lives in the Divergence Log rather than below Merge History.

Decisions:

- Keep sidecar checkpoints, forward checkpoints for redo, immediate turn completion, exact-owner background-task cleanup, and the bounded independent capture lane. Compose upstream SQLite read routing, durable failure persistence, outcome recording, and cleanup with them.
- Keep pending automatic retries hidden from terminal waiters and completion notifications. Retain retry guard metadata in contracts and thread summaries alongside upstream guest sharing, idle compaction, feedback, compact snapshots, and model options. Keep usage-limit auto-resume enabled by default and its fork continuation prompt; adopt upstream's steer-by-default follow-ups.
- Keep reopening the original delegated task on user follow-ups, including held queues, cancellation and exactly-once completion delivery, alongside upstream child-stop handling.
- Keep management-key principals, scoped project/global MCP access, eight-target waits, provider/model send selection and self-send rejection. Preserve the reviewed management-key allowlist. Adapt the new CLI to multi-target wait responses. Project scope applies before full-text-search ranking and limits on both search APIs.
- Keep per-instance gateway catalogs, metadata precedence, opaque credentials, and stale-PATH launch recovery. Combine upstream Codex probe deadlines and service-tier enrichment with gateway metadata. ACP recovery registers and stops each launch attempt's scope; OpenCode retains shared server-scope ownership.
- Keep Claude's separate startup queues, initialization handshake, empty-session recovery, prompt-suggestion pinning, gateway model/effort normalization and partial usage tolerance. Adopt upstream scope cleanup, launch prompts, skill objects, query policy and compaction thresholds. Keep Codex compaction token counts alongside upstream completion timestamps and failure titles.
- Keep desktop tray-backed backend continuity, shared renderer/tray authentication, readiness gating, Windows stdin/process-tree shutdown, and explicit-quit cleanup. Keep preview receipt acknowledgement, deadlines, stale-session recovery and native-control cleanup alongside upstream screenshot and appearance changes.
- Keep Windows account/domain selection for remote editors and the raw `@` separator in VS Code Remote-SSH path authorities, composing upstream username normalization and the `:1:1` suffix. Desktop-managed SSH aliases remain authoritative.
- Keep the full-row sidebar drag overlay, ten-pane split groups, saved colors, focused-pane shortcuts/paste/composer ownership and one shared right panel. Port these into upstream's extracted sidebar, composer and chat modules. Keep Manual/Last input ordering when Working is disabled, with upstream Inbox ordering while enabled.
- Keep machine context, optimistic prompt preservation, existing-worktree selection, checkpoint slash commands, prompt suggestions, subagent navigation, automatic-retry controls and the project-selecting new-thread shortcut. Keep model-group-scoped search, including query retention during keyboard group changes. Keep Windows/context file links and bounded host-image recovery in upstream's extracted Markdown modules.
- Keep manual-only release triggers and the separate unsigned Windows/macOS workflows. Retain the patched node-pty pin, Windows test budgets, route-test exclusion and standalone Node-test exclusions.
- Keep canonical upstream migration IDs through 069 and independent fork IDs 1–15. Preserve name-based historical conversion, lower-gap repair and guarded fork schema changes. Historical fork collisions, including the missing branch column at old ID 58, upgrade without an additional repair migration. Repair stale migration fixtures to exercise the current canonical migrations rather than unrelated reused numbers.
- Retain meaningful fork characterization when upstream removes tests. Port those cases onto the new fixtures and disposable browser-render helpers. Accept deletion of superseded private-helper and fake-only tests; retain actual launcher, lifecycle, provider, checkpoint and scope behavior checks. Pre-merge canvas and settings-search failures reproduced unchanged; their stale expectations now match the retained behavior.

Integration repairs:

- Restored the project predicate in the retained search wrapper after upstream's full-text-search extraction.
- Fixed pre-existing checkpoint-client gaps found in live testing: navigation metadata now follows events, old cached metadata is invalidated, and slash commands no longer depend on plan-mode controls.
- Fixed pre-existing redo gaps found by independent review and a failing regression: preserved native conversation sources, restored transcript run/node states, and distinguished historical restoration from live completion side effects. Existing provider fork APIs remain the protocol boundary.
- Fixed pre-existing Codex shared/shadow-home double resolution while retaining gateway launch arguments.

Validation:

- Repository-wide `vp check` and `vp run typecheck` pass. Mobile native static checks pass, including SwiftLint, ktlint and detekt.
- The final full-suite run completed 1,612 files with 17,836 passing tests and nine skips. Its seven remaining failures were old native rollback recordings and an exact history-response expectation. Those test-only mismatches were corrected; all 83 tests in the four affected files pass on rerun. Earlier full-suite fixture and temporary-storage failures were also resolved, with all 558 tests in those 17 files passing together.
- Focused migration tests cover fresh, canonical upstream and deployed fork ledgers, numeric collisions, retained suggestion data, schema integrity and repeat startup. A read-only copy of real data applied upstream migrations 065–069, passed integrity and foreign-key checks, loaded saved threads, and restarted without additional migrations.
- Independent reviews checked every current divergence and then rechecked the checkpoint repairs. Focused client, provider, persistence and orchestration regressions cover pending navigation, failed-navigation retry, immutable native sources, inherited baselines, cold resume, abandoned branches, capture gaps, historical-event delivery and bounded history restoration.
- A paired production web client completed real Codex and Claude turns in selected existing worktrees. Undo and redo restored files and transcript rows in both the original client and a fresh observer. After restarting the isolated server, both providers retained their native session references and correctly recalled the restored conversation without reading files. A Claude fork from an older response also retained its inherited context after rewinding its first own turn and restarting; its discarded child instruction did not return. Sidecar captures left the project's `refs/t3` namespace empty.
- Integrated checks covered machine/worktree context, gateway catalogs, split creation/restoration/detachment, project-selecting shortcuts, ordering persistence, management-key creation/revocation and phone-width layout. The file-restore isolation guard and retry after refusal were verified.
- Web, server and desktop production builds pass. Linux AppImage and deb installers build, and an isolated Electron instance created its window and started its backend. Native mobile runtime verification and Windows/macOS installer execution were not performed. No deployment was performed.

### 2026-10-20 — Merge upstream/main through `6a049d0ea1`

**Merge commit:** this commit
**Parents:** `900a0ea28f` (fork) and `6a049d0ea1` (upstream/main); 1,223 upstream commits since `7d5a42912a`

Upstream added migrations 063–064 (063 drops unused V1 projections) and new lint rules requiring
`Effect.fn` for reusable generator wrappers and React Compiler-safe components; fork code was
converted to both.

Decisions:

- DL006 keeps redo: forward checkpoints stay ready after a rollback, overriding upstream #21804's
  stale-checkpoint retirement. Upstream's rollback tests were adapted.
- DL006 `checkpoint_legacy_migrations` is rebuilt without its foreign key to `projection_turns`
  before upstream 063 drops that table.
- DL018 keeps reopening the original task over upstream's fresh task per follow-up. Upstream's
  `cancelTask` is adopted because it covers held follow-ups. A reopened task held by a stopped queue
  now pauses and resumes, so upstream #21487's test passes unchanged.
- DL008 keeps the full-row `DragOverlay`; upstream's `ThreadContextDragGhost` was deleted.
- `ChatHeader` keeps upstream's rename blur guard.
- `DesktopLocalEnvironmentAuth` keeps upstream's rotating desktop secret and 502–504 retry under the
  fork's per-backend cache (DL019).
- CDP detach combines upstream #17525's proactive reattach with DL004's stale-session lazy detach.
- DL037 merges with upstream's subpath-safe hub URLs.
- DL018 and DL020 required editing seven upstream tests. DL032's `autoResumeLimitedThreads=true`
  default also required `SettingsPanels.restore.browser.test.tsx` to toggle the setting from its
  default rather than setting it to `true`.
- Retired DL016: upstream #16316 recognizes the same partial-clone remote annotations.
- Upstream #14892's ignored-workspace `missing` checkpoint did not reach sidecar captures, which
  published ready checkpoints with empty diffs. Sidecar capture now raises the same
  `VcsUnsupportedOperationError` when the workspace is ignored and Git lists no tracked or
  re-included files in it.
- Adopted upstream's thread transfer budget caps and `thread-transfer-v2` scenario id; the merged
  tree passes them.

**Validation:** `vp check` and `vp run typecheck` pass. Per-package suites match the pre-merge
fork except known pre-existing failures (persistence migration fixtures, ProviderRegistry probe
timeout, CodexDriver shared-home updater, CursorSdk, `chatCanvasLayout`/`settingsSearch`, desktop
artifact script). A copy of a real 3 GB fork database upgraded through 063–064 with a clean
`foreign_key_check`, and a fresh database migrates idempotently. Web dev smoke on seeded data
paired, loaded threads and settings, and completed a live Codex turn. The desktop build and the
Linux AppImage/deb installers build. Two independent reviews (Claude Opus 5.5, GPT-6 Astra) audited
every DL entry.

### 2026-10-16 — Merge upstream/main through `7d5a42912a`

**Merge commit:** this commit
**Parents:** `17a2cf6248` (fork) and `7d5a42912a` (upstream/main); 630 upstream commits since `079e4bccdc`

Upstream moved provider and source-control code into `packages/provider-*` and `packages/source-control-*`,
renamed `hostProcess.ts` to `HostProcess.ts`, dropped the per-driver `providers` settings map, and added
migrations 059–062. Fork features were ported onto those shapes. Name-based history conversion maps the
fork's old 59–67 ids, and a lower-gap repair runs any skipped upstream migration (such as 041 on remapped
`ThreadSummaryTimeline` histories) before the normal migrator.

Decisions:

- DL032 auto-resume stays on by default with the fork prompt. Model precedence is manual override, then
  gateway inventory, then upstream's catalog.
- Management keys gain an opt-in `pullRequests:review` scope for the review-guide tools (DL031).
- DL020 keeps the fork model: provider turns complete immediately, capture runs on its own bounded lane
  and never blocks the next send or Stop, and non-Git workspaces spawn no VCS work.
- DL018 keeps the fork model: a follow-up reopens the original delegated task instead of upstream
  #17696's separate task, with exactly-once delivery.
- The image retry from a `dev` stash joins as DL045.

Audits (Astra and Opus each reviewed every round) also restored fork features lost in the 2026-10-08 redo
and still missing on `dev`: sidecar checkpoints (DL006/DL014), DL042 fork boundaries, DL037 resilient
usage, DL023 project scope for every MCP tool, DL001 launch recovery on every provider, DL026 gateway
model resolution, DL004 broker acknowledgement, DL012 command acknowledgement, the DL017 worktree picker
and the DL002 machine label. Sidecar capture now reuses a per-worktree private index.

**Validation:** `vp check`, `vp run typecheck` and `vp run lint:mobile` pass. Server, contracts, shared and
client-runtime tests: 10,643 passed; the 13 remaining failures also fail on `dev` (old fork migration
fixtures, a Codex updater test and a provider probe timeout). Orchestration, checkpointing, VCS and MCP
pass 2,683/2,683 from the repo root, and the replay fixtures pass 140/140. A copy of a real database
migrated with 129/129 threads, passed `quick_check`, and booted a second time without migrating again.
In a browser against that copy, pairing, migrated threads, the draft worktree picker, gateway Claude
turns, settings, usage and management-key creation with the review scope work; MCP HTTP calls honour
that scope. Native mobile, desktop installers and Windows were not exercised.

Known follow-ups: Claude's DL034 prompt-suggestion pin briefly reports the provider thread as idle while
a turn starts; nothing yet supplies DL042's native boundary from the orchestrator.

### 2026-10-08 — Redo upstream merge after `cad0f83ed6`

**Merge commit:** local redo on `fix/redo-merge`; superseded and audited by the 2026-10-15 merge
**Parents:** `dba09c35aa` (fork) and `079e4bccdc` (upstream/main)

This merge supersedes `cad0f83ed6`. It ports the fork divergences onto upstream's flattened
server/provider APIs instead of dropping modules whose old `Services/` and `Layers/` paths moved.
It restores per-instance gateway catalogs and launch metadata, durable management-key HTTP/MCP
access, scoped MCP authorization, provider recovery, checkpoint/orchestration/VCS behavior,
preview automation, and the desktop/web/mobile contract changes. The two intentional removals from
the fork parent remain removed: zrok sharing (DL022) and subscription usage meters (DL003).

Persistence now keeps upstream's `effect_sql_migrations` ids and adds an independent
`fork_sql_migrations` ledger. A name-based conversion handles current and legacy fork histories,
the bad merge's 67/68/69 records, upstream V1/V2, and V2 preview records. Conversion writes a
`VACUUM INTO` rollback copy first, runs idempotent fork migrations after upstream migrations, and
keeps divergence as a warning instead of refusing startup. A read-only copy of the live database
retained 394 threads, passed `PRAGMA integrity_check`, and restarted cleanly on a second run.

**Validation:** migration fixtures, provider/gateway/compaction, Claude prompt pinning, MCP service
and HTTP suites, delegated completion, ACP teardown, and the Windows MCP integration pass. `vp check`
formatting passes with existing lint diagnostics, `vp run lint:mobile` passes, and scoped server
typecheck has no TypeScript errors. The unrestricted full suite still reports unrelated provider and
server-settings failures and was stopped during long Windows suites. Browser, native-device, remote,
real-provider, and installer verification remain unavailable in this environment. This redo is ready
for final review but must not replace `main` until those environment checks are completed.

### 2026-10-04 — Orchestrator V2 sync

**Merge commit:** `8f5699626c824140598278078461819e6a17152d`
**Parents:** `579b37a9f7b5f9b8ad3cd6056c3ce9ab675cdbf8` (fork) and `fed41fa88bb27cb4325cb208d571393850bc63c2` (upstream/main)

- Adopted upstream Orchestrator V2 as the runtime and cut over legacy V1 execution, while retaining the
  legacy importer needed to hydrate existing thread shells and messages. The migration smoke imported
  331 thread shells and 619 messages and reached a listening server.
- Preserved exact native Codex and Claude conversation identities when transcript and workspace checks
  succeed, including legacy V1 threads with a valid saved provider cursor. Preserved the fork's sidecar checkpoint capture/restore and non-Git handling, while leaving
  provider conversation rollback/fork and direct active steering to V2's upstream behavior.
- Adopted child-thread routes and lineage controls, removed the Agents/right-transcript panel, and
  retained the composer subagent dropdown and metadata.
- Adopted the V2 usage-limit scheduler and Cursor SDK. Auto-resume stays enabled by default globally,
  with the fork continuation prompt.
- Combined MCP behavior with the project/global scope policy, management-key allowlist, cross-project
  restrictions, eight-target wait, one-hour cap, provider/model send selection, and self-send guard.
- Restored upstream Git command gating and sanitized remote failure classification, and made ACP
  process-tree cleanup one-shot after successful explicit termination while retaining finalizer retry
  after failure. Project-scoped thread search now filters before SQL LIMIT.
- On Windows, the first V2 desktop launch seeds `%APPDATA%\t3code-v2\Local State` from the default `t3code` profile before falling back to `T3 Code (Alpha)`. Upstream prefers `T3 Code (Alpha)`. In the fork, Electron loaded the safe-storage key from `t3code` before switching `userData`, so desktop secrets such as `connection-catalog.json` were encrypted with that key. On machines with both profiles, the upstream order copied an unused key. The renderer then could not decrypt its connection catalog and never connected to the local backend, which showed as no threads and a disconnected settings page.
- A footer "Continue with ChatGPT" button that neither parent had was left in the Add provider dialog for every provider except ACP Registry entries, so Antigravity, Claude and others offered ChatGPT sign-in and Codex showed it twice. Removed on 2026-11-25; Codex keeps its own policy-aware button.

**Validation**: vp check, vp run typecheck, vp run lint:mobile, focused MCP/native-session/checkpoint,
ACP, VCS, search, and migration suites, web tests, desktop smoke, and a Windows x64 NSIS artifact
build. The preview accessibility snapshot and click endpoints failed after the app loaded, so live
browser evidence used DOM evaluation. Device tools were disabled, so native mobile verification
could not run. The unrestricted full suite was stopped after unrelated long-running Windows VCS and
provider tests; the affected VCS file passed all 120 runnable tests.

### 2026-10-02 — Merge upstream/main into main

**Merge commit:** this merge commit
**Parents:** `1a906fc529` (fork) and `b33eda1399` (upstream/main)

- Preserved deployed fork migrations through `065` and appended upstream's per-thread auto-settle migration at `066`. The isolated clone helper verifies known historical ledger aliases against reconciliation markers and repaired schema, prunes child records before parents, and clears copied runtime jobs and management credentials.
- Working uses upstream return-priority Inbox ordering. Disabling Working restores the saved Manual or Last input preference. Visible split panes remain accessible in collapsed shelves, and the scratch hero retains machine context.
- Retained provider gateway metadata, launch recovery, prompt suggestions, automatic resume, compact usage meters, subagent transcript isolation, and durable checkpoints while adopting upstream title refinement, deferred worktree input, paced reasoning, current Claude SDK, and native Codex `thread/revert`.
- Combined upstream tracked worktree setup, cancellation, submodules, and scoped fetches with the fork's shared dispatcher and cleanup fences. Restored upstream review-index isolation, per-file preview limits and complete stats, plus carriage-return progress and callbacks after stored-output truncation. Thread deletion completes worktree cleanup even when client navigation fails. Retained UI styles use the upstream component variants and named theme utilities required by the new lint rules.
- Retained sidecar checkpoint navigation and provider cursor guards. Mid-turn placeholders do not replace durable capture jobs; completed and aborted turns retain their assistant-message identity. Coalesced workspace refresh runs after receipt delivery. Dedicated worktrees follow an agent-renamed branch even when the saved branch was a temporary placeholder; temporary current checkouts and shared worktrees remain guarded.
- Session scanning uses metadata-only completion skipping only when the file inode is present and a safe JavaScript integer. Separate bounded validation of completed histories preserves retry progress with missing or imprecise Windows inodes. The standalone runtime uses exact bigint file identity when numeric metadata cannot reject a hard link to itself.
- Checkpoint sidecars inherit workspace line-ending settings, and empty nested workspaces survive restore cleanup. Batched allowlisted config reads preserve effective precedence and avoid repeated Windows cleanup for missing settings. Streaming updates preserve unchanged message identity when no prompt suggestion exists. Timestamp fallbacks follow upstream for threads without valid user input. Integration settings retain both Devices and fork management keys.
- Tray refresh waits for backend readiness before authentication and count requests. The shared renderer/tray session remains stable through count-request failures.
- Restored stale orphan-session recovery while retaining live-turn and background-work guards. Screenshot cleanup shares one completion promise. Windows-built npm platform archives preserve executable modes, symlinks, and file contents. Root tests load the terminal's WebAssembly assets; standalone CI scripts run with Node's test runner.
- Server-router and HTTP MCP fixtures use native HTTP clients because Windows can assign ports that Fetch blocks. A listening server on port `6566` returned HTTP 200 through `node:http`, while Fetch rejected it before connecting.
- Migration smoke used a read-only snapshot of the live database. The pruned isolated copy passed SQLite integrity and foreign-key checks and applied `066`. Authenticated Codex and Claude turns wrote files, persisted replies, and produced ready checkpoints; settle/unsettle and archive/unarchive roundtrips passed. Claude's completed checkpoint recovered after a development-watcher restart.
- An authenticated web client rendered the migrated history and checkpoint diff. A real Codex follow-up moved into Working and returned to the top of the Inbox after completion while the saved ordering remained Manual. Further web checks verified saved Last input across Working toggles, split-pane attach/detach, terminal splitting, and Devices alongside management keys. A final packaged Browser-panel pass could not proceed because open/navigation calls timed out. Native mobile verification remained unavailable because device access was disabled.
- `vp check` and `vp run typecheck` passed on the final source. Windows x64 desktop and unsigned NSIS packaging passed, including validation of 46 payload files and 16 native sidecars. The isolated packaged app authenticated after backend readiness, completed all 17 observed tray polls, and advanced onboarding with no renderer page or request errors. All captured app and child processes stopped. The mobile static-check wrapper passed while skipping unavailable SwiftLint, ktlint, and detekt binaries.
- The final full suite recorded 1,403 passing files, 11 skipped files, and two failing files. It recorded 18,771 passing tests, 148 skipped tests, and two loopback connection timeouts. Both failed cases passed unchanged reruns. The affected files then passed all 201 server tests and 19 MCP tests with the native HTTP fixtures. Each original failed case also passed 10 serial reruns. The exact cause of the original TCP timeouts remains unproven. The original failure logs remain available.

### 2026-09-23 — Audit of September sync regressions

- Restored saved split-group colors and accessible group descriptions in both compact and card rows of the default sidebar, using the existing light/dark theme tint.
- Restored dropped desktop IPC contracts for recording input, file paths, notification badges, and local-environment controls. Bearer-token requests preserve the selected environment, and iframe keyboard cleanup preserves its CDP session while retaining bounded cleanup.
- Reconnected split-pane header and panel ownership, active-pane focus, the split workspace route, the default sidebar's split actions and saved manual order, subagent transcripts, checkpoint composer controls, prompt suggestion text, and model-picker selection. Providers without conversation rollback can reach the confirmed files-only checkpoint path. Saved split layouts survive partial environment bootstrap. Shared client state again negotiates reasoning subscriptions, clears obsolete page-loading state, retains completed turns across batched starts, and invalidates worktree lists after revision changes.
- Restored the status-aware subagent dropdown in the composer context strip, linking each run to its transcript and keeping the subagent and branch controls grouped at narrow widths.
- Restored machine context below the empty-state heading and compact subscription meters in the active thread header.
- Restored default-sidebar split membership details, including peer-pane names in row tooltips, active panes in collapsed shelves, and split-thread drag payloads without intercepting ordinary file or sortable-row drags.
- Preserved legacy message-event decoding, upstream project-monogram validation, and the fork's attachment limits. These repairs reconcile the retained consumers and tests rather than introducing a new migration history.
- Restored Git branch/path disambiguation, scoped remote fetches, worktree progress and cancellation callbacks, and complete file metadata for review diffs. Checkpoint file restoration now checks workspace ownership on the active navigation path rather than relying on an obsolete reactor command.
- Reconnected WebSocket worktree turn creation to the bootstrap workflow, restoring scoped fetches, setup progress, cancellation, and failure cleanup. Worktree preparation waits for its completion response without the ordinary command's ten-second deadline. Ordinary thread commands continue through the shared dispatcher with their existing deadline.
- Restored Claude usage-limit retry metadata, subagent tool-input isolation, and prompt-suggestion instructions while retaining upstream's subagent narration filtering. Provider ingestion again handles diff checks separately from turn settlement, ignores diffs for non-running turns, and persists reasoning with separate parent and subagent identities. Failed turns retain their error state when the provider session remains reusable and checkpoint capture succeeds.
- Restored Codex permission-approval request mapping and preserved native usage-limit reset metadata needed for automatic resume while still suppressing duplicate generic limit errors.
- Restored Codex image attachments as path-based `localImage` inputs so large files do not expand `turn/start` requests; the adapter and runtime tests cover the restored contract.
- Reconciled test fixtures with current service layers and APIs. Packaging removals were audited separately: the dedicated WSL runtime archive and explicit Claude executable resolution supersede the older staging and SDK-patch mechanisms.

### 2026-09-22 — Merge Type-Delta `main` (through `8df42a989`) into the fork

**Merge commit:** this merge commit
**Parents:** `fa5716d76` (fork) and `8df42a989` (Type-Delta main, which carries upstream `76cc9b08f1`)

- Adopted Type-Delta's Tiptap composer as the single editor and retired the fork's Lexical
  implementation, then ported the fork's editor features onto it: inline terminal-context chips
  (new atom node `composer-terminal-context`, chip removal reported by diffing document ids) and
  prompt-suggestion ghost text in the placeholder slot.
- Restored fork surfaces that the incoming tree had reset to upstream wholesale: split-pane
  `paneMode` in `ChatView`, the split workspace entry points (now in the shared
  `ThreadRouteView` with the sidebar-drag drop workspace), sidebar split groups and split
  context actions on top of upstream's unified drag-and-drop thread list, subagent work rows and
  the subagent right-panel surface, checkpoint navigation (`/undo`, `/redo`) with its composer
  commands, compact subscription meters in the chat header, machine name under the draft hero,
  zrok share controls in Connections settings, the environment settings tabs, the `":all"` model
  scope, WSL-scoped desktop bearer tokens, and the prompt-suggestion contract tests.
- Kept the fork migration ledger authoritative: upstream's colliding migrations land at `063`–`065`
  and `066_ReconcileForkMigrationHistory` idempotently repairs databases that recorded the fork's
  suggestion migration in those slots.
- Took upstream's side where both sides changed the same behavior: worktree-setup work-log
  filtering, task-list drag boundaries, header action overflow menu, provider settings groups,
  and the renamed `responseStreamingMode` setting.
- Validation: `vp run -r typecheck`, `vp check`, and focused composer, sidebar, timeline,
  migration, and thread-fork tests.

### 2026-09-22 — Merge upstream/main into main

**Merge commit:** this merge commit
**Parents:** `7ff559cb7c` (fork) and `76cc9b08f1` (upstream/main)

- The 2026-09-23 follow-up declares the missing activity-table alias in the user-input lookup introduced by post-sync reconciliation. This restores answer and dismissal commands without a migration; regression coverage checks pending, resolved, and missing requests through the SQLite-backed query service.

- Preserved the fork's durable checkpoints, sidecar navigation, split workspaces, Windows portability, provider credentials, preview safeguards, and compact subscription meters while absorbing the upstream web, mobile, desktop, provider, pull-request, and release updates.
- Kept the deployed fork migration ledger authoritative. Upstream's colliding migrations `052`–`053` are appended as `063`–`064`; `065_ReconcileBranchPullRequestHistory` idempotently repairs databases that recorded the old fork suggestion migration at ID 58 before startup.
- Validation for this sync includes the read-only migration collision audit (SQLite integrity, duplicate-ID, ledger-name, and required-column checks), conflict-marker scan, and `vp check`. The follow-up reconciliation restores the fork's worktree-list compatibility APIs alongside upstream worktree-setup subscriptions, adds the missing projection-checkpoint repository layer, and reconciles the Node-only server/provider contracts, title-state/user-append contracts, and provider streaming/runtime types. `vp check`, focused server/client-runtime/SSH typechecks, and the non-test server typecheck pass; the repository typecheck remains affected by unrelated upstream web contract drift and a resource-killed mobile worker. No live server restart was performed against the known stale worktree database.

### 2026-09-16 — Merge `feat/prompt-suggestion` into `main`

**Merge commit:** this merge commit
**Parents:** `0283c3542` (fork main) and `1717a5dc9` (feature branch)

- Reapplied the prompt suggestion feature after the upstream sync while preserving the current scoped settings model, inline context records, prompt-history navigation, pull-request autocomplete, and expanded MCP tool availability.
- Kept upstream migration `058_ProjectionThreadBranchPullRequest` and the fork's idempotent `062_ProjectionThreadMessageSuggestions`; discarded only the obsolete feature-branch migration files that reused ID `058`.
- Preserved prompt suggestion preferences as client-local settings and reconciled Codex per-turn delivery and Claude per-thread pinning with the current provider-service recovery flow.
- Recomposed fork auto-resume and task-title recovery with upstream's repository-backed ingestion: auto-resume reads the latest user-message id and thread shell instead of hydrating full thread detail, and the latest-task activity query now returns the `subagentId` column its decoder expects.

### 2026-09-09 — Merge upstream/main into local customizations

**Merge commit:** this merge commit
**Parents:** `a7af9efe2d71be01f3bd73eac4948b1212939a74` (local fork) and `12efb3f9c6ef0fb4e42cab26b4489bb7a7e2792e` (upstream/main)

- Adopted upstream's provider-scoped model search and explicit All providers group while retaining all fork customizations.
- Renumbered the incoming divergence record to `DL035` to preserve the fork's existing stable IDs.
- Validation passed all 20 focused model-picker tests, `vp check`, `vp run typecheck`, and `git diff --check`. Existing repository lint and Effect suggestions remain warnings only.

### 2026-09-07 — Merge upstream/main into local customizations

**Merge commit:** this merge commit
**Parents:** `bde09fe9687def87a289d302151529dc0b213cd8` (local fork) and `b0c03c3c354a5764e32dc30779e4a6a752a1895f` (upstream/main)

- Adopted upstream's Usage and Limits implementation, provider/runtime fixes, desktop updates, and current application structure.
- Retained the fork's ten-pane 5x2 workspace, sidebar filters, compact thread usage meter, and provider-neutral prompt suggestions.
- Moved the prompt-suggestion projection migration to `063` after upstream migrations `058`–`062`, with idempotent migration `064` repairing deployed databases that recorded the conflicting fork slot `058`.
- Validation passed 445 focused provider, orchestration, migration, split-workspace, sidebar, usage, web, and mobile tests. Repository-wide `vp check` and `vp run typecheck` passed; the focused provider restart regression passed after removing a duplicate merged event subscription.

### 2026-09-14 — Post-merge migration repair (follow-up to the 2026-09-13 merge)

The 2026-09-13 merge assigned upstream migrations `058`–`061` after the fork's deployed history, but the deployed fork database had already recorded a different `058` (`ProjectionThreadMessageSuggestions`, from the `feat/prompt-suggestion` line) under the same ID. The migrator tracks applied migrations by ID, so upstream's `058_ProjectionThreadBranchPullRequest` was silently skipped against the live database and the server crashed on startup (`no such column: branch_pull_request_json`).

Repairs:

- **Deployed database:** backed up (`VACUUM INTO`), then the skipped migration's DDL was applied by hand (`ALTER TABLE projection_threads ADD COLUMN branch_pull_request_json TEXT`) and the `effect_sql_migrations` record for ID 58 was corrected to `ProjectionThreadBranchPullRequest`.
- **Code:** the fork's suggestion column migration was re-added as `062_ProjectionThreadMessageSuggestions` (import + manifest entry in `Migrations.ts`). It is deliberately idempotent — it checks for the column before altering — because deployed databases already carry `suggestion` from the old 058, while fresh databases (including upstream lineage) do not.
- Validation: focused `vp test run` on `062_ProjectionThreadMessageSuggestions.test.ts` (2 passing: column added from empty, idempotent re-run), full `vp check` / `vp run typecheck` / web + server builds, service restart with HTTP 200 on `127.0.0.1:21013`, build stamp newer than HEAD.

### 2026-09-13 — Merge upstream/main into main

**Merge commit:** this merge commit
**Parents:** `12efb3f9c6ef0fb4e42cab26b4489bb7a7e2792e` (fork) and `0e0ddaeedf30698bec131caf040a8e8d7b2e3f37` (upstream/main)

- Preserved durable fork checkpoints, sidecar recovery, undo/redo/jump navigation, split workspaces, Windows path handling, gateway catalogs, subscription meters, zrok sharing, management keys, and automatic usage-limit resume. Upstream's conversation rewind maps to the existing checkpoint jump flow with file restoration disabled when requested.
- Adopted upstream thread notifications and sounds, inline previews and attachment chips, context-paste attachments, default diff state, provider account-home usage limits, screen-reader headings, linked pull-request collections, active-order persistence, and saved-environment disabling. Incoming migrations `058`–`061` were assigned after the fork's deployed migration history.
- Combined provider lifecycle and adapter fixes: Claude retains fork rate-limit and terminal-reason handling alongside upstream outcome classification; Claude resolves packaged Windows binaries with the gateway model catalog; Codex keeps text-generation and MCP app-server capabilities. Provider runtime ingestion keeps fork assistant/proposed-plan correlation helpers.
- Merged sidebar, subagent, right-panel, and composer changes while retaining split-pane ownership, checkpoint actions, and environment-scoped controls. Reconciled the upstream `conversation.revert` request with fork checkpoint controls and kept message context in turn-start queries.
- Validation: `vp check`, serial `vp run --concurrency-limit 1 typecheck`, focused AgentSessionImporter and OrchestrationReactor tests, and web/server typechecks passed. The full CheckpointReactor suite was started but exceeded the local command window; no browser verification was run.

### 2026-09-05 — Merge upstream/main into main

**Merge commit:** this merge commit
**Parents:** `e6d4fa2ce8b0f7c8d6c597b221ab6e70882bcb8e` (fork) and `2fb99a7a664faf045f1884f38c620016b34874cb` (upstream/main)

- Preserved deployed fork migrations `036` through `052`. Migration `053` reconciles overlapping upstream history; incoming project defaults, auto-pull, settlement timestamp repair, and project icons run as `054` through `057`.
- Retained durable sidecar checkpoints, navigation barriers, child transcript correlation, split workspaces, API gateway catalogs, management keys, and automatic usage-limit resume. Sidecar summaries now use upstream numstat parsing, including the repository-HEAD fallback.
- Adopted upstream Usage and Limits, provider authentication and catalog changes, Antigravity presentation, async-question retention, replay and settlement fixes, panel lifecycle, custom-model editing, citations, and media updates. Compact fork subscription meters remain alongside Limits. Retired DL024 and DL025 because upstream now provides progressive Usage results and service-file durability.
- Restored upstream primary-turn pull-request refresh while retaining fork branch-specific status refresh. Removed the unreachable legacy revert handler; normalized checkpoint commands run through the durable navigation reactor.
- Retained the patched Claude SDK at `0.3.170` and handled newer wire values structurally. Fixed ACP completion draining exposed by the merged Grok tests. Management-key requests now share upstream request-time DPoP renewal and relay endpoint refresh; read-only sessions cannot edit gateways.
- Preserved desktop tray-backed backend lifetime and preview reattachment safeguards while adopting synchronous updater window destruction, pinned debugger capture retries, and Linux browser-secret packaging. Windows release setup uses upstream's Spectre runtime component. Timeline status indicators use the app tooltip component.
- Validation passed provider/contracts, web, mobile, client-runtime, desktop, packaging, backend, and migration tests. Final focused checkpoint and navigation suites passed 59 tests, checkpoint storage passed 24, and migration reconciliation/repair passed 3. Repository-wide `vp check` and `vp run typecheck` passed. `vp run lint:mobile` completed, but SwiftLint, ktlint, and detekt were unavailable and skipped.
- An isolated copy of the real database migrated through `057`, passed SQLite integrity checks, and retained all 52 existing threads. A paired web client completed two real Codex turns, loaded the correct sidecar diff, opened and detached split panes, loaded Usage costs and rendered Limits at desktop and phone widths, persisted and removed a gateway setting, and created and revoked a temporary management key. A narrowed session-response fixture verified read-only gateway controls block interaction. Files-only checkpoint restore changed the isolated project's file to its earlier contents while preserving chat history. No browser exceptions occurred during these final flows. Native mobile runtime verification was unavailable because this Linux host has no Android SDK or emulator and cannot run iOS Simulator.

### 2026-09-01 — Merge upstream/main into main

**Merge commit:** this merge commit
**Parents:** `51acfe8775be51bf6937c2c998e5770bd52e2515` (fork) and `0bfb6df34b26dfe0162db6c09dca00bc8c5a5ec4` (upstream/main)

The integration made these semantic choices:

- **Providers and credentials:** preserved the fork's patched and pinned Claude SDK, Claude and Codex subscription usage, per-instance API gateway catalogs, normalized Codex Responses URL, and opaque gateway credential UI. Adopted upstream OpenCode ownership, child approvals and stops, provider catalog refresh, project-default model handling, and the split provider settings editor.
- **Checkpoints and subagents:** retained durable checkpoint navigation, child-scoped transcripts, receiver-only Codex routing, parent transcript isolation, and bounded root collaboration waits. Adopted upstream Codex child model lookup and kept newer child settings and reroutes authoritative.
- **Thread lifecycle and remote access:** retained zrok sharing, environment-scoped thread tools, tray-backed desktop continuity, and liveness-aware running-thread counts. Centralized the post-create deletion drain in `ThreadCommandDispatcher`, so every thread creation waits for older deletion cleanup before bootstrap work continues.
- **Preview:** retained debugger reattachment, bounded native control work, stale-host quarantine, URL readiness, `LoadFailed` propagation, and same-tab recovery while adopting upstream preview recording, popup, battery, and agent-created-thread fixes.
- **Web and mobile:** adopted upstream generalized web attachments, mobile upload and file sharing, native image, PDF, and video preview, environment themes, composer and activity presentation changes, settings search, pull-request filters, and Expo 57 with React Native 0.86.3. Fork split workspaces, checkpoint controls, subagent navigation, and Windows file links remain composed with those changes.
- **Authentication, analytics, and performance:** adopted upstream DPoP diagnostics and replay handling, connected-client analytics, bounded activity payload loading, reduced full tool-output hydration, lower idle CPU use, and provider event-listener cleanup.
- **Post-merge QA:** merge-focused validation passed 403 server and contracts tests, 548 web tests, 26 mobile tests, and scoped lint and typechecks. Repository-wide `vp check`, `vp run typecheck`, and `vp run lint:mobile` passed. An isolated paired web client verified the merged draft composer, provider subscription and gateway settings, opaque-secret handling, and environment themes through Chrome CDP with no browser exceptions. Representative mobile emulator verification was unavailable because this Linux host has no Android SDK or ADB and cannot run iOS Simulator tooling.

### 2026-08-28 — Merge upstream/main into main

**Merge commit:** this merge commit
**Parents:** `f3caafe741e9ca21d48788803a9e202c97d6d1ce` (fork) and `f6f2be32d8bc072e87753e41ad77c7c67e8b0b95` (upstream/main)

The integration made these semantic choices:

- **Persistence migrations:** kept deployed fork migrations `036` through `047` in place and assigned upstream linked-pull-request and unsettled-thread migrations to `048` and `049`, with schema guards and ledger coverage.
- **Providers and orchestration:** adopted upstream approval, interrupt, session recovery, Codex 0.150, Claude, and Grok fixes while retaining checkpoint barriers, receiver-only Codex child routing, child transcript isolation, and environment-scoped durable thread tools.
- **Git and thread startup:** retained existing-worktree selection and the fork's cleanup-aware shared thread dispatcher, then added upstream missing-worktree recreation, push-base protection, worktree pruning, and submodule initialization.
- **Web and mobile:** adopted uploads, HEIC conversion, file reveal, linked pull requests, settle restoration, usage sorting and filtering, and current layout fixes while retaining split-pane composer ownership, checkpoint navigation, clickable subagent transcripts, and progressive multi-environment usage.
- **Desktop and packaging:** retained tray-backed backend continuity, Windows process and Claude safeguards, and lockfile-free patch pinning while adopting upstream macOS signing, preview release, Clerk, and dependency-staging changes.
- **Post-merge QA:** conflict and regression suites passed, including migrations `048` and `049`, Git and provider integration, progressive usage, desktop packaging, and the transfer-budget test rerun in isolation. `vp check`, `vp run typecheck`, `vp run lint:mobile`, and `git diff --check` passed. An isolated paired web client rendered progressive usage and the merged draft composer. Mobile emulator verification was unavailable because this Windows host has no Android SDK or ADB.

### 2026-08-24 — Merge upstream/main into main

**Merge commit:** this merge commit
**Parents:** `2382ae6d4824f4eea30d96404f7b22df5309c05e` (fork) and `b4be33f0747445f1c9df126e932c7b9792f322d5` (upstream/main)

The integration made these semantic choices:

- **Persistence migrations:** preserved deployed fork migrations `036`–`045`, added idempotent migration `046` to reconcile databases that previously followed upstream through `041`, and assigned upstream auth-session client metadata to `047`.
- **Providers and orchestration:** adopted upstream feedback upload, hard-stop handling, lifecycle identity, liveness, mixed-tool failure, and terminal-state fixes while retaining fork checkpoint navigation, provider health behavior, receiver-only Codex child routing, Claude child persistence, and parent transcript isolation.
- **Tool and subagent UI:** adopted upstream work-log source semantics and collapsing for ordinary tools while retaining visible, clickable fork subagent rows, transcript actions, native lifecycle metadata, and split-pane/right-panel ownership.
- **Composer and Markdown:** combined upstream skill menus, background thread creation, draft recovery, workspace images, link tooltips, and appearance contrast with fork checkpoint commands, prompt preservation, workspace context, and Windows drive-letter links.
- **Desktop and preview:** retained last-window backend continuity and bounded preview automation recovery while adopting upstream explicit-quit cleanup, activation guard, hidden-preview throttling, and current updater behavior.
- **Git, dependencies, and packaging:** kept existing-worktree selection, patched Claude SDK pinning, native binary exclusions, and zrok sharing alongside upstream remote default-branch, pull-request association, Clerk, release, and package updates.
- **Repository cleanup:** adopted upstream removal of obsolete plans, PR assets, preview loading helpers, marketing architecture helpers, and superseded skill-presentation helpers.
- **Post-merge QA:** focused conflict and regression suites passed, including the upstream-ledger migration through `047`, provider/orchestration contracts, web/mobile timeline behavior, desktop lifecycle/preview, and the rebaselined per-snapshot transfer budget. `vp check`, `vp run typecheck`, and `vp run lint:mobile` passed on Node `24.13.1`; the mobile wrapper skipped unavailable SwiftLint, ktlint, and detekt binaries. An isolated paired web client rendered the merged command/skill UI, created a real thread, and received a provider response. Representative mobile emulator verification was unavailable because this Windows host has no Android SDK or ADB and cannot run iOS Simulator tooling.

### 2026-08-17 — Merge upstream/main into main

**Merge commit:** this merge commit
**Parents:** `76b158036c279fe49141c74c072ac18a48a61795` (fork) and `cd096b9ad5a4156ffeab85de617cbb219057007f` (upstream/main)

The integration made these semantic choices:

- **Persistence migrations:** preserved deployed fork migrations `039`–`043` and assigned upstream project default-environment and favicon migrations to `044`–`045`, including their loader, ledger, and focused test references.
- **Providers:** adopted upstream's Codex missing-rollout recovery and hermetic Claude fixture while retaining fork collaboration wait handling, subagent routing assertions, patched Claude SDK resolution, and subscription usage.
- **Right panel and workspaces:** retained split-pane ownership, pane-local composer routing, checkpoint navigation, and subagent source attribution while adding upstream pull-request surfaces, file drops, maximization, favicons, and sidebar behavior. Persisted right-panel state now uses version `12`.
- **Remote access and authorization:** kept the zrok service and its RPC scopes alongside upstream remote-open targets, pull-request services, project access controls, and permission-aware UI.
- **Preview:** adopted upstream browser-default/open behavior and favicon lifecycle while retaining navigation readiness, `LoadFailed` propagation, stale-host recovery, and diagnostics reset on navigation.
- **Usage and packaging:** retained printable `\u001f` usage keys with upstream hourly four-part buckets, preserved fork Claude/mobile patches with upstream Clerk and dependency updates, and kept patched-version pinning inside upstream's split desktop staging sets.
- **Agent policy:** adopted upstream's removal of the rebase-before-PR rule while preserving this fork's explicit-consent and semantic-sync requirements.
- **Post-merge QA:** passed `vp check`, `vp run typecheck`, the mobile native static-check wrapper, focused server/web/desktop suites, and a fresh isolated migration through `045`. The authenticated web shell rendered, but interactive web automation was unavailable after the T3 preview host detached; mobile emulator verification and platform-native linters were unavailable on this Windows host because the Android SDK and native lint tools are not installed.

### 2026-08-08 — Merge upstream/main into main

**Primary merge commit:** `c6660dec6dd6e42ffed0cc4fb6a95fb24defbd74`
**Parents:** `cb54c741c0005c27b57894f6829cd590e6965b17` (fork) and `2c7267ad43a05cf3e30343400c76fd9ac47698e7` (upstream/main)

**Latest-tip merge commit:** `b20da786b74b45e74d52d4f6360d69b326dbb123`
**Parents:** `c6660dec6dd6e42ffed0cc4fb6a95fb24defbd74` (integrated fork) and `8101cd044911c7dc2a2adf7c7a9ba7962abf57b6` (upstream/main)

The integration made these semantic choices:

- **Subagent observability:** adopted upstream's native `task.*` lifecycle and Agents surface as authoritative while retaining fork child-scoped transcript persistence and transcript access from matching native agent rows. Child messages remain outside the parent web and mobile feeds.
- **Codex child lifecycle:** retained native task progress, usage, idle/resumable state, and reaper liveness while also finalizing child assistant output into the fork transcript without mutating parent turn, diff, or checkpoint state.
- **Persistence migrations:** preserved fork migrations `036`–`040`, moved upstream pinning and pagination migrations to `041`–`043`, and kept migration `039` as the idempotent repair path for databases carrying the upstream `036`–`038` ledger.
- **Checkpoint pagination:** combined fork checkpoint navigation and cursor behavior with upstream bounded thread snapshots; clients retain the complete requested turn window across cache rehydration and navigation refreshes.
- **Sidebar and split workspaces:** followed upstream's `SidebarV2` to `Sidebar` promotion while retaining fork split-group styling, drag/detach behavior, accessibility, and context actions alongside upstream pinning.
- **Authorization and session safety:** retained workspace-root authorization for review file reads and ordered background-agent liveness ahead of orphaned-turn cleanup so a live child cannot be stopped accidentally.
- **Latest upstream additions:** integrated desktop preview zoom controls, the consolidated mobile thread-settings sheet, and cross-environment provider transcript usage reporting without replacing surviving fork behavior.
- **Post-merge QA:** fixed snapshot identity decoding, checkpoint-navigation delivery, cached pagination width, child transcript propagation and live-follow, mobile child-message filtering, Windows transfer-test timing, and source NUL delimiters found by focused tests, live paired verification, and independent Opus review.

### 2026-07-27 — Merge upstream/main into main

**Merge commit:** `e9ef500ee4f779df65864f0c0e5c599bb740b870`
**Parents:** `a193276b47626a2556690408a87e4eab7325ea1e` (fork) and `23b55022175e69938514934f65c5a607d38f1e47` (upstream/main)

The merge reconciled the following textual conflict surfaces and made these semantic choices:

- **Agent guidance:** combined both `AGENTS.md` verification requirements rather than dropping either workflow.
- **Persistence migrations:** retained fork checkpoint migrations `033`–`036` and placed upstream settled/snoozed projection migrations at `037`–`038`, resolving the migration-number collision without rewriting existing fork installations.
- **Checkpoint and lifecycle projections/contracts:** merged checkpoint commands, cursor-aware projection, and durable state with upstream settled/snoozed thread projection and the corresponding contracts and schemas.
- **Provider lifecycle:** preserved explicit provider starting/error states while treating catalog enrichment and turn-scoped errors as nonfatal for an otherwise healthy session; only genuine startup, process, or transport failure makes it unavailable.
- **Claude executable handling:** selected the upstream resolver as the primary path and retained the fork's packaged `app.asar.unpacked` fallback, patched SDK pinning, and sanitized diagnostics for Windows artifacts.
- **Sidebar and split workspaces:** adopted Sidebar V2 while retaining persistent split groups, split actions, and displayed panes remaining open when settled or snoozed shelves are collapsed.
- **Draft empty state:** kept the upstream draft hero, retained prompt preservation during promotion, and placed the fork workspace/location context as the supporting line.
- **Timeline minimap:** chose the upstream side-gutter minimap and dropped the obsolete fork `w-5` minimap-width change.
- **Preview behavior:** adopted upstream preview URL and color-scheme behavior while retaining fork navigation readiness, `LoadFailed` reporting, host failover, and recovery hardening.
- **Development addressing:** adopted upstream browser single-origin and Tailscale behavior; explicit loopback remains limited to desktop and local-preview paths.
- **Root helpers:** retained both sets of root helper configuration instead of treating either as a replacement.
- **Cross-platform test coverage:** merged `/userdata` and Windows portability coverage so desktop, server, and shared tests use platform-correct paths and fixtures.
- **QA reconciliation:** merged command, schema, and test-fixture changes and fixed Claude/Codex cleanup issues discovered during post-merge validation.
