import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE IF NOT EXISTS orchestration_v2_scheduled_messages (
    id TEXT PRIMARY KEY,
    thread_id TEXT NOT NULL,
    command_id TEXT NOT NULL,
    message_id TEXT NOT NULL,
    send_at TEXT NOT NULL,
    delivery_mode TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    status TEXT NOT NULL,
    error_message TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`;
  yield* sql`CREATE INDEX IF NOT EXISTS idx_scheduled_messages_due ON orchestration_v2_scheduled_messages (status, send_at)`;
  yield* sql`CREATE INDEX IF NOT EXISTS idx_scheduled_messages_thread ON orchestration_v2_scheduled_messages (thread_id, status)`;
});
