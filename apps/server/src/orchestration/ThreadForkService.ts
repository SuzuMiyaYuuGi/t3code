import {
  CommandId,
  MessageId,
  ThreadForkError,
  ThreadId,
  type OrchestrationMessage,
  type ThreadForkInput,
  type ThreadForkResult,
} from "@t3tools/contracts";
import * as Context from "effect/Context";
import * as Crypto from "effect/Crypto";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import * as GitWorkflowService from "../git/GitWorkflowService.ts";
import * as ProviderService from "../provider/Services/ProviderService.ts";
import * as ProviderSessionDirectory from "../provider/Services/ProviderSessionDirectory.ts";
import * as OrchestrationEngine from "./Services/OrchestrationEngine.ts";
import * as ProjectionSnapshotQuery from "./Services/ProjectionSnapshotQuery.ts";

/**
 * History copied into a forked thread whose provider could not branch its own
 * conversation. The reactor replays these as context on the first turn.
 */
export const FORK_TRANSCRIPT_MESSAGE_ID_PREFIX = "fork-transcript:";
/** History copied into a forked thread that continues natively. */
export const FORK_MESSAGE_ID_PREFIX = "fork:";

const FORK_TRANSCRIPT_MAX_CHARS = 40_000;
const FORK_TRANSCRIPT_TRUNCATION_MARKER = "[Earlier conversation truncated]\n\n";

export function isForkTranscriptMessageId(messageId: string): boolean {
  return messageId.startsWith(FORK_TRANSCRIPT_MESSAGE_ID_PREFIX);
}

/**
 * Keep the messages a fork carries over. An assistant message keeps its whole
 * turn; a user message branches *before* that prompt, so the copy ends with
 * the previous assistant reply and the prompt can be rewritten.
 */
export function selectForkedMessages(
  messages: ReadonlyArray<OrchestrationMessage>,
  upToMessageId: MessageId | null,
): ReadonlyArray<OrchestrationMessage> | undefined {
  const visible = messages.filter(
    (message) =>
      (message.role === "user" || message.role === "assistant") &&
      message.subagentId === undefined &&
      !message.streaming &&
      message.text.trim().length > 0,
  );
  if (upToMessageId === null) return visible;
  const index = visible.findIndex((message) => message.id === upToMessageId);
  if (index < 0) return undefined;
  return visible[index]!.role === "user" ? visible.slice(0, index) : visible.slice(0, index + 1);
}

/** Text replayed to a provider that cannot resume the copied conversation. */
export function formatForkTranscript(messages: ReadonlyArray<OrchestrationMessage>): string {
  let body = "";
  for (const message of messages.toReversed()) {
    const section = `${message.role.toUpperCase()}:\n${message.text.trim()}`;
    const separator = body.length > 0 ? "\n\n" : "";
    if (body.length + separator.length + section.length > FORK_TRANSCRIPT_MAX_CHARS) {
      body = `${FORK_TRANSCRIPT_TRUNCATION_MARKER}${body}`;
      break;
    }
    body = `${section}${separator}${body}`;
  }
  return [
    "This thread was forked from an earlier conversation. Treat the transcript below as prior context for the user's next message.",
    "",
    "<forked_conversation>",
    body,
    "</forked_conversation>",
  ].join("\n");
}

export class ThreadForkService extends Context.Service<
  ThreadForkService,
  {
    readonly fork: (input: ThreadForkInput) => Effect.Effect<ThreadForkResult, ThreadForkError>;
  }
>()("t3/orchestration/ThreadForkService") {}

