import type { ClientSettings } from "@t3tools/contracts/settings";
import type { AssistantCitation, OrchestrationCheckpointNavigationState } from "@t3tools/contracts";
import {
  serializeAssistantCitation,
  withAssistantCitationComment,
} from "@t3tools/shared/assistantCitations";
import { detectComposerTrigger, type ComposerTrigger } from "@t3tools/shared/composerTrigger";
import {
  splitPromptIntoComposerSegments,
  type ComposerPromptSegment,
} from "./composer-editor-mentions";

export type ComposerTriggerKind = "path" | "pull-request" | "slash-command" | "skill";
export type ComposerSlashCommand = "model" | "plan" | "default" | "undo" | "redo";
export type CheckpointNavigationCommand = "undo" | "redo" | "jump";

export function checkpointNavigationConfirmationMessage(input: {
  command: CheckpointNavigationCommand;
  capability: OrchestrationCheckpointNavigationState["capability"];
  turnCount?: number;
}): string | null {
  if (input.command === "redo") {
    return null;
  }
  if (input.capability !== "branching") {
    const target =
      input.command === "jump"
        ? `checkpoint ${input.turnCount ?? "selected"}`
        : "the previous checkpoint";
    return [
      `Restore workspace files from ${target}?`,
      "Only workspace files will be restored. Chat history will NOT be reverted.",
      "The provider may still remember the later conversation and changes.",
    ].join("\n");
  }
  if (input.command === "jump") {
    return [
      `Revert this thread to checkpoint ${input.turnCount}?`,
      "Newer messages and turn diffs will be hidden until you redo them.",
    ].join("\n");
  }
  return null;
}

export function resolveCheckpointNavigationDisabledReason(input: {
  command: CheckpointNavigationCommand;
  threadCreated: boolean;
  reconnectLabel: string | null;
  busy: boolean;
  locallyNavigating: boolean;
  navigation: OrchestrationCheckpointNavigationState | undefined;
}): string | null {
  if (!input.threadCreated) {
    return "Checkpoint navigation is available after the thread is created.";
  }
  if (input.reconnectLabel !== null) {
    return `Reconnect ${input.reconnectLabel} before using /${input.command}.`;
  }
  if (input.navigation?.isNavigating || input.locallyNavigating) {
    return "Checkpoint navigation is already in progress.";
  }
  if (input.busy) {
    return "Interrupt the current turn before navigating checkpoints.";
  }
  if (!input.navigation) {
    return "Checkpoint navigation availability has not loaded yet.";
  }
  if (input.navigation.latestCheckpointBlockingStatus === "pending") {
    return "The latest checkpoint is still pending.";
  }
  if (input.navigation.latestCheckpointBlockingStatus === "contended") {
    return "The latest checkpoint could not be captured because the workspace changed.";
  }
  if (input.command === "redo" && input.navigation.capability !== "branching") {
    return "This provider cannot preserve conversation branches for redo.";
  }
  if (
    input.command !== "jump" &&
    !(input.command === "undo" ? input.navigation.canUndo : input.navigation.canRedo)
  ) {
    return `No ready checkpoint is available to ${input.command}.`;
  }
  return null;
}
export type ComposerSubmissionIntent = "foreground" | "background" | "alternate";

export {
  detectComposerTrigger,
  type ComposerTrigger,
  type ComposerTriggerKind,
} from "@t3tools/shared/composerTrigger";
export type ComposerSlashCommand = "model" | "undo" | "redo" | "side" | "btw" | "clear";
export type CheckpointNavigationCommand = "undo" | "redo" | "jump";

export function checkpointNavigationConfirmationMessage(input: {
  command: CheckpointNavigationCommand;
  capability: OrchestrationV2CheckpointNavigationState["capability"];
  turnCount?: number;
}): string | null {
  if (input.command === "redo") return null;
  if (input.capability !== "branching") {
    const target =
      input.command === "jump"
        ? `checkpoint ${input.turnCount ?? "selected"}`
        : "the previous checkpoint";
    return [
      `Restore workspace files from ${target}?`,
      "Only workspace files will be restored. Chat history will NOT be reverted.",
      "The provider may still remember the later conversation and changes.",
    ].join("\n");
  }
  if (input.command === "jump") {
    return [
      `Revert this thread to checkpoint ${input.turnCount}?`,
      "Newer messages and turn diffs will be hidden until you redo them.",
    ].join("\n");
  }
  return null;
}

