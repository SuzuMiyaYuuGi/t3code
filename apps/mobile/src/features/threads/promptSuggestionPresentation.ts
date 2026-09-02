import type { ThreadId, ThreadPromptSuggestion, TurnId } from "@t3tools/contracts";

/** Dismissals are keyed by thread so navigating away and back keeps them. */
export type DismissedPromptSuggestionKey = `${ThreadId}:${TurnId}`;

export function promptSuggestionDismissalKey(
  threadId: ThreadId,
  sourceTurnId: TurnId,
): DismissedPromptSuggestionKey {
  return `${threadId}:${sourceTurnId}`;
}

export interface MobilePromptSuggestionPresentation {
  readonly sourceTurnId: TurnId;
  readonly suggestion: string;
  readonly canExpand: boolean;
  readonly accessibilityLabel: string;
}

export function deriveMobilePromptSuggestionPresentation(input: {
  readonly enabled: boolean;
  readonly threadId: ThreadId;
  readonly promptSuggestion: ThreadPromptSuggestion | null | undefined;
  /** Latest completed turn, when the client knows it; a stale suggestion is hidden. */
  readonly latestCompletedTurnId: TurnId | null | undefined;
  readonly dismissedKeys: ReadonlySet<string>;
  readonly draftMessage: string;
  readonly draftAttachmentCount: number;
  readonly hasPendingApproval: boolean;
  readonly hasPendingUserInput: boolean;
  readonly hasActionableProposedPlan: boolean;
  readonly hasActiveWork: boolean;
  readonly queueCount: number;
}): MobilePromptSuggestionPresentation | null {
  const promptSuggestion = input.promptSuggestion;
  if (
    !input.enabled ||
    !promptSuggestion ||
    promptSuggestion.status !== "ready" ||
    (input.latestCompletedTurnId != null &&
      promptSuggestion.sourceTurnId !== input.latestCompletedTurnId) ||
    input.dismissedKeys.has(
      promptSuggestionDismissalKey(input.threadId, promptSuggestion.sourceTurnId),
    ) ||
    input.draftMessage.length > 0 ||
    input.draftAttachmentCount > 0 ||
    input.hasPendingApproval ||
    input.hasPendingUserInput ||
    input.hasActionableProposedPlan ||
    input.hasActiveWork ||
    input.queueCount > 0
  ) {
    return null;
  }

  return {
    sourceTurnId: promptSuggestion.sourceTurnId,
    suggestion: promptSuggestion.suggestion,
    canExpand: promptSuggestion.suggestion.length > 160,
    accessibilityLabel: `Suggested next prompt: ${promptSuggestion.suggestion}`,
  };
}

export function shouldDismissPromptSuggestionOnDraftChange(input: {
  readonly currentDraft: string;
  readonly nextDraft: string;
  readonly promptSuggestion: ThreadPromptSuggestion | null | undefined;
}): boolean {
  return (
    input.promptSuggestion?.status === "ready" &&
    input.nextDraft !== input.currentDraft &&
    input.nextDraft.length > 0
  );
}
