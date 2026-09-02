import { describe, expect, it } from "vite-plus/test";

import {
  appendFileReferencesToPrompt,
  isComposerImageDrop,
  workspaceRelativeDropPath,
} from "./droppedFilePath";

describe("isComposerImageDrop", () => {
  it("keeps supported images on the inline attachment path", () => {
    expect(isComposerImageDrop({ type: "image/png" })).toBe(true);
    expect(isComposerImageDrop({ type: "application/pdf" })).toBe(false);
    expect(isComposerImageDrop({ type: "" })).toBe(false);
  });
});

describe("workspaceRelativeDropPath", () => {
  it("references a file inside the project relatively", () => {
    expect(workspaceRelativeDropPath("C:\\repo\\apps\\web\\main.ts", "C:\\repo")).toBe(
      "apps/web/main.ts",
    );
    expect(workspaceRelativeDropPath("/repo/src/main.ts", "/repo/")).toBe("src/main.ts");
  });

  it("ignores drive-letter case on Windows paths", () => {
    expect(workspaceRelativeDropPath("c:\\Repo\\notes.md", "C:\\repo")).toBe("notes.md");
  });

  it("keeps an absolute path for files outside the project", () => {
    expect(workspaceRelativeDropPath("/tmp/report.pdf", "/repo")).toBe("/tmp/report.pdf");
    expect(workspaceRelativeDropPath("/tmp/report.pdf", null)).toBe("/tmp/report.pdf");
  });
});

describe("appendFileReferencesToPrompt", () => {
  const serialize = (path: string) => `[file](${path})`;
  const reference = (path: string) => ({ id: path, path, name: path });

  it("returns the prompt untouched when nothing is attached", () => {
    expect(appendFileReferencesToPrompt("read this", [], serialize)).toBe("read this");
  });

  it("puts the links in their own block under the prompt", () => {
    expect(
      appendFileReferencesToPrompt("read this", [reference("a.ts"), reference("b.ts")], serialize),
    ).toBe("read this\n\n[file](a.ts) [file](b.ts)");
  });

  it("sends only the links when the prompt is empty", () => {
    expect(appendFileReferencesToPrompt("   ", [reference("a.ts")], serialize)).toBe(
      "[file](a.ts)",
    );
  });
});
