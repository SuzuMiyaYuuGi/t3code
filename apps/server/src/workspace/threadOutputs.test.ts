// oxlint-disable effecttsgo/node-builtin-import -- builds a real folder tree to stat.
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import { afterEach, describe, expect, it } from "@effect/vitest";

import {
  commandOutputPaths,
  existingThreadOutputs,
  threadOutputCandidates,
  type ThreadOutputRow,
} from "./threadOutputs.ts";

const row = (fields: Partial<ThreadOutputRow> & { type: string }): ThreadOutputRow => ({
  fileName: null,
  changes: null,
  operation: null,
  toolName: null,
  inputPath: null,
  command: null,
  output: null,
  startedAt: null,
  ...fields,
});

describe("commandOutputPaths", () => {
  it("finds quoted and bare output paths, skipping URLs, code and network paths", () => {
    expect(
      commandOutputPaths(
        `python make_deck.py --out "D:\\T3 Code\\out\\Deck Final.pptx" && cp notes.md docs/report.pdf\n` +
          `Saved to slides/index.html. See https://example.com/page.html and //host/x.pdf ` +
          `node build.mjs src/app.ts \\\\server\\share\\y.docx`,
      ),
    ).toEqual([
      "D:\\T3 Code\\out\\Deck Final.pptx",
      "notes.md",
      "docs/report.pdf",
      "slides/index.html",
    ]);
  });
});

describe("threadOutputCandidates", () => {
  it("keeps documents from writes, rendered pages and commands, and drops code and agent files", () => {
    const candidates = threadOutputCandidates([
      row({
        type: "file_change",
        changes: JSON.stringify([
          { path: "/w/report.md", operation: "add" },
          { path: "/w/src/app.ts", operation: "add" },
        ]),
      }),
      row({ type: "file_change", fileName: "/home/u/.claude/memory/x.md" }),
      row({ type: "file_change", fileName: "/w/old.md", changes: "[]" }),
      row({
        type: "file_change",
        changes: JSON.stringify([{ path: "/w/old.md", operation: "delete" }]),
      }),
      row({ type: "dynamic_tool", toolName: "mcp__t3-code__html_render", inputPath: "/s/a.html" }),
      row({ type: "dynamic_tool", toolName: "Read", inputPath: "/w/input.pdf" }),
      row({
        type: "command_execution",
        command: "soffice --convert-to pdf deck.pptx",
        startedAt: "2026-12-13T00:00:00Z",
      }),
    ]);
    expect(candidates).toEqual([
      { path: "/w/report.md", deleted: false, changedSince: null },
      { path: "/w/old.md", deleted: false, changedSince: null },
      { path: "/w/old.md", deleted: true, changedSince: null },
      { path: "/s/a.html", deleted: false, changedSince: null },
      { path: "deck.pptx", deleted: false, changedSince: "2026-12-13T00:00:00Z" },
    ]);
  });
});

describe("existingThreadOutputs", () => {
  let root: string | null = null;
  afterEach(async () => {
    if (root) await NodeFSP.rm(root, { recursive: true, force: true });
    root = null;
  });

  it("lists existing files newest first, once each, and ignores files a command only read", async () => {
    root = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "t3-outputs-"));
    const cwd = NodePath.join(root, "work");
    const outside = NodePath.join(root, "scratch", "page.html");
    await NodeFSP.mkdir(NodePath.join(cwd, "docs"), { recursive: true });
    await NodeFSP.mkdir(NodePath.dirname(outside), { recursive: true });
    for (const file of ["docs/report.md", "deck.pptx", "input.pdf"]) {
      await NodeFSP.writeFile(NodePath.join(cwd, file), "x");
    }
    await NodeFSP.writeFile(outside, "x");
    const old = 1_577_836_800; // 2020-01-01T00:00:00Z in seconds
    await NodeFSP.utimes(NodePath.join(cwd, "input.pdf"), old, old);

    const files = await existingThreadOutputs(
      [
        { path: "docs/report.md", deleted: false, changedSince: null },
        { path: "gone.md", deleted: false, changedSince: null },
        { path: outside, deleted: false, changedSince: null },
        { path: "input.pdf", deleted: false, changedSince: "2026-01-01T00:00:00Z" },
        { path: "deck.pptx", deleted: false, changedSince: "2020-06-01T00:00:00Z" },
        { path: NodePath.join(cwd, "docs", "report.md"), deleted: false, changedSince: null },
      ],
      cwd,
      { platform: NodePath.sep === "\\" ? "win32" : "linux", home: NodeOS.homedir() },
    );

    expect(files).toEqual([
      { path: "docs/report.md", name: "report.md", extension: "md" },
      { path: "deck.pptx", name: "deck.pptx", extension: "pptx" },
      { path: outside, name: "page.html", extension: "html" },
    ]);
  });
});
