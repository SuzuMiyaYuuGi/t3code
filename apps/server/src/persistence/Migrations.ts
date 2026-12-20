import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Migrator from "effect/sql/Migrator";
import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";
import * as SqlError from "effect/sql/SqlError";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as DatabaseMigrationProgress from "./DatabaseMigrationProgress.ts";
import {
  DATABASE_MIGRATIONS_FINISHED_MESSAGE,
  DATABASE_MIGRATIONS_STARTED_MESSAGE,
  formatDatabaseMigrationProgress,
} from "@t3tools/shared/databaseMigrationLog";
import {
  reconciledV2PreviewHistory,
  reconcileV2PreviewMigration,
} from "./reconcileV2PreviewMigration.ts";
import {
  backupMigrationHistory,
  hasPendingForkMigrations,
  migrationHistoryDivergence,
  reconcileForkMigrationHistory,
  reconciledForkUpstreamHistory,
  runMissingUpstreamMigrations,
  runForkMigrations,
} from "./ForkMigrations.ts";

// Import all migrations statically
import Migration0001 from "./Migrations/001_OrchestrationEvents.ts";
import Migration0002 from "./Migrations/002_OrchestrationCommandReceipts.ts";
import Migration0003 from "./Migrations/003_CheckpointDiffBlobs.ts";
import Migration0004 from "./Migrations/004_ProviderSessionRuntime.ts";
import Migration0005 from "./Migrations/005_Projections.ts";
import Migration0006 from "./Migrations/006_ProjectionThreadSessionRuntimeModeColumns.ts";
import Migration0007 from "./Migrations/007_ProjectionThreadMessageAttachments.ts";
import Migration0008 from "./Migrations/008_ProjectionThreadActivitySequence.ts";
import Migration0009 from "./Migrations/009_ProviderSessionRuntimeMode.ts";
import Migration0010 from "./Migrations/010_ProjectionThreadsRuntimeMode.ts";
import Migration0011 from "./Migrations/011_OrchestrationThreadCreatedRuntimeMode.ts";
import Migration0012 from "./Migrations/012_ProjectionThreadsInteractionMode.ts";
import Migration0013 from "./Migrations/013_ProjectionThreadProposedPlans.ts";
import Migration0014 from "./Migrations/014_ProjectionThreadProposedPlanImplementation.ts";
import Migration0015 from "./Migrations/015_ProjectionTurnsSourceProposedPlan.ts";
import Migration0016 from "./Migrations/016_CanonicalizeModelSelections.ts";
import Migration0017 from "./Migrations/017_ProjectionThreadsArchivedAt.ts";
import Migration0018 from "./Migrations/018_ProjectionThreadsArchivedAtIndex.ts";
import Migration0019 from "./Migrations/019_ProjectionSnapshotLookupIndexes.ts";
import Migration0020 from "./Migrations/020_AuthAccessManagement.ts";
import Migration0021 from "./Migrations/021_AuthSessionClientMetadata.ts";
import Migration0022 from "./Migrations/022_AuthSessionLastConnectedAt.ts";
import Migration0023 from "./Migrations/023_ProjectionThreadShellSummary.ts";
import Migration0024 from "./Migrations/024_BackfillProjectionThreadShellSummary.ts";
import Migration0025 from "./Migrations/025_CleanupInvalidProjectionPendingApprovals.ts";
import Migration0026 from "./Migrations/026_CanonicalizeModelSelectionOptions.ts";
import Migration0027 from "./Migrations/027_ProviderSessionRuntimeInstanceId.ts";
import Migration0028 from "./Migrations/028_ProjectionThreadSessionInstanceId.ts";
import Migration0029 from "./Migrations/029_ProjectionThreadDetailOrderingIndexes.ts";
import Migration0030 from "./Migrations/030_ProjectionThreadShellArchiveIndexes.ts";
import Migration0031 from "./Migrations/031_AuthAuthorizationScopes.ts";
import Migration0032 from "./Migrations/032_AuthPairingProofKeyThumbprint.ts";
import Migration0033 from "./Migrations/033_ProjectionThreadsSettled.ts";
import Migration0034 from "./Migrations/034_ProjectionThreadsSnoozed.ts";
import Migration0035 from "./Migrations/035_ProjectionThreadTitleRegeneration.ts";
import Migration0036 from "./Migrations/036_CheckpointDurableState.ts";
import Migration0037 from "./Migrations/037_CheckpointLegacyMigration.ts";
import Migration0038 from "./Migrations/038_CheckpointCaptureProviderMetadata.ts";
import Migration0039 from "./Migrations/039_ReconcileCheckpointAndTitleHistory.ts";
import Migration0040 from "./Migrations/040_ProjectionSubagentIds.ts";
import Migration0041 from "./Migrations/041_ProjectionThreadsPinned.ts";
import Migration0042 from "./Migrations/042_ProjectionTurnsKeysetIndex.ts";
import Migration0043 from "./Migrations/043_ProjectionThreadsPinOrderKey.ts";
import Migration0044 from "./Migrations/044_ProjectionProjectsDefaultThreadEnvMode.ts";
import Migration0045 from "./Migrations/045_ProjectionProjectFaviconPath.ts";
import Migration0046 from "./Migrations/046_ReconcileUpstream41History.ts";
import Migration0047 from "./Migrations/047_AuthSessionClientConnection.ts";
import Migration0048 from "./Migrations/048_ProjectionThreadLinkedPullRequest.ts";
import Migration0049 from "./Migrations/049_ProjectionThreadsUnsettledAt.ts";
import Migration0050 from "./Migrations/050_ManagementApiKeys.ts";
import Migration0051 from "./Migrations/051_AutoResumeJobs.ts";
import Migration0052 from "./Migrations/052_RemoveManagementApiKeyRuntimeModes.ts";
import Migration0053 from "./Migrations/053_ReconcileUpstream47History.ts";
import Migration0054 from "./Migrations/054_ClearAutomaticProjectModelDefaults.ts";
import Migration0055 from "./Migrations/055_ProjectionProjectsAutoPull.ts";
import Migration0056 from "./Migrations/056_RepairAutomaticSettlementTimestamps.ts";
import Migration0057 from "./Migrations/057_ProjectionProjectIcon.ts";
import Migration0058 from "./Migrations/058_ProjectionThreadBranchPullRequest.ts";
import Migration0059 from "./Migrations/059_ProjectionThreadsActiveOrderKey.ts";
import Migration0060 from "./Migrations/060_ProjectionThreadPullRequests.ts";
import Migration0061 from "./Migrations/061_ProjectionThreadMessageContext.ts";
import Migration0062 from "./Migrations/062_ProjectionThreadMessageSuggestions.ts";
import Migration0063 from "./Migrations/063_ProjectionThreadTitleState.ts";
import Migration0064 from "./Migrations/064_PullRequestFilesViewed.ts";
import Migration0065 from "./Migrations/065_ReconcileBranchPullRequestHistory.ts";
import Migration0066 from "./Migrations/066_ReconcileForkMigrationHistory.ts";

