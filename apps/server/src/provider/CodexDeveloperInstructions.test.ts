import * as NodeAssert from "node:assert/strict";
import { describe, it } from "vite-plus/test";

import {
  buildCodexAdditionalContext,
  CODEX_ADDITIONAL_CONTEXT_VALUE_MAX_BYTES,
} from "./CodexDeveloperInstructions.ts";

describe("buildCodexAdditionalContext", () => {
  describe.each([
    {
      model: "custom-model",
      modelName: "Custom 🦊 Model",
      reasoningEffort: "xhigh",
      runtimeMode: "full-access" as const,
    },
  ])("with runtime $model", (runtime) => {
    it.each([{ browser: true, device: true }])(
      "keeps every entry within Codex's per-entry cap with tools %j",
      (availability) => {
        const context = buildCodexAdditionalContext(runtime, availability);

        for (const [key, entry] of Object.entries(context)) {
          // Codex counts ceil(UTF-8 bytes / 4) tokens, excluding keys and wrappers.
          const bytes = Buffer.byteLength(entry.value, "utf8");
          const limit = CODEX_ADDITIONAL_CONTEXT_VALUE_MAX_BYTES;
          NodeAssert.ok(
            bytes <= limit,
            `${key}: ${bytes} UTF-8 bytes exceeds Codex's ${limit}-byte per-entry cap by ${bytes - limit} bytes; split the instructions into separate entries to avoid silent truncation`,
          );
        }
      },
    );
  });

  it("includes recovery guidance without merging it into the full-access context", () => {
    const context = buildCodexAdditionalContext({
      model: "gpt-6.3-astra",
      reasoningEffort: "high",
      runtimeMode: "full-access",
    });

    NodeAssert.match(context.t3_code_provider_recovery.value, /HTTP 503/);
    NodeAssert.match(context.t3_code_provider_recovery.value, /Do not resend the original prompt/);
    NodeAssert.match(
      context.t3_code_provider_recovery.value,
      /A 429 or explicit quota-limit response/,
    );
    NodeAssert.notEqual(context.t3_code_provider_recovery, context.t3_code_full_access);
  });

  it("tells every Codex turn to finish the task instead of stopping early", () => {
    const context = buildCodexAdditionalContext({
      model: "gpt-6.3-astra",
      runtimeMode: "approval-required",
    });

    NodeAssert.match(
      context.t3_code_task_persistence.value,
      /until the user's request is fully resolved/,
    );
    NodeAssert.match(context.t3_code_task_persistence.value, /find the cause, and try a fix/);
    NodeAssert.match(context.t3_code_task_persistence.value, /the user asked you to stop or wait/);
    NodeAssert.match(context.t3_code_task_persistence.value, /asked only for a plan/);
  });
});
