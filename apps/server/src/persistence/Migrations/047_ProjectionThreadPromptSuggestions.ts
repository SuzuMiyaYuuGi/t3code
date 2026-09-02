import * as Effect from "effect/Effect";
import * as SqlClient from "effect/unstable/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`ALTER TABLE projection_threads ADD COLUMN prompt_suggestion_status TEXT`;
  yield* sql`ALTER TABLE projection_threads ADD COLUMN prompt_suggestion_source_turn_id TEXT`;
  yield* sql`ALTER TABLE projection_threads ADD COLUMN prompt_suggestion_text TEXT`;
  yield* sql`ALTER TABLE projection_threads ADD COLUMN prompt_suggestion_requested_at TEXT`;
  yield* sql`ALTER TABLE projection_threads ADD COLUMN prompt_suggestion_generated_at TEXT`;
});
