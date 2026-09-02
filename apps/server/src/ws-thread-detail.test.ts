import { describe, expect, it } from "vite-plus/test";

import type { OrchestrationEvent } from "@t3tools/contracts";

import { isThreadDetailEvent } from "./ws.ts";

describe("isThreadDetailEvent", () => {
  it("delivers checkpoint navigation lifecycle events to thread subscribers", () => {
    const types = [
      "thread.checkpoint-navigation-requested",
      "thread.checkpoint-navigation-completed",
      "thread.checkpoint-navigation-failed",
      "thread.checkpoint-forward-history-abandoned",
    ] as const;

    for (const type of types) {
      expect(isThreadDetailEvent({ type } as OrchestrationEvent)).toBe(true);
    }
  });

  it("delivers prompt suggestion lifecycle events to thread subscribers", () => {
    for (const type of [
      "thread.prompt-suggestion-requested",
      "thread.prompt-suggestion-completed",
    ] as const) {
      expect(isThreadDetailEvent({ type } as OrchestrationEvent)).toBe(true);
    }
  });
});
