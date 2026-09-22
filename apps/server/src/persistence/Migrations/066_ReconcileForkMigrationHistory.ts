import * as Effect from "effect/Effect";
import * as SqlClient from "effect/unstable/sql/SqlClient";

import titleState from "./063_ProjectionThreadTitleState.ts";
import pullRequestFilesViewed from "./064_PullRequestFilesViewed.ts";

/**
 * Deployed forks recorded their own migrations at slots 63 and 64 (prompt
 * suggestion columns, a 058 repair), so upstream's 63 and 64 were skipped by
 * id there. Both are idempotent; re-run them from a slot nobody has used.
 */
export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const columns = yield* sql<{ readonly name: string }>`PRAGMA table_info(projection_threads)`;
  if (!columns.some((column) => column.name === "branch_pull_request_json")) {
    yield* sql`ALTER TABLE projection_threads ADD COLUMN branch_pull_request_json TEXT`;
  }
  yield* titleState;
  yield* pullRequestFilesViewed;
});
