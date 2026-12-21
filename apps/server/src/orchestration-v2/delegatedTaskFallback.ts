import type {
  ModelSelection,
  OrchestrationV2ProviderFailure,
  OrchestrationV2Run,
  OrchestrationV2Subagent,
} from "@t3tools/contracts";

// Fork DL059: a delegated task whose model is out of quota or capacity
// moves to its next fallback model instead of retrying the same one.
const CAPACITY_MESSAGE =
  /\b(429|529)\b|rate.?limit|too many requests|at capacity|overloaded|usage limit|quota/i;

/** A failure that another model can avoid: usage limits, rate limits, overload. */
export function isCapacityFailure(failure: OrchestrationV2ProviderFailure): boolean {
  return (
    failure.class === "usage_limit" ||
    failure.code === "serverOverloaded" ||
    CAPACITY_MESSAGE.test(failure.message)
  );
}

const selectionKey = (selection: Pick<ModelSelection, "instanceId" | "model">) =>
  `${selection.instanceId}\u0000${selection.model}`;

/**
 * The first fallback no run of the child thread has used yet. The task's own
 * model counts as used, so a list that repeats it cannot loop.
 */
export function nextFallbackSelection(
  task: Pick<OrchestrationV2Subagent, "fallbackModelSelections">,
  childRuns: ReadonlyArray<Pick<OrchestrationV2Run, "modelSelection">>,
): ModelSelection | undefined {
  const used = new Set(childRuns.map((run) => selectionKey(run.modelSelection)));
  return task.fallbackModelSelections?.find((selection) => !used.has(selectionKey(selection)));
}

export function fallbackContinuationText(
  from: Pick<ModelSelection, "instanceId" | "model">,
  failure: OrchestrationV2ProviderFailure,
): string {
  return `[T3 Code model fallback]

The previous model (${from.model} on ${from.instanceId}) stopped: ${failure.message}

You are taking over this delegated task with a different model. Continue the task already requested in this thread from where it stopped. Check the current workspace and any files already written, do not repeat completed work, and reply with the result the task asks for.`;
}
