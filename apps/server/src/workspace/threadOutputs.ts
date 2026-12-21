// oxlint-disable effecttsgo/node-builtin-import -- stats many paths at once; matches WorkspaceFileSystem.
import type * as NodeFS from "node:fs";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";

import {
  ProjectListThreadOutputsError,
  type ProjectListThreadOutputsInput,
  type ProjectThreadOutputFile,
} from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as KnownWorkspaces from "./KnownWorkspaces.ts";
import * as Effect from "effect/Effect";
import type * as SqlClient from "effect/sql/SqlClient";

// Documents, slides, sheets and pages a person would hand on; not code, images or scratch data.
const OUTPUT_EXTENSIONS = "html|htm|pdf|doc|docx|xls|xlsx|csv|ppt|pptx|odt|ods|odp|rtf|md";
const OUTPUT_FILE = new RegExp(`\\.(?:${OUTPUT_EXTENSIONS})$`, "i");
const QUOTED_PATH = new RegExp(`["'\`]([^"'\`\\n]+?\\.(?:${OUTPUT_EXTENSIONS}))["'\`]`, "gi");
const BARE_PATH = new RegExp(
  `(?:^|[\\s=(>])((?:[A-Za-z]:)?[^\\s"'\`<>|;&(){}=,]*\\.(?:${OUTPUT_EXTENSIONS}))(?=$|[\\s"'\`<>|;&(),.:])`,
  "gim",
);
const URL_TEXT = /\b[a-z][a-z\d+.-]*:\/\/\S+/gi;
const IGNORED_SEGMENT = /(?:^|[\\/])(?:\.git|node_modules|\.claude|\.codex|\.agents)(?:[\\/]|$)/i;
const MAX_FILES = 30;
const MAX_STATS = 1000;

export interface ThreadOutputRow {
  readonly type: string;
  readonly fileName: string | null;
  readonly changes: string | null;
  readonly operation: string | null;
  readonly toolName: string | null;
  readonly inputPath: string | null;
  readonly command: string | null;
  readonly output: string | null;
  readonly startedAt: string | null;
}

export interface ThreadOutputCandidate {
  readonly path: string;
  readonly deleted: boolean;
  /** Set for paths a shell command only mentioned: the file must have changed since then. */
  readonly changedSince: string | null;
}

/** Output-file paths a shell command or its output names. URLs and network paths are skipped. */
export function commandOutputPaths(text: string): string[] {
  const plain = text.replace(URL_TEXT, " ");
  const found = new Set<string>();
  const masked = plain.replace(QUOTED_PATH, (full, value: string) => {
    const candidate = value.trim();
    if (/[;&|<>]/.test(candidate)) return full;
    found.add(candidate);
    return " ".repeat(full.length);
  });
  for (const match of masked.matchAll(BARE_PATH)) found.add(match[1]!);
  return [...found].filter((path) => !/^(?:\/\/|\\\\)/.test(path));
}

/** Every output-file path the rows touch, oldest first. */
export function threadOutputCandidates(
  rows: ReadonlyArray<ThreadOutputRow>,
): ThreadOutputCandidate[] {
  const candidates: ThreadOutputCandidate[] = [];
  const add = (path: string, deleted: boolean, changedSince: string | null) => {
    if (OUTPUT_FILE.test(path) && !IGNORED_SEGMENT.test(path)) {
      candidates.push({ path, deleted, changedSince });
    }
  };
  for (const row of rows) {
    if (row.type === "file_change") {
      const changes = parseChanges(row.changes);
      if (changes.length > 0) {
        for (const change of changes) add(change.path, /delet/i.test(change.operation), null);
      } else if (row.fileName) {
        add(row.fileName, /delet/i.test(row.operation ?? ""), null);
      }
    } else if (row.type === "dynamic_tool") {
      if (row.inputPath && /html_(?:render|preview)$/.test(row.toolName ?? "")) {
        add(row.inputPath, false, null);
      }
    } else if (row.type === "command_execution" && row.startedAt) {
      for (const path of commandOutputPaths(`${row.command ?? ""}\n${row.output ?? ""}`)) {
        add(path, false, row.startedAt);
      }
    }
  }
  return candidates;
}

function parseChanges(json: string | null): Array<{ path: string; operation: string }> {
  if (!json) return [];
  try {
    const value: unknown = JSON.parse(json);
    if (!Array.isArray(value)) return [];
    return value.flatMap((change) =>
      change && typeof change.path === "string"
        ? [{ path: change.path, operation: String(change.operation ?? "") }]
        : [],
    );
  } catch {
    return [];
  }
}

