import { assert, it } from "@effect/vitest";
import {
  NodeId,
  ProviderInstanceId,
  RunId,
  ThreadId,
  type OrchestrationV2Command,
  type OrchestrationV2DomainEvent,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as DelegatedTaskFallbackReactor from "./DelegatedTaskFallbackReactor.ts";
import * as Orchestrator from "./Orchestrator.ts";
import * as ProjectionStore from "./ProjectionStore.ts";

const parentThreadId = ThreadId.make("thread:fallback-reactor-parent");
const childThreadId = ThreadId.make("thread:fallback-reactor-child");
const taskId = NodeId.make("node:fallback-reactor-task");
const runId = RunId.make("run:fallback-reactor-child:1");
const primary = { instanceId: ProviderInstanceId.make("codex"), model: "deepseek-v4.1-flash" };
const luna = { instanceId: ProviderInstanceId.make("codex_techex"), model: "gpt-6-luna" };

const retryEvent = (message: string, status: "running" | "failed" = "running") =>
  ({
    type: "turn-item.updated",
    threadId: childThreadId,
    payload: {
      type: "error",
      status,
      runId,
      failure: { class: "transport_error", message, code: null, retryable: true },
    },
  }) as unknown as OrchestrationV2DomainEvent;

const run = (dispatched: Array<OrchestrationV2Command>) =>
  Effect.gen(function* () {
    const reactor = yield* DelegatedTaskFallbackReactor.DelegatedTaskFallbackReactor;
    return reactor;
  }).pipe(
    Effect.provide(
      DelegatedTaskFallbackReactor.layer.pipe(
        Layer.provide(
          Layer.succeed(Orchestrator.OrchestratorV2, {
            dispatch: (command: OrchestrationV2Command) =>
              Effect.sync(() => {
                dispatched.push(command);
              }),
          } as unknown as Orchestrator.OrchestratorV2["Service"]),
        ),
        Layer.provide(
          Layer.succeed(ProjectionStore.ProjectionStoreV2, {
            getThread: () =>
              Effect.succeed({
                id: childThreadId,
                lineage: { parentThreadId, relationshipToParent: "subagent" },
                forkedFrom: { type: "node", nodeId: taskId },
              }),
            getThreadRecords: (threadId: ThreadId) =>
              Effect.succeed(
                threadId === childThreadId
                  ? { runs: [{ id: runId, status: "running", modelSelection: primary }] }
                  : {
                      subagents: [
                        {
                          id: taskId,
                          origin: "app_owned",
                          childThreadId,
                          fallbackModelSelections: [primary, luna],
                        },
                      ],
                    },
              ),
          } as unknown as ProjectionStore.ProjectionStoreV2["Service"]),
        ),
      ),
    ),
  );

it.effect("restarts a child stuck retrying a 429 on the next fallback model", () =>
  Effect.gen(function* () {
    const dispatched: Array<OrchestrationV2Command> = [];
    const reactor = yield* run(dispatched);
    yield* reactor.handle(retryEvent("exceeded retry limit, last status: 429 Too Many Requests"));

    assert.lengthOf(dispatched, 1);
    const command = dispatched[0]!;
    assert.equal(command.type, "message.dispatch");
    if (command.type !== "message.dispatch") return;
    assert.equal(command.threadId, childThreadId);
    assert.deepEqual(command.modelSelection, luna);
    assert.deepEqual(command.dispatchMode, { type: "restart_active", targetRunId: runId });
  }),
);

it.effect("leaves other provider errors and finished retries alone", () =>
  Effect.gen(function* () {
    const dispatched: Array<OrchestrationV2Command> = [];
    const reactor = yield* run(dispatched);
    yield* reactor.handle(retryEvent("stream disconnected before completion"));
    yield* reactor.handle(retryEvent("429 Too Many Requests", "failed"));
    assert.lengthOf(dispatched, 0);
  }),
);
