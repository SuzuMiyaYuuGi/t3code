import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";

import {
  OrchestratorMcpDelegateTaskInput,
  OrchestratorMcpThreadWaitResult,
} from "./orchestratorMcp.ts";

const decodeThreadWaitResult = Schema.decodeUnknownSync(OrchestratorMcpThreadWaitResult);

describe("orchestrator MCP contracts", () => {
  it("decodes fallback targets supplied as JSON and rejects more than three", () => {
    const decode = Schema.decodeUnknownSync(OrchestratorMcpDelegateTaskInput);
    const target = { providerInstanceId: "codex", model: "gpt-6-luna" };
    expect(
      decode({ task: "test", fallbackTargets: JSON.stringify([target]) }).fallbackTargets,
    ).toEqual([target]);
    expect(
      decode({ task: "test", fallbackTargets: [JSON.stringify(target)] }).fallbackTargets,
    ).toEqual([target]);
    expect(decode({ task: "test", fallbackTargets: [] }).fallbackTargets).toEqual([]);
    expect(() =>
      decode({ task: "test", fallbackTargets: [target, target, target, target] }),
    ).toThrow();
  });
  it("decodes single-target and batch thread wait results", () => {
    const next = "Completion wakes this thread, so end your turn. Do not wait on it or poll it.";
    const item = {
      threadId: "thread-child-1",
      runId: "run-child-1",
      status: "running",
      timedOut: true,
      next,
    };
    expect(decodeThreadWaitResult(item)).toEqual({ ...item, results: [item] });
    const batch = { results: [item, { ...item, threadId: "thread-child-2" }], timedOut: true };
    expect(decodeThreadWaitResult(batch)).toEqual(batch);
    const completed = { ...item, status: "completed", timedOut: false, output: { count: 3 } };
    expect(decodeThreadWaitResult(completed)).toEqual({ ...completed, results: [completed] });
    const completedBatch = { ...completed, results: [completed] };
    expect(decodeThreadWaitResult(completedBatch)).toEqual(completedBatch);
    expect(() => decodeThreadWaitResult({ timedOut: true, next })).toThrow();
  });
});