/**
 * Migration loader with all migrations defined inline.
 *
 * Key format: "{id}_{name}" where:
 * - id: numeric migration ID (determines execution order)
 * - name: descriptive name for the migration
 *
 * Uses Migrator.fromRecord which parses the key format and
 * returns migrations sorted by ID.
 */
const migrationEntries = [
  [1, "OrchestrationEvents", Migration0001],
  [2, "OrchestrationCommandReceipts", Migration0002],
  [3, "CheckpointDiffBlobs", Migration0003],
  [4, "ProviderSessionRuntime", Migration0004],
  [5, "Projections", Migration0005],
  [6, "ProjectionThreadSessionRuntimeModeColumns", Migration0006],
  [7, "ProjectionThreadMessageAttachments", Migration0007],
  [8, "ProjectionThreadActivitySequence", Migration0008],
  [9, "ProviderSessionRuntimeMode", Migration0009],
  [10, "ProjectionThreadsRuntimeMode", Migration0010],
  [11, "OrchestrationThreadCreatedRuntimeMode", Migration0011],
  [12, "ProjectionThreadsInteractionMode", Migration0012],
  [13, "ProjectionThreadProposedPlans", Migration0013],
  [14, "ProjectionThreadProposedPlanImplementation", Migration0014],
  [15, "ProjectionTurnsSourceProposedPlan", Migration0015],
  [16, "CanonicalizeModelSelections", Migration0016],
  [17, "ProjectionThreadsArchivedAt", Migration0017],
  [18, "ProjectionThreadsArchivedAtIndex", Migration0018],
  [19, "ProjectionSnapshotLookupIndexes", Migration0019],
  [20, "AuthAccessManagement", Migration0020],
  [21, "AuthSessionClientMetadata", Migration0021],
  [22, "AuthSessionLastConnectedAt", Migration0022],
  [23, "ProjectionThreadShellSummary", Migration0023],
  [24, "BackfillProjectionThreadShellSummary", Migration0024],
  [25, "CleanupInvalidProjectionPendingApprovals", Migration0025],
  [26, "CanonicalizeModelSelectionOptions", Migration0026],
  [27, "ProviderSessionRuntimeInstanceId", Migration0027],
  [28, "ProjectionThreadSessionInstanceId", Migration0028],
  [29, "ProjectionThreadDetailOrderingIndexes", Migration0029],
  [30, "ProjectionThreadShellArchiveIndexes", Migration0030],
  [31, "AuthAuthorizationScopes", Migration0031],
  [32, "AuthPairingProofKeyThumbprint", Migration0032],
  [33, "ProjectionThreadsSettled", Migration0033],
  [34, "ProjectionThreadsSnoozed", Migration0034],
  [35, "ProjectionThreadTitleRegeneration", Migration0035],
  [36, "CheckpointDurableState", Migration0036],
  [37, "CheckpointLegacyMigration", Migration0037],
  [38, "CheckpointCaptureProviderMetadata", Migration0038],
  [39, "ReconcileCheckpointAndTitleHistory", Migration0039],
  [40, "ProjectionSubagentIds", Migration0040],
  [41, "ProjectionThreadsPinned", Migration0041],
  [42, "ProjectionTurnsKeysetIndex", Migration0042],
  [43, "ProjectionThreadsPinOrderKey", Migration0043],
  [44, "ProjectionProjectsDefaultThreadEnvMode", Migration0044],
  [45, "ProjectionProjectFaviconPath", Migration0045],
  [46, "ReconcileUpstream41History", Migration0046],
  [47, "AuthSessionClientConnection", Migration0047],
  [48, "ProjectionThreadLinkedPullRequest", Migration0048],
  [49, "ProjectionThreadsUnsettledAt", Migration0049],
  [50, "ManagementApiKeys", Migration0050],
  [51, "AutoResumeJobs", Migration0051],
  [52, "RemoveManagementApiKeyRuntimeModes", Migration0052],
  [53, "ReconcileUpstream47History", Migration0053],
  [54, "ClearAutomaticProjectModelDefaults", Migration0054],
  [55, "ProjectionProjectsAutoPull", Migration0055],
  [56, "RepairAutomaticSettlementTimestamps", Migration0056],
  [57, "ProjectionProjectIcon", Migration0057],
  [58, "ProjectionThreadBranchPullRequest", Migration0058],
  [59, "ProjectionThreadsActiveOrderKey", Migration0059],
  [60, "ProjectionThreadPullRequests", Migration0060],
  [61, "ProjectionThreadMessageContext", Migration0061],
  [62, "ProjectionThreadMessageSuggestions", Migration0062],
  [63, "ProjectionThreadTitleState", Migration0063],
  [64, "PullRequestFilesViewed", Migration0064],
  [65, "ReconcileBranchPullRequestHistory", Migration0065],
  [66, "ReconcileForkMigrationHistory", Migration0066],
] as const;

