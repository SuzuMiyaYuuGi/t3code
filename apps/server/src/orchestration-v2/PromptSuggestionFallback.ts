import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import {
  CommandId,
  isDelegatedAppThread,
  type OrchestrationV2ConversationMessage,
  type RunId,
  type ThreadId,
} from "@t3tools/contracts";
import * as IdAllocator from "@t3tools/provider-core/server/IdAllocator";
import * as Cause from "effect/Cause";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";

import * as ProviderInstanceRegistry from "../provider/ProviderInstanceRegistry.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as TextGeneration from "../textGeneration/TextGeneration.ts";
import * as EventSink from "./EventSink.ts";
import * as ProjectStore from "./ProjectStore.ts";
import * as ThreadCommandExecutor from "./ThreadCommandExecutor.ts";
import * as ThreadManagementService from "./ThreadManagementService.ts";

/** Codex and Claude write their own suggestion in the turn; see `buildPromptSuggestionInstructions`. */
const IN_TURN_SUGGESTION_DRIVERS: ReadonlySet<string> = new Set(["codex", "claudeAgent"]);
const MAX_PROMPT_SUGGESTION_CONTEXT_CHARS = 12_000;
const PROMPT_SUGGESTION_GENERATION_TIMEOUT = Duration.seconds(45);
// ponytail: in-memory dedupe, so a restart may ask once more for a run whose generation returned nothing.
const MAX_REMEMBERED_RUNS = 1_000;

/** The newest USER/ASSISTANT turns, bounded so the oldest text is dropped first. */
export function formatPromptSuggestionConversation(
  messages: ReadonlyArray<Pick<OrchestrationV2ConversationMessage, "role" | "text">>,
): string {
  const sections = messages.flatMap((message) => {
    if (message.role === "system") return [];
    const text = message.text.trim();
    return text.length === 0 ? [] : [`${message.role.toUpperCase()}:\n${text}`];
  });
  let result = "";
  for (const section of sections.toReversed()) {
    const separator = result.length > 0 ? "\n\n" : "";
    const remaining = MAX_PROMPT_SUGGESTION_CONTEXT_CHARS - result.length - separator.length;
    if (remaining <= 0) break;
    result = `${section.slice(-remaining)}${separator}${result}`;
  }
  return result;
}

const isLatestRun = (runs: ReadonlyArray<{ readonly ordinal: number }>, ordinal: number) =>
  !runs.some((candidate) => candidate.ordinal > ordinal);

/**
 * The run and message a suggestion may still be written to: the run is still
 * completed and newest, and the message has no suggestion yet.
 */
export function findPromptSuggestionTarget<
  Run extends { readonly id: RunId; readonly ordinal: number; readonly status: string },
  Message extends { readonly id: string; readonly suggestion?: unknown },
>(
  records: { readonly runs: ReadonlyArray<Run>; readonly messages: ReadonlyArray<Message> },
  runId: RunId,
  messageId: Message["id"],
): { readonly run: Run; readonly message: Message } | undefined {
  const run = records.runs.find((candidate) => candidate.id === runId);
  const message = records.messages.find((candidate) => candidate.id === messageId);
  if (
    run?.status !== "completed" ||
    !isLatestRun(records.runs, run.ordinal) ||
    message === undefined ||
    message.suggestion !== undefined
  ) {
    return undefined;
  }
  return { run, message };
}

