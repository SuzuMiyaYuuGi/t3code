import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as SqlClient from "effect/unstable/sql/SqlClient";

import { runMigrations } from "../Migrations.ts";
import * as NodeSqliteClient from "../NodeSqliteClient.ts";
import projectionThreadsPinned from "./041_ProjectionThreadsPinned.ts";
import projectionTurnsKeysetIndex from "./042_ProjectionTurnsKeysetIndex.ts";
import projectionThreadsPinOrderKey from "./043_ProjectionThreadsPinOrderKey.ts";
import projectionProjectsDefaultThreadEnvMode from "./044_ProjectionProjectsDefaultThreadEnvMode.ts";
import projectionProjectFaviconPath from "./045_ProjectionProjectFaviconPath.ts";

const layer = it.layer(Layer.mergeAll(NodeSqliteClient.layerMemory()));

layer("046_ReconcileForkMainMigrationHistory", (it) => {
  it.effect("repairs the deployed pre-sync fork ledger", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      yield* runMigrations({ toMigrationInclusive: 35 });
      yield* projectionThreadsPinned;
      yield* projectionTurnsKeysetIndex;
      yield* projectionThreadsPinOrderKey;
      yield* projectionProjectsDefaultThreadEnvMode;
      yield* projectionProjectFaviconPath;
      yield* sql`
        INSERT INTO effect_sql_migrations (migration_id, name)
        VALUES
          (36, 'ProjectionThreadsPinned'),
          (37, 'ProjectionTurnsKeysetIndex'),
          (38, 'ProjectionThreadsPinOrderKey'),
          (39, 'ProjectionProjectsDefaultThreadEnvMode'),
          (40, 'ProjectionProjectFaviconPath')
      `;

      yield* runMigrations({ toMigrationInclusive: 46 });

      const messageColumns = yield* sql<{ readonly name: string }>`
        PRAGMA table_info(projection_thread_messages)
      `;
      const activityColumns = yield* sql<{ readonly name: string }>`
        PRAGMA table_info(projection_thread_activities)
      `;
      const checkpointTables = yield* sql<{ readonly name: string }>`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name IN ('checkpoint_capture_jobs', 'checkpoint_legacy_migrations')
      `;
      const captureColumns = yield* sql<{ readonly name: string }>`
        PRAGMA table_info(checkpoint_capture_jobs)
      `;

      assert.ok(messageColumns.some((column) => column.name === "subagent_id"));
      assert.ok(activityColumns.some((column) => column.name === "subagent_id"));
      assert.equal(checkpointTables.length, 2);
      assert.ok(captureColumns.some((column) => column.name === "provider_binding_json"));
      assert.ok(captureColumns.some((column) => column.name === "provider_cursor_json"));
    }),
  );
});