export const migrationManifest = migrationEntries.map(([id, name]) => [id, name] as const);

// Each of these scans or rewrites every turn item, event, or message: 139 took 38s on a 10 GB
// database while the rest took milliseconds. Startup screens warn before these, so tag new ones.
const LONG_MIGRATION_IDS: ReadonlySet<number> = new Set([
  60, 62, 64, 66, 68, 69, 72, 73, 81, 82, 85, 86, 88, 92, 94, 95, 99, 130, 133, 134, 139, 149,
]);

const makeMigrationLoader = (throughId?: number): Migrator.Loader<never> =>
  Effect.succeed(
    migrationEntries
      .filter(([id]) => throughId === undefined || id <= throughId)
      .map(([id, name, load]) => [id, name, Effect.promise(load)] as const),
  );

const FIRST_V2_MIGRATION_ID = 55;
const manifestNames = new Map<number, string>(migrationManifest);
export const BUILD_MIGRATION_HEAD = Math.max(...migrationManifest.map(([id]) => id));
type MigrationRow = { readonly id: number; readonly name: string };

// A track switch is safe only when this build knows the recorded V2 history. Older
// databases can have site-local migrations before V2, so those remain warnings.
export function checkMigrationHistory(
  recorded: ReadonlyArray<MigrationRow>,
  throughId = BUILD_MIGRATION_HEAD,
) {
  const previewHistory =
    throughId < FIRST_V2_MIGRATION_ID
      ? recorded
      : reconciledV2PreviewHistory(recorded, migrationManifest);
  if (previewHistory === null) {
    return {
      reason:
        "Cannot upgrade V2 preview with unexpected later migrations. Start the build that wrote this database.",
    };
  }
  const history = reconciledForkUpstreamHistory(previewHistory, migrationManifest);
  const unknown = history.find(({ id }) => id >= FIRST_V2_MIGRATION_ID && !manifestNames.has(id));
  if (unknown) {
    return {
      reason: `This T3 Code build does not support database migration ${unknown.id}_${unknown.name}. Its latest migration is ${BUILD_MIGRATION_HEAD}. Start the build that wrote the database or update to a release that includes this migration.`,
    };
  }
  const latest = Math.max(0, ...history.map(({ id }) => id));
  const names = new Map(history.map(({ id, name }) => [id, name]));
  for (const [id, name] of migrationManifest) {
    if (id < FIRST_V2_MIGRATION_ID || id > latest || id > throughId) continue;
    const actual = names.get(id);
    if (actual !== undefined && actual !== name) {
      return {
        reason: `This database's migration history would skip ${id}_${name} (recorded: ${actual}). Start the build that wrote it, or report this migration history so an upgrade path can be added.`,
      };
    }
  }
  return { history, latest, preview: previewHistory !== recorded };
}

