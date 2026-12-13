import type { ThreadStructureVisibleTurnItem } from "@t3tools/client-runtime/state/models";
import { describe, expect, it } from "vite-plus/test";

import { deriveThreadOutputFiles } from "./threadOutputFiles";

const row = (item: Record<string, unknown>) =>
  ({ item }) as unknown as ThreadStructureVisibleTurnItem;
const change = (path: string, operation = "add") =>
  row({ type: "file_change", fileName: path, changes: [{ operation, path }] });

describe("deriveThreadOutputFiles", () => {
  it("lists document outputs newest first, once each, relative to the thread folder", () => {
    const files = deriveThreadOutputFiles(
      [
        change("D:\\work\\deck.html"),
        change("src/app.ts"),
        row({ type: "file_change", fileName: "notes.md" }),
        row({
          type: "checkpoint",
          files: [{ path: "report.PDF", kind: "added", additions: 0, deletions: 0 }],
        }),
        change("D:/work/deck.html", "update"),
        change("C:\\Users\\me\\Desktop\\summary.docx"),
      ],
      "D:\\work",
    );
    expect(files.map((file) => file.path)).toEqual([
      "C:/Users/me/Desktop/summary.docx",
      "deck.html",
      "report.PDF",
      "notes.md",
    ]);
    expect(files[2]).toMatchObject({ name: "report.PDF", extension: "pdf" });
  });

  it("drops a file the agent deleted later", () => {
    const files = deriveThreadOutputFiles(
      [
        change("out/sheet.xlsx"),
        row({
          type: "checkpoint",
          files: [{ path: "out/sheet.xlsx", kind: "deleted", additions: 0, deletions: 1 }],
        }),
      ],
      "/home/me/project",
    );
    expect(files).toEqual([]);
  });
});
