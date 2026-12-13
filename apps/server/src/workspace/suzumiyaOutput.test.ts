import { describe, expect, it } from "@effect/vitest";

import { numberedName, shareSafeName, suzumiyaFilesRoot } from "./suzumiyaOutput.ts";

describe("suzumiyaFilesRoot", () => {
  it("prefers the configured root, then the platform default", () => {
    expect(suzumiyaFilesRoot({ T3_SUZUMIYA_FILES_ROOT: " S:\\ " }, "win32")).toBe("S:\\");
    expect(suzumiyaFilesRoot({}, "win32")).toBe("\\\\miniyuugi\\Shared");
    expect(suzumiyaFilesRoot({}, "linux")).toBe("/mnt/yuugi-shared");
  });
});

describe("shareSafeName", () => {
  it("replaces characters NTFS refuses and trailing dots", () => {
    expect(shareSafeName('a:b/c\\d*e?"f<g>h|i', "x")).toBe("a_b_c_d_e__f_g_h_i");
    expect(shareSafeName("report. ", "x")).toBe("report");
    expect(shareSafeName("../..", "x")).toBe(".._");
  });

  it("falls back for empty and reserved device names", () => {
    expect(shareSafeName("...", "Project")).toBe("Project");
    expect(shareSafeName("CON", "Project")).toBe("Project");
    expect(shareSafeName("nul.txt", "file")).toBe("file");
    expect(shareSafeName("ไฟล์รายงาน", "x")).toBe("ไฟล์รายงาน");
  });
});

describe("numberedName", () => {
  it("numbers before the extension", () => {
    expect(numberedName("deck.html", 0)).toBe("deck.html");
    expect(numberedName("deck.html", 2)).toBe("deck (2).html");
    expect(numberedName("README", 1)).toBe("README (1)");
    expect(numberedName(".env", 1)).toBe(".env (1)");
  });
});