/** Newest first, one row per file, only files that still exist. */
export async function existingThreadOutputs(
  candidates: ReadonlyArray<ThreadOutputCandidate>,
  cwd: string,
  host: { readonly platform: string; readonly home: string },
): Promise<ProjectThreadOutputFile[]> {
  const { platform, home } = host;
  const path = platform === "win32" ? NodePath.win32 : NodePath.posix;
  const caseless = platform === "win32" || platform === "darwin";
  const resolve = (raw: string) =>
    raw.startsWith("~/") || raw.startsWith("~\\")
      ? path.join(home, raw.slice(2))
      : path.resolve(cwd, raw);

  const seen = new Set<string>();
  // Long threads name the same files in many commands; stat each once.
  const statCache = new Map<string, NodeFS.Stats | null>();
  const files: ProjectThreadOutputFile[] = [];
  let stats = 0;
  for (let index = candidates.length - 1; index >= 0; index--) {
    if (files.length >= MAX_FILES || stats >= MAX_STATS) break;
    const candidate = candidates[index]!;
    const absolute = resolve(candidate.path);
    const key = caseless ? absolute.toLowerCase() : absolute;
    if (seen.has(key)) continue;
    if (candidate.deleted) {
      seen.add(key);
      continue;
    }
    let stat = statCache.get(key);
    if (stat === undefined) {
      stats++;
      stat = await NodeFSP.stat(absolute).catch(() => null);
      statCache.set(key, stat);
    }
    if (!stat?.isFile()) {
      if (candidate.changedSince === null) seen.add(key);
      continue;
    }
    // One second of slack for filesystems that round modification times.
    if (candidate.changedSince !== null) {
      const changedSince = Date.parse(candidate.changedSince);
      if (!Number.isFinite(changedSince) || stat.mtimeMs < changedSince - 1000) continue;
    }
    seen.add(key);
    const relative = path.relative(cwd, absolute);
    const inside =
      relative !== "" &&
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative);
    const name = path.basename(absolute);
    files.push({
      path: inside ? relative.split(path.sep).join("/") : absolute,
      name,
      extension: name.slice(name.lastIndexOf(".") + 1).toLowerCase(),
    });
  }
  return files;
}

export const listThreadOutputs = Effect.fn("listThreadOutputs")(function* (
  sql: SqlClient.SqlClient,
  input: ProjectListThreadOutputsInput,
  knownWorkspaces: KnownWorkspaces.KnownWorkspaces["Service"],
) {
  yield* knownWorkspaces
    .assertContains(input.cwd)
    .pipe(
      Effect.mapError(
        (cause) => new ProjectListThreadOutputsError({ message: cause.message, cause }),
      ),
    );
  const rows = yield* sql<ThreadOutputRow>`
    SELECT
      type,
      json_extract(payload_json, '$.fileName') AS "fileName",
      json_extract(payload_json, '$.changes') AS "changes",
      json_extract(payload_json, '$.operation') AS "operation",
      json_extract(payload_json, '$.toolName') AS "toolName",
      json_extract(payload_json, '$.input.path') AS "inputPath",
      substr(json_extract(payload_json, '$.input'), 1, 20000) AS "command",
      substr(json_extract(payload_json, '$.output'), 1, 20000) AS "output",
      json_extract(payload_json, '$.startedAt') AS "startedAt"
    FROM orchestration_v2_projection_turn_items
    WHERE thread_id = ${input.threadId}
      AND type IN ('file_change', 'dynamic_tool', 'command_execution')
      AND status NOT IN ('failed', 'cancelled', 'interrupted')
      AND json_valid(payload_json)
    ORDER BY ordinal
  `.pipe(
    NodeSqliteClient.readOnly,
    Effect.mapError(
      (cause) =>
        new ProjectListThreadOutputsError({ message: "Could not read the thread history.", cause }),
    ),
  );
  const host = { platform: yield* HostProcess.Platform, home: yield* HostProcess.HomeDirectory };
  const files = yield* Effect.tryPromise({
    try: () => existingThreadOutputs(threadOutputCandidates(rows), input.cwd, host),
    catch: (cause) =>
      new ProjectListThreadOutputsError({ message: "Could not check the output files.", cause }),
  });
  return { files };
});