export function resolveCheckpointNavigationDisabledReason(
  input: {
    command: CheckpointNavigationCommand;
    threadCreated: boolean;
    reconnectLabel: string | null;
    busy: boolean;
    locallyNavigating: boolean;
    navigation: OrchestrationV2CheckpointNavigationState | undefined;
  },
  resolve: MessageResolver,
): string | null {
  const { command } = input;
  if (!input.threadCreated)
    return resolve(msg("Checkpoint navigation is available after the thread is created."));
  if (input.reconnectLabel !== null)
    return resolve(msg`Reconnect ${{ label: input.reconnectLabel }} before using /${{ command }}.`);
  if (input.navigation?.isNavigating || input.locallyNavigating)
    return resolve(msg("Checkpoint navigation is already in progress."));
  if (input.busy) return resolve(msg("Interrupt the current turn before navigating checkpoints."));
  if (!input.navigation)
    return resolve(msg("Checkpoint navigation availability has not loaded yet."));
  if (input.navigation.latestCheckpointBlockingStatus === "pending")
    return resolve(msg("The latest checkpoint is still pending."));
  if (input.navigation.latestCheckpointBlockingStatus === "contended")
    return resolve(
      msg("The latest checkpoint could not be captured because the workspace changed."),
    );
  if (command === "redo" && input.navigation.capability !== "branching")
    return resolve(msg("This provider cannot preserve conversation branches for redo."));
  if (
    command !== "jump" &&
    !(command === "undo" ? input.navigation.canUndo : input.navigation.canRedo)
  )
    return resolve(msg`No ready checkpoint is available to ${{ command }}.`);
  return null;
}
export type ComposerSubmissionIntent = "foreground" | "background" | "next" | "alternate";

export function isPathSuggestionCurrent(
  searchTarget: ComposerPathSearchTarget,
  trigger: ComposerTrigger | null,
  environmentId: EnvironmentId | null,
  cwd: string | null,
) {
  return (
    trigger?.kind === "path" &&
    searchTarget.environmentId === environmentId &&
    searchTarget.cwd === cwd &&
    searchTarget.query === trigger.query.trim()
  );
}

export function formatAssistantCitationForComposer(citation: AssistantCitation, comment = "") {
  return `${serializeAssistantCitation(withAssistantCitationComment(citation, comment))} `;
}

export function composerRequiresModifier(
  sendShortcut: ClientSettings["sendShortcut"] | undefined,
  prompt: string,
) {
  return (
    sendShortcut === "mod-enter" ||
    (sendShortcut === "mod-enter-multiline" && /[\r\n]/.test(prompt))
  );
}

export function composerSubmissionIntentForKey(input: {
  event: ShortcutEventLike & { isComposing?: boolean; keyCode?: number; repeat?: boolean };
  keybindings: ResolvedKeybindingsConfig;
  /** The when-clause context ChatView's shortcut listeners see, so both resolve Enter alike. */
  context: Partial<ShortcutMatchContext> | (() => Partial<ShortcutMatchContext>);
  platform?: string;
  isSoftwareKeyboardOpen: boolean;
  /** Whether the client can show a software keyboard at all, open or not. */
  hasSoftwareKeyboard: boolean;
  isDraftThread: boolean;
  isRunning?: boolean;
  sendShortcut?: ClientSettings["sendShortcut"];
  prompt?: string;
}): ComposerSubmissionIntent | null {
  const { event } = input;
  if (event.isComposing || event.keyCode === 229 || event.repeat) return null;
  // A software keyboard's Enter has no physical key behind it, so its `code` is empty. Android
  // resizes both viewports for the keyboard, which the viewport check reads as a window resize.
  // Dictation and macro tools on a computer inject Enter with an empty `code` too, and theirs sends.
  const isSoftwareKeyboardEnter =
    input.isSoftwareKeyboardOpen || (input.hasSoftwareKeyboard && event.code === "");
  if (isSoftwareKeyboardEnter && event.key === "Enter" && !event.metaKey && !event.ctrlKey)
    return null;
  const command = resolveShortcutCommand(event, input.keybindings, {
    ...(input.platform === undefined ? {} : { platform: input.platform }),
    ...(event.key === "Enter"
      ? {}
      : {
          matchCommand: (candidate) =>
            candidate === "composer.sendAlternate" ||
            candidate === "composer.sendBackground" ||
            candidate === "composer.sendAndNewThread" ||
            candidate === "composer.sendAndNextThread",
        }),
    readContext: () => ({
      ...(typeof input.context === "function" ? input.context() : input.context),
      composerFocus: true,
      editableFocus: true,
      draftThreadRoute: input.isDraftThread,
      turnRunning: input.isRunning === true,
      composerRequiresModifier: composerRequiresModifier(input.sendShortcut, input.prompt ?? ""),
    }),
  });
  if (command === "composer.sendAlternate" && input.isRunning) return "alternate";
  if (command === "composer.sendBackground" && input.isDraftThread) return "background";
  if (command === "composer.sendAndNewThread" && !input.isDraftThread) return "background";
  if (command === "composer.sendAndNextThread" && !input.isDraftThread) return "next";
  // `useChatShortcuts` consumes `thread.steerQueuedMessage` whenever a queued message exists,
  // so reaching here means the queue is empty.
  if (
    (command !== null && command !== "thread.steerQueuedMessage") ||
    event.key !== "Enter" ||
    event.shiftKey ||
    event.altKey
  )
    return null;
  if (
    composerRequiresModifier(input.sendShortcut, input.prompt ?? "") &&
    !event.metaKey &&
    !event.ctrlKey
  )
    return null;
  return "foreground";
}

