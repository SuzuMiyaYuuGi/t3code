import * as Effect from "effect/Effect";
import * as SqlClient from "effect/unstable/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const columns = yield* sql<{ readonly name: string }>`PRAGMA table_info(projection_threads)`;
  const names = new Set(columns.map((column) => column.name));
  if (!names.has("prompt_suggestion_status")) {
    yield* sql`ALTER TABLE projection_threads ADD COLUMN prompt_suggestion_status TEXT`;
  }
  if (!names.has("prompt_suggestion_source_turn_id")) {
    yield* sql`ALTER TABLE projection_threads ADD COLUMN prompt_suggestion_source_turn_id TEXT`;
  }
  if (!names.has("prompt_suggestion_text")) {
    yield* sql`ALTER TABLE projection_threads ADD COLUMN prompt_suggestion_text TEXT`;
  }
  if (!names.has("prompt_suggestion_requested_at")) {
    yield* sql`ALTER TABLE projection_threads ADD COLUMN prompt_suggestion_requested_at TEXT`;
  }
  if (!names.has("prompt_suggestion_generated_at")) {
    yield* sql`ALTER TABLE projection_threads ADD COLUMN prompt_suggestion_generated_at TEXT`;
  }
});
