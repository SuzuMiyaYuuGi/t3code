import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as SqlClient from "effect/unstable/sql/SqlClient";

import { runMigrations } from "../Migrations.ts";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";

const layer = it.layer(Layer.mergeAll(NodeSqliteClient.layer({ filename: ":memory:" })));

layer("066_ReconcileForkMigrationHistory", (it) => {
  it.effect("applies the upstream 63 and 64 schemas to a fork that used those slots", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* runMigrations({ toMigrationInclusive: 62 });
      yield* sql`
        INSERT INTO effect_sql_migrations (migration_id, name)
        VALUES (63, 'ProjectionThreadPromptSuggestions'), (64, 'ReconcileMigration058History')
      `;

      yield* runMigrations({ toMigrationInclusive: 66 });

      const columns = yield* sql<{ readonly name: string }>`PRAGMA table_info(projection_threads)`;
      assert.equal(
        columns.some((column) => column.name === "title_state_json"),
        true,
      );
      const tables = yield* sql<{ readonly name: string }>`
        SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pull_request_files_viewed'
      `;
      assert.equal(tables.length, 1);
    }),
  );
});
