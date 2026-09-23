import { describe, expect, it } from "vite-plus/test";

import { suggestForkBranchName } from "./threadFork";

describe("suggestForkBranchName", () => {
  it("prefers the source branch and falls back to a slug of the title", () => {
    expect(suggestForkBranchName({ sourceBranch: "feat/Login Page", sourceTitle: "x" })).toBe(
      "fork/feat-login-page",
    );
    expect(suggestForkBranchName({ sourceBranch: null, sourceTitle: "แก้บั๊ก sidebar!!" })).toBe(
      "fork/แก้บั๊ก-sidebar",
    );
    expect(suggestForkBranchName({ sourceBranch: null, sourceTitle: "???" })).toBe("fork/thread");
  });
});
