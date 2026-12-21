import type { ServerProviderSkill } from "@t3tools/contracts";
import type { ThreadStructureVisibleTurnItem } from "@t3tools/client-runtime/state/models";
import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import { moveSkillGridIndex } from "./ComposerSkillsButton";
import { findTimelineRowIndexForIds, type MessagesTimelineRow } from "./MessagesTimeline.logic";
import { deriveThreadSkillHistory } from "./threadSkillHistory";

const skills = [
  { name: "deploy", enabled: true },
  { name: "review", enabled: true },
] as unknown as ServerProviderSkill[];

const at = (iso: string) => DateTime.makeUnsafe(iso);

const userMessage = (
  id: string,
  runId: string,
  text: string,
  createdBy: "user" | "agent" = "user",
) =>
  ({
    item: {
      type: "user_message",
      id,
      runId,
      messageId: `message-${id}`,
      text,
      createdBy,
      startedAt: null,
      updatedAt: at("2026-11-30T10:00:00.000Z"),
    },
  }) as unknown as ThreadStructureVisibleTurnItem;

const toolCall = (id: string, runId: string, toolName: string, input: unknown) =>
  ({
    item: {
      type: "dynamic_tool",
      id,
      runId,
      toolName,
      input,
      startedAt: at("2026-11-30T10:01:00.000Z"),
      updatedAt: at("2026-11-30T10:02:00.000Z"),
    },
  }) as unknown as ThreadStructureVisibleTurnItem;

describe("deriveThreadSkillHistory", () => {
  it("lists Claude Skill tool calls as agent calls that reveal the item, then its run", () => {
    const history = deriveThreadSkillHistory(
      [
        userMessage("u1", "run-1", "Ship it please\nmore detail"),
        toolCall("t1", "run-1", "Skill", { skill: "deploy", args: "--prod" }),
        toolCall("t2", "run-1", "Read", { file_path: "a.ts" }),
      ],
      skills,
    );
    expect(history).toEqual([
      {
        key: "t1:deploy",
        name: "deploy",
        kind: "tool",
        invokedBy: "agent",
        at: "2026-11-30T10:01:00.000Z",
        runId: "run-1",
        runPrompt: "Ship it please",
        targetIds: ["t1", "message-u1"],
      },
    ]);
  });

  it("lists known $skill and leading /skill mentions, not other dollar words", () => {
    const history = deriveThreadSkillHistory(
      [
        userMessage("u1", "run-1", "$review this, then echo $HOME"),
        userMessage("u2", "run-2", "/deploy now", "agent"),
        userMessage("u3", "run-3", "costs $5 and /tmp is fine"),
      ],
      skills,
    );
    expect(
      history.map((entry) => [entry.name, entry.kind, entry.invokedBy, entry.targetIds]),
    ).toEqual([
      ["review", "mention", "user", ["message-u1"]],
      ["deploy", "mention", "agent", ["message-u2"]],
    ]);
  });

  it("keeps one entry per item and skill, in timeline order", () => {
    const repeated = toolCall("t1", "run-2", "Skill", { skill: "review" });
    const history = deriveThreadSkillHistory(
      [
        userMessage("u1", "run-1", "$deploy and again $deploy, plus $review"),
        repeated,
        repeated,
        toolCall("t2", "run-2", "Skill", { skill: "review" }),
      ],
      skills,
    );
    expect(history.map((entry) => entry.key)).toEqual([
      "u1:deploy",
      "u1:review",
      "t1:review",
      "t2:review",
    ]);
  });
});

describe("findTimelineRowIndexForIds", () => {
  const rows = [
    { kind: "message", id: "row-1", message: { id: "message-u1" } },
    { kind: "work", id: "row-2", groupedEntries: [{ id: "t0" }] },
  ] as unknown as MessagesTimelineRow[];

  it("finds the first id with a row, so a hidden tool call falls back to its run's message", () => {
    expect(findTimelineRowIndexForIds(rows, ["t0", "message-u1"])).toBe(1);
    expect(findTimelineRowIndexForIds(rows, ["t9", "message-u1"])).toBe(0);
    expect(findTimelineRowIndexForIds(rows, ["t9"])).toBe(-1);
  });
});

describe("moveSkillGridIndex", () => {
  it("moves through two columns and stays inside the list", () => {
    expect(moveSkillGridIndex(0, "ArrowRight", 5)).toBe(1);
    expect(moveSkillGridIndex(1, "ArrowDown", 5)).toBe(3);
    expect(moveSkillGridIndex(3, "ArrowDown", 5)).toBe(3);
    expect(moveSkillGridIndex(4, "ArrowUp", 5)).toBe(2);
    expect(moveSkillGridIndex(0, "ArrowLeft", 5)).toBe(0);
    expect(moveSkillGridIndex(0, "ArrowDown", 0)).toBe(-1);
  });
});