function clampCursor(text: string, cursor: number): number {
  if (!Number.isFinite(cursor)) return text.length;
  return Math.max(0, Math.min(text.length, Math.floor(cursor)));
}

export function expandCollapsedComposerCursor(
  text: string,
  cursorInput: number,
  literalText = false,
): number {
  if (literalText) return clampCursor(text, cursorInput);
  const collapsedCursor = clampCursor(text, cursorInput);
  const segments = splitPromptIntoComposerSegments(text);
  if (segments.length === 0) {
    return collapsedCursor;
  }

  let remaining = collapsedCursor;
  let expandedCursor = 0;

  for (const segment of segments) {
    if (
      segment.type === "mention" ||
      segment.type === "citation" ||
      segment.type === "context-reference"
    ) {
      const expandedLength = segment.source.length;
      if (remaining <= 1) {
        return expandedCursor + (remaining === 0 ? 0 : expandedLength);
      }
      remaining -= 1;
      expandedCursor += expandedLength;
      continue;
    }
    if (segment.type === "skill" || segment.type === "model") {
      const expandedLength = segment.source.length;
      if (remaining <= 1) {
        return expandedCursor + (remaining === 0 ? 0 : expandedLength);
      }
      remaining -= 1;
      expandedCursor += expandedLength;
      continue;
    }
    if (segment.type === "terminal-context") {
      if (remaining <= 1) {
        return expandedCursor + (remaining === 0 ? 0 : 1);
      }
      remaining -= 1;
      expandedCursor += 1;
      continue;
    }

    const segmentLength = segment.text.length;
    if (remaining <= segmentLength) {
      return expandedCursor + remaining;
    }
    remaining -= segmentLength;
    expandedCursor += segmentLength;
  }

  return expandedCursor;
}

function collapsedSegmentLength(segment: ComposerPromptSegment): number {
  if (segment.type === "text") {
    return segment.text.length;
  }
  return 1;
}

function clampCollapsedComposerCursorForSegments(
  segments: ReadonlyArray<ComposerPromptSegment>,
  cursorInput: number,
): number {
  const collapsedLength = segments.reduce(
    (total, segment) => total + collapsedSegmentLength(segment),
    0,
  );
  if (!Number.isFinite(cursorInput)) {
    return collapsedLength;
  }
  return Math.max(0, Math.min(collapsedLength, Math.floor(cursorInput)));
}

export function clampCollapsedComposerCursor(
  text: string,
  cursorInput: number,
  literalText = false,
): number {
  if (literalText) return clampCursor(text, cursorInput);
  return clampCollapsedComposerCursorForSegments(
    splitPromptIntoComposerSegments(text),
    cursorInput,
  );
}

export function collapseExpandedComposerCursor(
  text: string,
  cursorInput: number,
  literalText = false,
): number {
  if (literalText) return clampCursor(text, cursorInput);
  const expandedCursor = clampCursor(text, cursorInput);
  const segments = splitPromptIntoComposerSegments(text);
  if (segments.length === 0) {
    return expandedCursor;
  }

  let remaining = expandedCursor;
  let collapsedCursor = 0;

  for (const segment of segments) {
    if (
      segment.type === "mention" ||
      segment.type === "citation" ||
      segment.type === "context-reference"
    ) {
      const expandedLength = segment.source.length;
      if (remaining === 0) {
        return collapsedCursor;
      }
      if (remaining <= expandedLength) {
        return collapsedCursor + 1;
      }
      remaining -= expandedLength;
      collapsedCursor += 1;
      continue;
    }
    if (segment.type === "skill" || segment.type === "model") {
      const expandedLength = segment.source.length;
      if (remaining === 0) {
        return collapsedCursor;
      }
      if (remaining <= expandedLength) {
        return collapsedCursor + 1;
      }
      remaining -= expandedLength;
      collapsedCursor += 1;
      continue;
    }
    if (segment.type === "terminal-context") {
      if (remaining === 0) return collapsedCursor;
      if (remaining <= 1) return collapsedCursor + 1;
      remaining -= 1;
      collapsedCursor += 1;
      continue;
    }

    const segmentLength = segment.text.length;
    if (remaining <= segmentLength) {
      return collapsedCursor + remaining;
    }
    remaining -= segmentLength;
    collapsedCursor += segmentLength;
  }

  return collapsedCursor;
}

