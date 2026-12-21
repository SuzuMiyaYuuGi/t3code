import { RunId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  findPromptSuggestionTarget,
  formatPromptSuggestionConversation,
} from "./PromptSuggestionFallback.ts";

describe("prompt suggestion fallback target", () => {
  const runId = RunId.make("run-1");
  const run = { id: runId, ordinal: 1, status: "completed" };
  const message: { id: string; text: string; suggestion?: string } = { id: "m1", text: "fresh" };

  it("returns the freshly read run and message", () => {
    expect(findPromptSuggestionTarget({ runs: [run], messages: [message] }, runId, "m1")).toEqual({
      run,
      message,
    });
  });

  it("skips when a newer run started, the run reopened, or a suggestion landed", () => {
    const newer = { id: RunId.make("run-2"), ordinal: 2, status: "running" };
    expect(
      findPromptSuggestionTarget({ runs: [run, newer], messages: [message] }, runId, "m1"),
    ).toBeUndefined();
    expect(
      findPromptSuggestionTarget(
        { runs: [{ ...run, status: "running" }], messages: [message] },
        runId,
        "m1",
      ),
    ).toBeUndefined();
    expect(
      findPromptSuggestionTarget(
        { runs: [run], messages: [{ ...message, suggestion: "x" }] },
        runId,
        "m1",
      ),
    ).toBeUndefined();
  });
});

describe("prompt suggestion fallback conversation", () => {
  it("keeps Thai text and excludes system messages", () => {
    expect(
      formatPromptSuggestionConversation([
        { role: "system", text: "hidden" },
        { role: "user", text: "ช่วยตรวจสอบงานนี้" },
        { role: "assistant", text: "แก้ไขเรียบร้อยแล้ว" },
      ]),
    ).toBe("USER:\nช่วยตรวจสอบงานนี้\n\nASSISTANT:\nแก้ไขเรียบร้อยแล้ว");
  });

  it("bounds long transcripts and retains the newest content", () => {
    const conversation = formatPromptSuggestionConversation([
      { role: "user", text: "old".repeat(5_000) },
      { role: "assistant", text: `latest-${"x".repeat(8_000)}` },
    ]);
    expect(conversation.length).toBeLessThanOrEqual(12_000);
    expect(conversation).toContain("latest-");
  });
});