/** Generate suggestions for providers that do not supply one during a turn. */
export const layer = Layer.effectDiscard(
  Effect.gen(function* () {
    const threads = yield* ThreadManagementService.ThreadManagementService;
    const projects = yield* ProjectStore.ProjectStoreV2;
    const serverSettings = yield* ServerSettings.ServerSettingsService;
    const textGeneration = yield* TextGeneration.TextGeneration;
    const instances = yield* ProviderInstanceRegistry.ProviderInstanceRegistry;
    const eventSink = yield* EventSink.EventSinkV2;
    const ids = yield* IdAllocator.IdAllocatorV2;
    const threadCommands = yield* ThreadCommandExecutor.ThreadCommandExecutor;
    const seenRuns = new Set<RunId>();

    const suggest = Effect.fn("PromptSuggestionFallback.suggest")(function* (
      threadId: ThreadId,
      runId: RunId,
    ) {
      const projection = yield* threads.getThreadRecords(threadId, ["messages", "runs"], {
        messageRoles: ["user", "assistant"],
      });
      const run = projection.runs.find((candidate) => candidate.id === runId);
      if (
        run === undefined ||
        run.status !== "completed" ||
        run.promptSuggestion?.enabled !== true ||
        isDelegatedAppThread(projection.thread) ||
        !isLatestRun(projection.runs, run.ordinal)
      ) {
        return;
      }
      const instance = yield* instances.getInstance(run.providerInstanceId);
      if (instance === undefined || IN_TURN_SUGGESTION_DRIVERS.has(instance.driverKind)) return;
      const settled = projection.messages.filter((message) => !message.streaming);
      const message = settled.findLast(
        (candidate) =>
          candidate.role === "assistant" &&
          candidate.runId === run.id &&
          candidate.text.trim().length > 0,
      );
      const conversation = formatPromptSuggestionConversation(settled);
      if (message === undefined || message.suggestion !== undefined || conversation.length === 0) {
        return;
      }
      const project = yield* projects.get(projection.thread.projectId);
      if (Option.isNone(project)) return;
      const settings = resolveProjectSettings(
        yield* serverSettings.getSettings,
        projection.thread.projectId,
      ).settings;
      const generatePromptSuggestion = textGeneration.generatePromptSuggestion;
      if (!generatePromptSuggestion) return;
      const generated = yield* generatePromptSuggestion({
        projectId: projection.thread.projectId,
        cwd: projection.thread.worktreePath ?? project.value.workspaceRoot,
        conversation,
        ...(run.promptSuggestion.instructions
          ? { instructions: run.promptSuggestion.instructions }
          : {}),
        modelSelection: settings.textGenerationModelSelection,
      }).pipe(Effect.timeoutOption(PROMPT_SUGGESTION_GENERATION_TIMEOUT));
      const suggestion = Option.isSome(generated) ? generated.value.suggestion?.trim() : undefined;
      if (!suggestion) return;
      // Re-read under the thread lock: a run that started meanwhile makes this
      // suggestion stale, and the payload must not clobber a newer message edit.
      yield* threadCommands.withLock(
        threadId,
        Effect.gen(function* () {
          const latest = yield* threads.getThreadRecords(
            threadId,
            ["messages", "runs", "turnItems"],
            {
              messageRoles: ["assistant"],
              turnItemRunIds: [run.id],
              turnItemTypes: ["assistant_message"],
            },
          );
          const target = findPromptSuggestionTarget(latest, run.id, message.id);
          if (target === undefined) return;
          const { run: latestRun, message: latestMessage } = target;
          const item = latest.turnItems.findLast(
            (candidate) =>
              candidate.type === "assistant_message" &&
              candidate.messageId === latestMessage.id &&
              !candidate.streaming,
          );
          if (
            item === undefined ||
            item.type !== "assistant_message" ||
            item.suggestion !== undefined
          )
            return;

          const now = yield* DateTime.now;
          const commandId = CommandId.make(`command:prompt-suggestion:${run.id}`);
          yield* eventSink.commitCommand({
            commandId,
            threadId,
            commandType: "prompt-suggestion.complete",
            acceptedAt: now,
            effects: [],
            events: [
              {
                id: yield* ids.allocate.event({ threadId, commandId }),
                type: "message.updated",
                threadId,
                runId: latestRun.id,
                ...(latestMessage.nodeId === null ? {} : { nodeId: latestMessage.nodeId }),
                providerInstanceId: latestRun.providerInstanceId,
                occurredAt: now,
                payload: { ...latestMessage, suggestion, updatedAt: now },
              },
              {
                id: yield* ids.allocate.event({ threadId, commandId }),
                type: "turn-item.updated",
                threadId,
                runId: latestRun.id,
                ...(item.nodeId === null ? {} : { nodeId: item.nodeId }),
                providerInstanceId: latestRun.providerInstanceId,
                occurredAt: now,
                payload: { ...item, suggestion, updatedAt: now },
              },
            ],
          });
        }),
      );
    });

    const remember = (runId: RunId) => {
      if (seenRuns.has(runId)) return false;
      seenRuns.add(runId);
      if (seenRuns.size > MAX_REMEMBERED_RUNS) {
        const oldest = seenRuns.values().next().value;
        if (oldest !== undefined) seenRuns.delete(oldest);
      }
      return true;
    };

    yield* threads.streamDomainEvents.pipe(
      Stream.runForEach((event) =>
        event.type === "run.updated" &&
        event.payload.status === "completed" &&
        event.payload.promptSuggestion?.enabled === true &&
        remember(event.payload.id)
          ? suggest(event.threadId, event.payload.id).pipe(
              Effect.catchCause((cause) =>
                Cause.hasInterruptsOnly(cause)
                  ? Effect.interrupt
                  : Effect.logWarning("prompt suggestion fallback failed", {
                      threadId: event.threadId,
                      runId: event.payload.id,
                      cause,
                    }),
              ),
              Effect.forkScoped,
              Effect.asVoid,
            )
          : Effect.void,
      ),
      Effect.catchCause((cause) =>
        Effect.logWarning("prompt suggestion fallback stopped", { cause }),
      ),
      Effect.forkScoped,
    );
  }),
);