export const checkMigrations = Effect.fn("checkMigrations")(function* (throughId?: number) {
  const sql = yield* SqlClient.SqlClient;
  const tables = yield* sql`
    SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'effect_sql_migrations'
  `;
  if (tables.length === 0) return { latest: 0, preview: false };
  const recorded = yield* sql<MigrationRow>`
    SELECT migration_id AS id, name FROM effect_sql_migrations ORDER BY migration_id
  `;
  const result = checkMigrationHistory(recorded, throughId);
  if (result.reason !== undefined) {
    return yield* new Migrator.MigrationError({ kind: "BadState", message: result.reason });
  }
  return { latest: result.latest, preview: result.preview };
});

// Reconciliation also fills old upstream gaps and repairs fork-only schema outside the high-water mark.
export const hasPendingMigrations = Effect.fn("hasPendingMigrations")(function* () {
  const sql = yield* SqlClient.SqlClient;
  const tables = yield* sql`
    SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'effect_sql_migrations'
  `;
  if (tables.length === 0) return true;
  const rows = yield* sql<{ readonly migration_id: number; readonly name: string }>`
    SELECT migration_id, name FROM effect_sql_migrations
  `;
  const recorded = new Map(rows.map((row) => [row.migration_id, row.name]));
  if (migrationManifest.some(([id, name]) => recorded.get(id) !== name)) return true;
  return yield* hasPendingForkMigrations(migrationManifest);
});

export const isDatabaseBusy = (cause: unknown) =>
  SqlError.isSqlError(cause) && cause.reason._tag === "LockTimeoutError";

// Closing a writer can checkpoint a WAL left by a crashed server, even without a single write.
export const checkDatabaseFile = Effect.fn("checkDatabaseFile")(function* (
  filename: string,
  options?: {
    readonly writerWorker?: boolean;
    readonly sqliteClientLayer?: typeof NodeSqliteClient.layer;
  },
) {
  const clientLayer = options?.sqliteClientLayer ?? NodeSqliteClient.layer;
  yield* checkMigrations().pipe(
    Effect.provide(
      clientLayer({
        ...(options?.writerWorker === undefined ? {} : { writerWorker: options.writerWorker }),
        filename,
        readonly: true,
      }),
    ),
  );
});

const run = Migrator.make({});

/** Rebuild legacy checkpoint metadata before upstream drops projection_turns.
 * Its old foreign key blocks the drop and later writes; V2 no longer reads the
 * referenced turn id. Fresh databases already omit the key. */