export function pastedPathQueryLength(
  lineBefore: string,
  pasted: string,
  pathQueryActive = true,
): number {
  if (!pathQueryActive) return 0;
  if (detectComposerTrigger(lineBefore, lineBefore.length)?.kind !== "path") return 0;
  return /^\S*/.exec(pasted)![0].length;
}

export function composerStateAtPromptEnd(
  text: string,
  cursorInput: number,
  direction: "left" | "right",
): boolean {
  const segments = splitPromptIntoComposerSegments(text);
  if (!segments.some(isInlineTokenSegment)) {
    return false;
  }

  const cursor = clampCollapsedComposerCursorForSegments(segments, cursorInput);
  let collapsedOffset = 0;

  for (const segment of segments) {
    if (isInlineTokenSegment(segment)) {
      if (direction === "left" && cursor === collapsedOffset + 1) {
        return true;
      }
      if (direction === "right" && cursor === collapsedOffset) {
        return true;
      }
    }
    collapsedOffset += collapsedSegmentLength(segment);
  }

  return false;
}

export function detectComposerTrigger(text: string, cursorInput: number): ComposerTrigger | null {
  const cursor = clampCursor(text, cursorInput);
  const tokenStart = tokenStartForCursor(text, cursor);
  const token = text.slice(tokenStart, cursor);
  // Like $skill and @path, a slash command is a whitespace-delimited token, so
  // it also triggers mid-sentence ("fix this /rev") but not inside "src/foo".
  if (token.startsWith("/")) {
    return {
      kind: "slash-command",
      query: token.slice(1),
      rangeStart: tokenStart,
      rangeEnd: cursor,
    };
  }
  const pullRequestMatch = /^#([\p{L}\p{N}][\p{L}\p{N}_-]*)?$/u.exec(token);
  if (pullRequestMatch) {
    return {
      kind: "pull-request",
      query: pullRequestMatch[1] ?? "",
      rangeStart: tokenStart,
      rangeEnd: cursor,
    };
  }
  const skillPrefix = /^\p{Sc}/u.exec(token);
  if (skillPrefix) {
    return {
      kind: "skill",
      query: token.slice(skillPrefix[0].length),
      rangeStart: tokenStart,
      rangeEnd: cursor,
    };
  }
  if (!token.startsWith("@")) {
    return null;
  }

  return {
    kind: "path",
    query: token.slice(1),
    rangeStart: tokenStart,
    rangeEnd: cursor,
  };
}

/** Caret and trigger after replacing composer text and continuing at the end. */
export function composerStateAtPromptEnd(text: string): {
  cursor: number;
  trigger: ComposerTrigger | null;
} {
  const cursor = collapseExpandedComposerCursor(text, text.length, literalText);
  return {
    cursor,
    trigger: literalText ? null : detectComposerTrigger(text, text.length),
  };
}

export function parseStandaloneComposerSlashCommand(
  text: string,
): Exclude<ComposerSlashCommand, "model"> | null {
  const match = /^\/(plan|default|undo|redo)\s*$/i.exec(text.trim());
  if (!match) {
    return null;
  }
  const command = match[1]?.toLowerCase();
  if (command === "plan") return "plan";
  if (command === "default") return "default";
  if (command === "undo") return "undo";
  return "redo";
}

/**
 * A replacement ending in a space swallows one space already after the range, so inserting
 * `@file ` before existing text does not leave a double space.
 */
export function extendReplacementRangeForTrailingSpace(
  text: string,
  rangeEnd: number,
  replacement: string,
): number {
  if (!replacement.endsWith(" ")) {
    return rangeEnd;
  }
  return text[rangeEnd] === " " ? rangeEnd + 1 : rangeEnd;
}

export { replaceTextRange } from "@t3tools/shared/composerTrigger";
