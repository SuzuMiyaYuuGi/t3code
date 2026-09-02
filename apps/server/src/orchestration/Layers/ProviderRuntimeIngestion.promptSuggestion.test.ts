import { describe, expect, it } from "vite-plus/test";

import { shouldRequestPromptSuggestion } from "./ProviderRuntimeIngestion.ts";

const eligible = {
  lifecycleAccepted: true,
  completedSuccessfully: true,
  isTopLevel: true,
  enabled: true,
  hasPendingApprovals: false,
  hasPendingUserInput: false,
  hasMeaningfulAssistantResult: true,
  hasActionablePlan: false,
} as const;

describe("prompt suggestion completion eligibility", () => {
  it("accepts only a successful settled top-level result", () => {
    expect(shouldRequestPromptSuggestion(eligible)).toBe(true);
  });

  it.each([
    ["disabled", { enabled: false }],
    ["stale lifecycle", { lifecycleAccepted: false }],
    ["failed turn", { completedSuccessfully: false }],
    ["subagent", { isTopLevel: false }],
    ["approval", { hasPendingApprovals: true }],
    ["user input", { hasPendingUserInput: true }],
    ["empty result", { hasMeaningfulAssistantResult: false }],
    ["actionable plan", { hasActionablePlan: true }],
  ])("rejects %s completions", (_label, patch) => {
    expect(shouldRequestPromptSuggestion({ ...eligible, ...patch })).toBe(false);
  });
});
