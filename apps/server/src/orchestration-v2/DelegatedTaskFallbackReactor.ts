import { CommandId, MessageId, type OrchestrationV2DomainEvent } from "@t3tools/contracts";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";

import { forkParked } from "../serverActivation.ts";
import {
  fallbackContinuationText,
  isCapacityFailure,
  nextFallbackSelection,
} from "./delegatedTaskFallback.ts";
import * as Orchestrator from "./Orchestrator.ts";
import * as ProjectionStore from "./ProjectionStore.ts";

/**
 * Fork DL059: a delegated child whose provider keeps retrying a usage limit,
 * rate limit or overload restarts on its task's next fallback model. A child
 * that fails outright is handed over by the orchestrator's task finalizer.
 */
export class DelegatedTaskFallbackReactor extends Context.Service<
  DelegatedTaskFallbackReactor,
  {
    readonly start: () => Effect.Effect<void, never, Scope.Scope>;
    readonly handle: (event: OrchestrationV2DomainEvent) => Effect.Effect<void>;
  }
>()("t3/orchestration-v2/DelegatedTaskFallbackReactor") {}

const make = Effect.gen(function* () {
  const engine = yield* Orchestrator.OrchestratorV2;
  const projections = yield* ProjectionStore.ProjectionStoreV2;

  // Runs for every domain event; most events return before any work is needed.
  const handle: DelegatedTaskFallbackReactor["Service"]["handle"] = Effect.fnUntraced(
    function* (event) {
      if (event.type !== "turn-item.updated") return;
      const item = event.payload;
      if (
        item.type !== "error" ||
        item.status !== "running" ||
        item.runId === null ||
        !isCapacityFailure(item.failure)
      ) {
        return;
      }
      const child = yield* projections.getThread(event.threadId);
      const parentThreadId = child.lineage.parentThreadId;
      if (
        child.lineage.relationshipToParent !== "subagent" ||
        parentThreadId === null ||
        child.forkedFrom?.type !== "node"
      ) {
        return;
      }
      const { runs } = yield* projections.getThreadRecords(child.id, ["runs"]);
      const run = runs.find((candidate) => candidate.id === item.runId);
      // A restart can only cut a running turn.
      if (run?.status !== "running") return;
      const taskId = run.delegatedTaskId ?? child.forkedFrom.nodeId;
      const parent = yield* projections.getThreadRecords(parentThreadId, ["subagents"]);
      const task = parent.subagents.find(
        (candidate) =>
          candidate.origin === "app_owned" &&
          candidate.id === taskId &&
          candidate.childThreadId === child.id,
      );
      if (
        task === undefined ||
        task.cancelledRunId === run.id ||
        task.completionDelivery?.state === "disposed"
      )
        return;
      const fallback = nextFallbackSelection(task, runs);
      if (fallback === undefined) return;
      yield* engine.dispatch({
        type: "message.dispatch",
        commandId: CommandId.make(`server:delegated-task-fallback-restart:${run.id}`),
        threadId: child.id,
        messageId: MessageId.make(`message:delegated-task-fallback-restart:${run.id}`),
        text: fallbackContinuationText(run.modelSelection, item.failure),
        attachments: [],
        modelSelection: fallback,
        dispatchMode: { type: "restart_active", targetRunId: run.id },
        createdBy: "agent",
        creationSource: "server",
      });
    },
    (effect, event) =>
      effect.pipe(
        Effect.catchCause((cause) =>
          Effect.logWarning("switching a delegated task to its fallback model failed", {
            threadId: event.threadId,
            cause,
          }),
        ),
      ),
  );

  const start: DelegatedTaskFallbackReactor["Service"]["start"] = () =>
    forkParked(
      Stream.runForEach(engine.streamDomainEvents, handle).pipe(
        Effect.catchCause((cause) =>
          Effect.logWarning("delegated task fallback event stream failed", { cause }),
        ),
      ),
    );

  return { start, handle } satisfies DelegatedTaskFallbackReactor["Service"];
});

export const layer = Layer.effect(DelegatedTaskFallbackReactor, make);
