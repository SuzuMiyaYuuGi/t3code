import { describe, expect, it } from "vite-plus/test";

import { shouldRequestPromptSuggestion } from "./ProviderRuntimeIngestion.ts";

const eligible = {
  lifecycleAccepted: true,
  completedSuccessfully: true,
  isTopLevel: true,
  provider: "cursor",
  hasPendingApprovals: false,
  hasPendingUserInput: false,
} as const;

describe("prompt suggestion completion eligibility", () => {
  it("accepts only a successful settled top-level turn on a fallback provider", () => {
    expect(shouldRequestPromptSuggestion(eligible)).toBe(true);
  });

  it.each([
    ["codex (in-turn instruction)", { provider: "codex" }],
    ["claudeAgent (in-turn instruction)", { provider: "claudeAgent" }],
    ["stale lifecycle", { lifecycleAccepted: false }],
    ["failed turn", { completedSuccessfully: false }],
    ["subagent", { isTopLevel: false }],
    ["approval", { hasPendingApprovals: true }],
    ["user input", { hasPendingUserInput: true }],
  ])("rejects %s completions", (_label, patch) => {
    expect(shouldRequestPromptSuggestion({ ...eligible, ...patch })).toBe(false);
  });
});
