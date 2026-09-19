import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as SqlClient from "effect/unstable/sql/SqlClient";

import { runMigrations } from "../Migrations.ts";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";

const layer = it.layer(Layer.mergeAll(NodeSqliteClient.layerMemory()));

layer("063_ProjectionThreadPromptSuggestions", (it) => {
  it.effect("adds nullable durable prompt suggestion columns", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* runMigrations({ toMigrationInclusive: 57 });
      yield* runMigrations({ toMigrationInclusive: 63 });

      const columns = yield* sql<{ readonly name: string; readonly notnull: number }>`
        PRAGMA table_info(projection_threads)
      `;
      const names = new Set(columns.map((column) => column.name));
      assert.equal(names.has("prompt_suggestion_status"), true);
      assert.equal(names.has("prompt_suggestion_source_turn_id"), true);
      assert.equal(names.has("prompt_suggestion_text"), true);
      assert.equal(names.has("prompt_suggestion_requested_at"), true);
      assert.equal(names.has("prompt_suggestion_generated_at"), true);
      assert.equal(
        columns
          .filter((column) => column.name.startsWith("prompt_suggestion_"))
          .every((column) => column.notnull === 0),
        true,
      );
    }),
  );
});
