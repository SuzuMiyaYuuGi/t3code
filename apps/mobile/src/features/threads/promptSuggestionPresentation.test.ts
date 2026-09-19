import { describe, expect, it } from "vite-plus/test";

import { ThreadId, TurnId } from "@t3tools/contracts";

import {
  deriveMobilePromptSuggestionPresentation,
  promptSuggestionDismissalKey,
  shouldDismissPromptSuggestionOnDraftChange,
} from "./promptSuggestionPresentation";

const threadId = ThreadId.make("thread-a");
const otherThreadId = ThreadId.make("thread-b");
const sourceTurnId = TurnId.make("turn-1");
const thaiSuggestion = "ตรวจสอบผลทดสอบทั้งหมด แล้วแก้ไขกรณีที่ยังล้มเหลว";
const readySuggestion = { sourceTurnId, suggestion: thaiSuggestion };

const visibleInput = {
  threadId,
  promptSuggestion: readySuggestion,
  dismissedKeys: new Set<string>(),
  draftMessage: "",
  draftAttachmentCount: 0,
  hasPendingApproval: false,
  hasPendingUserInput: false,
  hasActionableProposedPlan: false,
  hasActiveWork: false,
  queueCount: 0,
};

describe("deriveMobilePromptSuggestionPresentation", () => {
  it("presents a ready Thai suggestion with its complete screen-reader label", () => {
    expect(deriveMobilePromptSuggestionPresentation(visibleInput)).toEqual({
      sourceTurnId,
      suggestion: thaiSuggestion,
      canExpand: false,
      accessibilityLabel: `Suggested next prompt: ${thaiSuggestion}`,
    });
  });

  it("marks long and RTL text as expandable without truncating accessible content", () => {
    const suggestion = `راجع نتائج الاختبارات ثم ${"أكمل إصلاح المشكلات المتبقية ".repeat(8)}`;
    const result = deriveMobilePromptSuggestionPresentation({
      ...visibleInput,
      promptSuggestion: { ...readySuggestion, suggestion },
    });

    expect(result?.canExpand).toBe(true);
    expect(result?.suggestion).toBe(suggestion);
    expect(result?.accessibilityLabel).toContain(suggestion);
  });

  it.each([
    ["draft text", { draftMessage: "already typing" }],
    ["an attachment", { draftAttachmentCount: 1 }],
    ["approval", { hasPendingApproval: true }],
    ["user input", { hasPendingUserInput: true }],
    ["actionable plan", { hasActionableProposedPlan: true }],
    ["active work", { hasActiveWork: true }],
    ["queued work", { queueCount: 1 }],
  ])("hides for %s conflicts", (_label, override) => {
    expect(deriveMobilePromptSuggestionPresentation({ ...visibleInput, ...override })).toBeNull();
  });

  it("keeps a dismissed source turn hidden but shows a newer live suggestion", () => {
    const dismissedKeys = new Set([promptSuggestionDismissalKey(threadId, sourceTurnId)]);
    expect(deriveMobilePromptSuggestionPresentation({ ...visibleInput, dismissedKeys })).toBeNull();

    const nextTurnId = TurnId.make("turn-2");
    expect(
      deriveMobilePromptSuggestionPresentation({
        ...visibleInput,
        dismissedKeys,
        promptSuggestion: { ...readySuggestion, sourceTurnId: nextTurnId },
      })?.sourceTurnId,
    ).toBe(nextTurnId);
  });

  it("scopes dismissal to its own thread so navigating away and back keeps it hidden", () => {
    const dismissedKeys = new Set([promptSuggestionDismissalKey(threadId, sourceTurnId)]);

    // Thread B never dismissed this turn, so its own suggestion still shows.
    expect(
      deriveMobilePromptSuggestionPresentation({
        ...visibleInput,
        threadId: otherThreadId,
        dismissedKeys,
      })?.sourceTurnId,
    ).toBe(sourceTurnId);

    // Returning to thread A keeps the earlier dismissal.
    expect(deriveMobilePromptSuggestionPresentation({ ...visibleInput, dismissedKeys })).toBeNull();
  });
});

describe("shouldDismissPromptSuggestionOnDraftChange", () => {
  it("dismisses when the user begins typing", () => {
    expect(
      shouldDismissPromptSuggestionOnDraftChange({
        currentDraft: "",
        nextDraft: "เ",
        promptSuggestion: readySuggestion,
      }),
    ).toBe(true);
  });

  it("does not dismiss for a no-op, cleared draft, or missing suggestion", () => {
    expect(
      shouldDismissPromptSuggestionOnDraftChange({
        currentDraft: "",
        nextDraft: "",
        promptSuggestion: readySuggestion,
      }),
    ).toBe(false);
    expect(
      shouldDismissPromptSuggestionOnDraftChange({
        currentDraft: "text",
        nextDraft: "",
        promptSuggestion: readySuggestion,
      }),
    ).toBe(false);
    expect(
      shouldDismissPromptSuggestionOnDraftChange({
        currentDraft: "",
        nextDraft: "x",
        promptSuggestion: null,
      }),
    ).toBe(false);
  });
});
