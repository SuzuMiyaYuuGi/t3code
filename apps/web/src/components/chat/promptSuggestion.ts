import type { OrchestrationLatestTurn, ThreadPromptSuggestion, TurnId } from "@t3tools/contracts";

export interface ComposerPromptSuggestionInput {
  readonly enabled: boolean;
  readonly prompt: string;
  /** Any semantic draft content other than prompt text: images, terminal/element/preview/review contexts. */
  readonly hasDraftAttachments: boolean;
  readonly suggestion: ThreadPromptSuggestion | null | undefined;
  readonly latestTurn: OrchestrationLatestTurn | null | undefined;
  readonly dismissedSourceTurnId: TurnId | null;
  readonly composerMenuOpen: boolean;
  readonly modelPickerOpen: boolean;
  readonly stashMenuOpen: boolean;
  readonly commandPaletteOpen: boolean;
  readonly hasApproval: boolean;
  readonly hasPendingUserInput: boolean;
  readonly hasActionablePlan: boolean;
  readonly projectSelectionRequired: boolean;
  readonly isConnecting: boolean;
}

/**
 * Keeps the composer presentation conservative: durable server state is shown
 * only for the latest completed turn and never competes with user-authored UI.
 */
export function resolveComposerPromptSuggestion(
  input: ComposerPromptSuggestionInput,
): Extract<ThreadPromptSuggestion, { status: "ready" }> | null {
  const suggestion = input.suggestion;
  if (
    !input.enabled ||
    input.prompt.length > 0 ||
    input.hasDraftAttachments ||
    suggestion?.status !== "ready" ||
    input.latestTurn?.state !== "completed" ||
    input.latestTurn.turnId !== suggestion.sourceTurnId ||
    input.dismissedSourceTurnId === suggestion.sourceTurnId ||
    input.composerMenuOpen ||
    input.modelPickerOpen ||
    input.stashMenuOpen ||
    input.commandPaletteOpen ||
    input.hasApproval ||
    input.hasPendingUserInput ||
    input.hasActionablePlan ||
    input.projectSelectionRequired ||
    input.isConnecting
  ) {
    return null;
  }
  return suggestion;
}

export function canAcceptComposerPromptSuggestionKey(input: {
  readonly key: "ArrowRight" | "Tab";
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly suggestionVisible: boolean;
}): boolean {
  return (
    input.suggestionVisible &&
    !input.altKey &&
    !input.ctrlKey &&
    !input.metaKey &&
    !input.shiftKey &&
    (input.key === "ArrowRight" || input.key === "Tab")
  );
}