export const make = Effect.gen(function* () {
  const crypto = yield* Crypto.Crypto;
  const engine = yield* OrchestrationEngine.OrchestrationEngineService;
  const snapshotQuery = yield* ProjectionSnapshotQuery.ProjectionSnapshotQuery;
  const providerService = yield* ProviderService.ProviderService;
  const directory = yield* ProviderSessionDirectory.ProviderSessionDirectory;
  const gitWorkflow = yield* GitWorkflowService.GitWorkflowService;

  const fail = (reason: ThreadForkError["reason"], detail: string) =>
    Effect.fail(new ThreadForkError({ reason, detail }));
  const randomId = crypto.randomUUIDv4.pipe(
    Effect.mapError(
      (cause) => new ThreadForkError({ reason: "provider-failed", detail: cause.message }),
    ),
  );

  const fork: ThreadForkService["Service"]["fork"] = Effect.fn("ThreadForkService.fork")(
    function* (input) {
      const source = Option.getOrUndefined(
        yield* snapshotQuery
          .getThreadDetailById(input.sourceThreadId)
          .pipe(
            Effect.mapError(
              (cause) => new ThreadForkError({ reason: "source-not-found", detail: cause.message }),
            ),
          ),
      );
      if (!source || source.deletedAt !== null) {
        return yield* fail("source-not-found", "The source thread no longer exists.");
      }
      if (
        source.session?.status === "starting" ||
        source.session?.status === "running" ||
        source.latestTurn?.state === "running"
      ) {
        return yield* fail("source-busy", "Wait for the running turn to finish before forking.");
      }
      const messages = selectForkedMessages(source.messages, input.upToMessageId);
      if (!messages) {
        return yield* fail(
          "message-not-found",
          "The selected message is no longer in this thread.",
        );
      }
      const project = Option.getOrUndefined(
        yield* snapshotQuery
          .getProjectShellById(source.projectId)
          .pipe(
            Effect.mapError(
              (cause) => new ThreadForkError({ reason: "source-not-found", detail: cause.message }),
            ),
          ),
      );
      if (!project) {
        return yield* fail("source-not-found", "The source thread's project no longer exists.");
      }

      // ponytail: turns are counted by user prompts; steering messages inside a
      // turn would over-count. Switch to distinct turnIds if that shows up.
      const keepTurns = messages.filter((message) => message.role === "user").length;
      // A native fork can fail for reasons the user cannot fix from here (the
      // provider is unavailable, the transcript was compacted, another process
      // holds the conversation). The transcript copy still works, so fall back
      // to it instead of refusing the fork.
      const native =
        messages.length === 0 || source.session === null || !providerService.forkConversation
          ? null
          : yield* providerService
              .forkConversation({ threadId: input.sourceThreadId, keepTurns })
              .pipe(
                Effect.catch((cause) =>
                  Effect.logWarning("thread fork falling back to transcript", {
                    threadId: input.sourceThreadId,
                    cause: cause.message,
                  }).pipe(Effect.as(null)),
                ),
              );

      let branch = source.branch;
      let worktreePath = source.worktreePath;
      if (input.workspace.kind === "worktree") {
        const projectCwd = project.workspaceRoot;
        const worktree = yield* gitWorkflow
          .createWorktree({
            cwd: projectCwd,
            refName: source.branch ?? "HEAD",
            newRefName: input.workspace.branch,
            ...(source.branch ? { baseRefName: source.branch } : {}),
            path: null,
          })
          .pipe(
            Effect.mapError(
              (cause) => new ThreadForkError({ reason: "worktree-failed", detail: cause.message }),
            ),
          );
        branch = worktree.worktree.refName;
        worktreePath = worktree.worktree.path;
      }

      const threadId = ThreadId.make(yield* randomId);
      const createdAt = DateTime.formatIso(yield* DateTime.now);
      const dispatch = (command: Parameters<typeof engine.dispatch>[0]) =>
        engine.dispatch(command).pipe(
          Effect.mapError(
            (cause) =>
              new ThreadForkError({
                reason: "provider-failed",
                detail: cause instanceof Error ? cause.message : String(cause),
              }),
          ),
        );

      // The binding lands before the thread is visible so the first turn resumes
      // from the native copy instead of starting a fresh session.
      if (native) {
        yield* directory
          .upsert({
            threadId,
            provider: native.provider,
            providerInstanceId: native.providerInstanceId,
            status: "stopped",
            runtimeMode: source.runtimeMode,
            resumeCursor: native.resumeCursor,
            runtimePayload: { cwd: worktreePath ?? project.workspaceRoot },
          })
          .pipe(
            Effect.mapError(
              (cause) => new ThreadForkError({ reason: "provider-failed", detail: cause.message }),
            ),
          );
      }

      yield* dispatch({
        type: "thread.create",
        commandId: CommandId.make(yield* randomId),
        threadId,
        projectId: source.projectId,
        title: input.title ?? `Fork of ${source.title}`,
        modelSelection: source.modelSelection,
        runtimeMode: source.runtimeMode,
        interactionMode: source.interactionMode,
        branch,
        worktreePath,
        createdAt,
        historyImport: true,
      });

      const continuation = native ? "native" : "transcript";
      if (messages.length > 0) {
        const prefix = native ? FORK_MESSAGE_ID_PREFIX : FORK_TRANSCRIPT_MESSAGE_ID_PREFIX;
        yield* dispatch({
          type: "thread.history.import",
          commandId: CommandId.make(yield* randomId),
          threadId,
          messages: messages.map((message, index) => ({
            messageId: MessageId.make(`${prefix}${threadId}:${String(index).padStart(6, "0")}`),
            role: message.role as "user" | "assistant",
            text: message.text,
            createdAt: message.createdAt,
          })),
        });
        // History import settles the thread (imports are finished work); a
        // fork is the opposite, the user is about to continue it.
        yield* dispatch({
          type: "thread.unsettle",
          commandId: CommandId.make(yield* randomId),
          threadId,
          reason: "user",
        });
      }

      if (input.prompt !== undefined) {
        // An edited prompt: the fork ends before the original user message,
        // and the rewritten text continues the conversation from there.
        yield* dispatch({
          type: "thread.turn.start",
          commandId: CommandId.make(yield* randomId),
          threadId,
          message: {
            messageId: MessageId.make(yield* randomId),
            role: "user",
            text: input.prompt,
            attachments: [],
          },
          modelSelection: source.modelSelection,
          runtimeMode: source.runtimeMode,
          interactionMode: source.interactionMode,
          ...(input.promptSuggestion ? { promptSuggestion: input.promptSuggestion } : {}),
          createdAt: DateTime.formatIso(yield* DateTime.now),
        });
      }

      return { threadId, continuation } satisfies ThreadForkResult;
    },
  );

  return { fork } satisfies ThreadForkService["Service"];
});

export const ThreadForkServiceLive = Layer.effect(ThreadForkService, make);
