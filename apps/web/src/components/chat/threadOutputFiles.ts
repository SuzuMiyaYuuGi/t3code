import type { ThreadStructureVisibleTurnItem } from "@t3tools/client-runtime/state/models";

// Documents, slides, sheets and images a person would hand on, not source code.
const OUTPUT_EXTENSIONS = new Set(
  (
    "html htm pdf doc docx xls xlsx csv ppt pptx odt ods odp rtf md txt " +
    "png jpg jpeg gif webp svg mp4 mp3 wav zip"
  ).split(" "),
);

export interface ThreadOutputFile {
  /** As the agent named it: relative to the thread folder, or absolute. */
  readonly path: string;
  readonly name: string;
  readonly extension: string;
}

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};

/** One spelling per file: `/` separators, and relative when it sits in the thread folder. */
function fileKey(path: string, cwd: string) {
  const slashed = path.replace(/\\/g, "/");
  const root = `${cwd.replace(/\\/g, "/").replace(/\/+$/, "")}/`;
  // Windows and macOS folders match case-insensitively; a false match only merges two rows.
  return slashed.toLowerCase().startsWith(root.toLowerCase())
    ? slashed.slice(root.length)
    : slashed;
}

/**
 * Output files the thread's loaded turns wrote, newest first. A file the agent later
 * deleted drops out. Files made only by shell commands are not reported as changes.
 */
export function deriveThreadOutputFiles(
  rows: ReadonlyArray<ThreadStructureVisibleTurnItem>,
  cwd: string,
): ThreadOutputFile[] {
  const latest = new Map<string, ThreadOutputFile | null>();
  const record = (path: string, deleted: boolean) => {
    const key = fileKey(path, cwd);
    const name = key.slice(key.lastIndexOf("/") + 1);
    const extension = extensionOf(name);
    if (!OUTPUT_EXTENSIONS.has(extension)) return;
    // Re-inserting moves the file to the end, so the map stays in order of last write.
    latest.delete(key);
    latest.set(key, deleted ? null : { path: key, name, extension });
  };
  for (const { item } of rows) {
    if (item.type === "file_change") {
      if (item.changes?.length) {
        for (const change of item.changes) record(change.path, /delet/i.test(change.operation));
      } else {
        record(item.fileName, false);
      }
    } else if (item.type === "checkpoint") {
      for (const file of item.files) record(file.path, /delet/i.test(file.kind));
    }
  }
  return [...latest.values()].filter((file) => file !== null).reverse();
}
