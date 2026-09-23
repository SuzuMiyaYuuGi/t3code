import * as Schema from "effect/Schema";
import { MessageId, ThreadId, TrimmedNonEmptyString } from "./baseSchemas.ts";
import { PromptSuggestionPreference } from "./orchestration.ts";

/**
 * Where the forked thread works. `same` shares the source thread's worktree;
 * `worktree` creates a new worktree branched from the source thread's branch.
 */
export const ThreadForkWorkspace = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("same") }),
  Schema.Struct({ kind: Schema.Literal("worktree"), branch: TrimmedNonEmptyString }),
]);
export type ThreadForkWorkspace = typeof ThreadForkWorkspace.Type;

export const ThreadForkInput = Schema.Struct({
  sourceThreadId: ThreadId,
  /** Last message to keep. `null` clones the whole conversation. */
  upToMessageId: Schema.NullOr(MessageId),
  workspace: ThreadForkWorkspace,
  title: Schema.optional(TrimmedNonEmptyString),
  /**
   * Edited prompt sent as the new thread's first turn. Paired with an
   * `upToMessageId` on a user message, the fork replaces that prompt.
   */
  prompt: Schema.optional(TrimmedNonEmptyString),
  promptSuggestion: Schema.optional(PromptSuggestionPreference),
});
export type ThreadForkInput = typeof ThreadForkInput.Type;

export const ThreadForkResult = Schema.Struct({
  threadId: ThreadId,
  /**
   * `native` when the provider forked its own conversation, `transcript` when
   * the history is replayed as context on the first turn instead.
   */
  continuation: Schema.Literals(["native", "transcript"]),
});
export type ThreadForkResult = typeof ThreadForkResult.Type;

export class ThreadForkError extends Schema.TaggedError<ThreadForkError>()("ThreadForkError", {
  reason: Schema.Literals([
    "source-not-found",
    "source-busy",
    "message-not-found",
    "worktree-failed",
    "provider-failed",
  ]),
  detail: Schema.String,
}) {
  override get message(): string {
    return this.detail;
  }
}
