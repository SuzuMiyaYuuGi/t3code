import { describe, expect, it } from "vite-plus/test";
import { ThreadId, TurnId } from "@t3tools/contracts";
import * as Duration from "effect/Duration";

import {
  collectInterruptedPromptSuggestionWork,
  formatPromptSuggestionConversation,
  PROMPT_SUGGESTION_GENERATION_TIMEOUT,
  promptSuggestionWorkerIndex,
} from "./ProviderCommandReactor.ts";

describe("prompt suggestion conversation", () => {
  it("keeps Thai text and excludes system and subagent messages", () => {
    expect(
      formatPromptSuggestionConversation([
        { role: "system", text: "hidden" },
        { role: "user", text: "ช่วยตรวจสอบงานนี้" },
        { role: "assistant", text: "subagent", subagentId: "sub-1" },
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

  it("resumes only durable generating requests after restart", () => {
    expect(
      collectInterruptedPromptSuggestionWork([
        {
          id: ThreadId.make("thread-generating"),
          promptSuggestion: {
            status: "generating",
            sourceTurnId: TurnId.make("turn-generating"),
          },
        },
        {
          id: ThreadId.make("thread-ready"),
          promptSuggestion: { status: "ready", sourceTurnId: TurnId.make("turn-ready") },
        },
        {
          id: ThreadId.make("thread-deleted"),
          deletedAt: "2026-08-21T00:00:00.000Z",
          promptSuggestion: {
            status: "generating",
            sourceTurnId: TurnId.make("turn-deleted"),
          },
        },
      ]),
    ).toEqual([
      {
        threadId: ThreadId.make("thread-generating"),
        sourceTurnId: TurnId.make("turn-generating"),
      },
    ]);
  });

  it("bounds generation and shards independent threads across workers", () => {
    expect(Duration.toMillis(PROMPT_SUGGESTION_GENERATION_TIMEOUT)).toBe(45_000);
    expect(promptSuggestionWorkerIndex(ThreadId.make("thread-1"), 3)).not.toBe(
      promptSuggestionWorkerIndex(ThreadId.make("thread-2"), 3),
    );
  });
});
