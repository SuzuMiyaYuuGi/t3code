import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as SqlClient from "effect/unstable/sql/SqlClient";

import { runMigrations } from "../Migrations.ts";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";

const layer = it.layer(Layer.mergeAll(NodeSqliteClient.layerMemory()));

layer("064_ReconcileMigration058History", (it) => {
  it.effect("repairs a database that recorded the fork migration at slot 58", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* runMigrations({ toMigrationInclusive: 57 });

      for (const column of [
        "prompt_suggestion_status",
        "prompt_suggestion_source_turn_id",
        "prompt_suggestion_text",
        "prompt_suggestion_requested_at",
        "prompt_suggestion_generated_at",
      ]) {
        yield* sql.unsafe(`ALTER TABLE projection_threads ADD COLUMN ${column} TEXT`).unprepared;
      }
      yield* sql`
        INSERT INTO effect_sql_migrations (migration_id, name)
        VALUES (58, 'ProjectionThreadPromptSuggestions')
      `;

      yield* runMigrations({ toMigrationInclusive: 64 });

      const threadColumns = yield* sql<{ readonly name: string }>`
        PRAGMA table_info(projection_threads)
      `;
      const messageColumns = yield* sql<{ readonly name: string }>`
        PRAGMA table_info(projection_thread_messages)
      `;
      const names = new Set(threadColumns.map((column) => column.name));
      assert.equal(names.has("branch_pull_request_json"), true);
      assert.equal(names.has("prompt_suggestion_status"), true);
      assert.equal(
        messageColumns.some((column) => column.name === "suggestion"),
        true,
      );
    }),
  );
});
