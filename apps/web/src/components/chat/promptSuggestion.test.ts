import { describe, expect, it } from "vite-plus/test";
import { TurnId } from "@t3tools/contracts";

import {
  canAcceptComposerPromptSuggestionKey,
  resolveComposerPromptSuggestion,
  type ComposerPromptSuggestionInput,
} from "./promptSuggestion";

const sourceTurnId = TurnId.make("turn-ready");
const ready = {
  status: "ready" as const,
  sourceTurnId,
  suggestion: "ตรวจสอบผลทดสอบแล้วแก้ข้อผิดพลาดที่เหลือ",
  requestedAt: "2026-08-21T00:00:00.000Z",
  generatedAt: "2026-08-21T00:00:01.000Z",
};
const base: ComposerPromptSuggestionInput = {
  enabled: true,
  prompt: "",
  hasDraftAttachments: false,
  suggestion: ready,
  latestTurn: {
    turnId: sourceTurnId,
    state: "completed",
    requestedAt: "2026-08-21T00:00:00.000Z",
    startedAt: "2026-08-21T00:00:00.000Z",
    completedAt: "2026-08-21T00:00:01.000Z",
    assistantMessageId: null,
  },
  dismissedSourceTurnId: null,
  composerMenuOpen: false,
  modelPickerOpen: false,
  stashMenuOpen: false,
  commandPaletteOpen: false,
  hasApproval: false,
  hasPendingUserInput: false,
  hasActionablePlan: false,
  projectSelectionRequired: false,
  isConnecting: false,
};

describe("resolveComposerPromptSuggestion", () => {
  it("shows an internationalized ready suggestion for the latest completed turn", () => {
    expect(resolveComposerPromptSuggestion(base)?.suggestion).toBe(ready.suggestion);
    expect(
      resolveComposerPromptSuggestion({
        ...base,
        suggestion: { ...ready, suggestion: "راجع الاختبارات ثم أصلح المشكلة" },
      })?.suggestion,
    ).toBe("راجع الاختبارات ثم أصلح المشكلة");
  });

  it.each([
    ["disabled", { enabled: false }],
    ["user draft", { prompt: "my draft" }],
    ["attachment-only draft", { hasDraftAttachments: true }],
    ["local dismissal", { dismissedSourceTurnId: sourceTurnId }],
    ["composer menu", { composerMenuOpen: true }],
    ["model picker", { modelPickerOpen: true }],
    ["stash menu", { stashMenuOpen: true }],
    ["command palette", { commandPaletteOpen: true }],
    ["approval", { hasApproval: true }],
    ["user input", { hasPendingUserInput: true }],
    ["actionable plan", { hasActionablePlan: true }],
    ["project picker", { projectSelectionRequired: true }],
    ["connecting", { isConnecting: true }],
  ] as const)("hides during %s", (_, patch) => {
    expect(resolveComposerPromptSuggestion({ ...base, ...patch })).toBeNull();
  });

  it("rejects generating and stale source turns, including a projected live update", () => {
    expect(
      resolveComposerPromptSuggestion({
        ...base,
        suggestion: {
          status: "generating",
          sourceTurnId,
          requestedAt: ready.requestedAt,
        },
      }),
    ).toBeNull();
    expect(
      resolveComposerPromptSuggestion({
        ...base,
        latestTurn: { ...base.latestTurn!, turnId: TurnId.make("turn-new") },
      }),
    ).toBeNull();
    const nextSourceTurnId = TurnId.make("turn-new");
    expect(
      resolveComposerPromptSuggestion({
        ...base,
        suggestion: { ...ready, sourceTurnId: nextSourceTurnId },
        latestTurn: { ...base.latestTurn!, turnId: nextSourceTurnId },
        dismissedSourceTurnId: sourceTurnId,
      })?.sourceTurnId,
    ).toBe(nextSourceTurnId);
  });

  it("preserves long text without truncating data", () => {
    const suggestion = `ตรวจสอบ ${"รายละเอียด ".repeat(40)}`.trim();
    expect(
      resolveComposerPromptSuggestion({ ...base, suggestion: { ...ready, suggestion } })
        ?.suggestion,
    ).toBe(suggestion);
  });
});

describe("canAcceptComposerPromptSuggestionKey", () => {
  it.each(["Tab", "ArrowRight"] as const)("accepts an unmodified %s", (key) => {
    expect(
      canAcceptComposerPromptSuggestionKey({
        key,
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        suggestionVisible: true,
      }),
    ).toBe(true);
  });

  it("preserves Shift+Tab and modified browser shortcuts", () => {
    expect(
      canAcceptComposerPromptSuggestionKey({
        key: "Tab",
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        shiftKey: true,
        suggestionVisible: true,
      }),
    ).toBe(false);
    expect(
      canAcceptComposerPromptSuggestionKey({
        key: "ArrowRight",
        altKey: false,
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
        suggestionVisible: true,
      }),
    ).toBe(false);
  });

  // ChatComposer renders the ghost and gates Tab/ArrowRight from the same
  // resolver result, so a hidden suggestion can never be accepted by key.
  it.each([
    ["attachment-only draft", { hasDraftAttachments: true }],
    ["user draft", { prompt: "typed" }],
    ["disabled setting", { enabled: false }],
    ["approval", { hasApproval: true }],
    ["pending user input", { hasPendingUserInput: true }],
  ] as const)("refuses keyboard acceptance while hidden by %s", (_label, override) => {
    const visible = resolveComposerPromptSuggestion({ ...base, ...override }) !== null;

    expect(visible).toBe(false);
    for (const key of ["Tab", "ArrowRight"] as const) {
      expect(
        canAcceptComposerPromptSuggestionKey({
          key,
          altKey: false,
          ctrlKey: false,
          metaKey: false,
          shiftKey: false,
          suggestionVisible: visible,
        }),
      ).toBe(false);
    }
  });
});