const dropLegacyCheckpointTurnForeignKey = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const keys = yield* sql<{ readonly table: string }>`
    SELECT "table" FROM pragma_foreign_key_list('checkpoint_legacy_migrations')
    WHERE "table" = 'projection_turns'`;
  if (keys.length === 0) return;
  yield* sql.withTransaction(
    Effect.gen(function* () {
      yield* sql`CREATE TABLE checkpoint_legacy_migrations_rebuild (
        candidate_id TEXT PRIMARY KEY,
        projection_turn_row_id INTEGER NOT NULL UNIQUE,
        thread_id TEXT NOT NULL,
        turn_id TEXT NOT NULL,
        legacy_ref TEXT NOT NULL UNIQUE,
        snapshot_id TEXT NOT NULL UNIQUE REFERENCES checkpoint_snapshots(snapshot_id),
        repository_key TEXT NOT NULL REFERENCES checkpoint_repositories(repository_key),
        worktree_key TEXT NOT NULL,
        state TEXT NOT NULL CHECK (state IN (
          'pending',
          'importing',
          'verified',
          'cleanup-pending',
          'cleaned',
          'error'
        )),
        failure_code TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        verified_at TEXT,
        cleanup_after TEXT,
        cleaned_at TEXT
      )`;
      yield* sql`INSERT INTO checkpoint_legacy_migrations_rebuild (
          candidate_id, projection_turn_row_id, thread_id, turn_id, legacy_ref, snapshot_id,
          repository_key, worktree_key, state, failure_code, created_at, updated_at,
          verified_at, cleanup_after, cleaned_at)
        SELECT candidate_id, projection_turn_row_id, thread_id, turn_id, legacy_ref, snapshot_id,
          repository_key, worktree_key, state, failure_code, created_at, updated_at,
          verified_at, cleanup_after, cleaned_at
        FROM checkpoint_legacy_migrations`;
      yield* sql`DROP TABLE checkpoint_legacy_migrations`;
      yield* sql`ALTER TABLE checkpoint_legacy_migrations_rebuild
        RENAME TO checkpoint_legacy_migrations`;
      yield* sql`CREATE INDEX IF NOT EXISTS checkpoint_legacy_migrations_work_idx
        ON checkpoint_legacy_migrations (state, updated_at)`;
      yield* sql`CREATE INDEX IF NOT EXISTS checkpoint_legacy_migrations_cleanup_idx
        ON checkpoint_legacy_migrations (cleanup_after, state)`;
    }),
  );
});

export interface RunMigrationsOptions {
  readonly toMigrationInclusive?: number | undefined;
}

export const runMigrations = Effect.fn("runMigrations")(function* ({
  toMigrationInclusive,
}: RunMigrationsOptions = {}) {
  const progress = yield* Effect.serviceOption(DatabaseMigrationProgress.DatabaseMigrationProgress);
  // The desktop waits past its readiness budget until the finished line follows this one.
  const hasPending = yield* hasPendingMigrations();
  if (hasPending) yield* Effect.log(DATABASE_MIGRATIONS_STARTED_MESSAGE);
  const includesV2 =
    toMigrationInclusive === undefined || toMigrationInclusive >= FIRST_V2_MIGRATION_ID;
  if (hasPending) yield* backupMigrationHistory(migrationManifest);
  const previewMigrations =
    includesV2 && hasPending ? yield* reconcileV2PreviewMigration(migrationManifest) : [];
  if (hasPending) yield* reconcileForkMigrationHistory(migrationManifest);
  const { latest: latestRecordedId } = yield* checkMigrations(toMigrationInclusive);
  yield* dropLegacyCheckpointTurnForeignKey;
  const reconciledMigrations = yield* runMissingUpstreamMigrations(
    migrationEntries,
    toMigrationInclusive,
  );
  const executedMigrations: Array<readonly [number, string]> = [
    ...previewMigrations,
    ...reconciledMigrations,
  ];
  const pending = migrationEntries.filter(
    ([id]) =>
      id > latestRecordedId && (toMigrationInclusive === undefined || id <= toMigrationInclusive),
  );
  // One transaction per migration: an index build on a large database can take minutes, and a
  // restart then resumes after the last finished migration instead of rolling all of them back.
  yield* Effect.gen(function* () {
    for (const [index, [id, name]] of pending.entries()) {
      const step = {
        current: index + 1,
        total: pending.length,
        ...(LONG_MIGRATION_IDS.has(id) ? { long: true } : {}),
      };
      if (Option.isSome(progress)) {
        yield* Ref.set(progress.value.current, step);
      }
      if (latestRecordedId > 0) {
        yield* Effect.log(formatDatabaseMigrationProgress(step)).pipe(
          Effect.annotateLogs({
            migration: `${id}_${name}`,
            progress: `${index + 1} of ${pending.length}`,
          }),
        );
      }
      executedMigrations.push(...(yield* run({ loader: makeMigrationLoader(id) })));
    }
    if (toMigrationInclusive === undefined && hasPending) yield* runForkMigrations();
  }).pipe(
    Effect.ensuring(Option.isSome(progress) ? Ref.set(progress.value.current, null) : Effect.void),
  );
  const migrations = executedMigrations.map(([id, name]) => `${id}_${name}`);
  yield* !hasPending
    ? Effect.logDebug("Database schema is current")
    : Effect.log(DATABASE_MIGRATIONS_FINISHED_MESSAGE).pipe(Effect.annotateLogs({ migrations }));

  const divergent = yield* migrationHistoryDivergence(migrationManifest);
  if (divergent.length > 0) {
    yield* Effect.logWarning(
      "Database migration history diverges from this build; known records were reconciled by migration name.",
    ).pipe(Effect.annotateLogs({ divergent }));
  }
  return executedMigrations;
});
