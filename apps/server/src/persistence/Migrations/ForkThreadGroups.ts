import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

// Guarded so a rerun, or a ledger renumbered after an upstream clash, is a no-op.
export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`
    CREATE TABLE IF NOT EXISTS thread_groups (
      group_id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      color TEXT NOT NULL,
      icon_json TEXT,
      order_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `;
});

// Version 0.1.13-d stored membership separately. Keep the original catalog (including
// empty groups) and embed the group in each projected thread for the current shell.
export const importThreadMemberships = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const tables = yield* sql`SELECT 1 FROM sqlite_master
    WHERE type = 'table' AND name = 'orchestration_v2_projection_threads'`;
  if (tables.length === 0) return;
  yield* sql`
    UPDATE orchestration_v2_projection_threads AS t
    SET payload_json = json_set(t.payload_json, '$.group',
      json_patch(
        json_object('id', g.group_id, 'name', g.name, 'color', g.color, 'orderKey', g.order_key),
        CASE
          WHEN json_valid(g.icon_json) AND json_extract(g.icon_json, '$.kind') = 'lucide'
            THEN json_object('icon', json_set(g.icon_json, '$.color', g.color))
          WHEN json_valid(g.icon_json) AND json_extract(g.icon_json, '$.kind') = 'emoji'
            THEN json_object('icon', json(g.icon_json))
          ELSE '{}'
        END))
    FROM thread_groups AS g
    WHERE json_extract(t.payload_json, '$.groupId') = g.group_id
      AND json_extract(t.payload_json, '$.group') IS NULL
  `;
});

export const addGroupParents = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const columns = yield* sql<{ name: string }>`PRAGMA table_info(thread_groups)`;
  if (!columns.some(({ name }) => name === "parent_group_id")) {
    yield* sql`ALTER TABLE thread_groups ADD COLUMN parent_group_id TEXT
      REFERENCES thread_groups(group_id) ON DELETE SET NULL`;
  }
});
