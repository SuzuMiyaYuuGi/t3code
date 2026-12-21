import { assert, it } from "@effect/vitest";
import { ProviderInstanceId, type ModelSelection } from "@t3tools/contracts";

import { isCapacityFailure, nextFallbackSelection } from "./delegatedTaskFallback.ts";

const failure = (message: string, extra: { class?: "usage_limit"; code?: string } = {}) => ({
  class: extra.class ?? ("provider_error" as const),
  message,
  code: extra.code ?? null,
  retryable: null,
});

const selection = (instanceId: string, model: string): ModelSelection => ({
  instanceId: ProviderInstanceId.make(instanceId),
  model,
});

it("treats usage limits, rate limits and overload as capacity failures", () => {
  // Messages seen from real delegated tasks.
  assert.isTrue(
    isCapacityFailure(failure("Claude API rate limit reached.", { class: "usage_limit" })),
  );
  assert.isTrue(
    isCapacityFailure(failure("exceeded retry limit, last status: 429 Too Many Requests")),
  );
  assert.isTrue(
    isCapacityFailure(
      failure("Selected model is at capacity. Please try a different model.", {
        code: "serverOverloaded",
      }),
    ),
  );
  assert.isTrue(isCapacityFailure(failure("You've hit your usage limit.")));
  assert.isFalse(isCapacityFailure(failure("Command failed: tsc exited with code 2")));
  assert.isFalse(isCapacityFailure(failure("Request failed after 4290 ms")));
});

it("picks the first fallback no child run has used", () => {
  const primary = selection("claudeAgent_techex", "deepseek-v4.1-flash");
  const luna = selection("codex", "gpt-6-luna");
  const opus = selection("claudeAgent", "claude-opus-5-5");
  const task = { fallbackModelSelections: [primary, luna, opus] };

  assert.deepEqual(nextFallbackSelection(task, [{ modelSelection: primary }]), luna);
  assert.deepEqual(
    nextFallbackSelection(task, [{ modelSelection: primary }, { modelSelection: luna }]),
    opus,
  );
  assert.isUndefined(
    nextFallbackSelection(task, [
      { modelSelection: primary },
      { modelSelection: luna },
      { modelSelection: opus },
    ]),
  );
  assert.isUndefined(nextFallbackSelection({}, [{ modelSelection: primary }]));
});
