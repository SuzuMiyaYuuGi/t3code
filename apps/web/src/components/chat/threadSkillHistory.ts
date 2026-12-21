import type { ProviderMentionSkill } from "@t3tools/client-runtime/providerSkills";

import type { ThreadStructureVisibleTurnItem } from "@t3tools/client-runtime/state/models";
import { matchInlineSkills } from "@t3tools/shared/inlineSkills";
import { claudeSkillInvocation } from "@t3tools/shared/toolActivity";
import * as DateTime from "effect/DateTime";

export interface SkillHistoryEntry {
  readonly key: string;
  readonly name: string;
  /** `mention`: a `$skill` or leading `/skill` in a message; `tool`: the agent called the `Skill` tool. */
  readonly kind: "mention" | "tool";
  readonly invokedBy: "user" | "agent";
  readonly at: string | null;
  readonly runId: string | null;
  /** The first line of the message that started the run, when it is loaded. */
  readonly runPrompt: string | null;
  /** Timeline ids to reveal, best first: the item itself, then the message that started its run. */
  readonly targetIds: ReadonlyArray<string>;
}

const LEADING_SLASH_COMMAND = /^\s*\/([a-zA-Z0-9][a-zA-Z0-9:_-]*)(?=\s|$)/u;

function itemTime(item: ThreadStructureVisibleTurnItem["item"]): string | null {
  const at = item.startedAt ?? ("updatedAt" in item ? item.updatedAt : null);
  return at ? DateTime.formatIso(at) : null;
}

function mentionedSkillNames(text: string, skills: ReadonlyArray<ProviderMentionSkill>) {
  const names = new Set<string>();
  const slash = LEADING_SLASH_COMMAND.exec(text)?.[1];
  if (slash && skills.some((skill) => skill.name === slash)) names.add(slash);
  for (const match of matchInlineSkills(text, skills)) names.add(match.skill.name);
  return names;
}

/**
 * Skill invocations in a thread's loaded turn items, oldest first. Mentions only count for skills
 * the provider knows, so `$HOME` in a prompt is not a skill.
 */
export function deriveThreadSkillHistory(
  rows: ReadonlyArray<ThreadStructureVisibleTurnItem>,
  skills: ReadonlyArray<ProviderMentionSkill>,
): SkillHistoryEntry[] {
  const runMessages = new Map<string, { messageId: string; prompt: string | null }>();
  for (const { item } of rows) {
    if (item.type !== "user_message" || item.runId === null || runMessages.has(item.runId)) {
      continue;
    }
    const prompt = item.text.trim().split("\n", 1)[0]?.trim() || null;
    runMessages.set(item.runId, { messageId: item.messageId, prompt });
  }

  const entries: SkillHistoryEntry[] = [];
  const seen = new Set<string>();
  const push = (
    item: ThreadStructureVisibleTurnItem["item"],
    name: string,
    kind: SkillHistoryEntry["kind"],
    invokedBy: SkillHistoryEntry["invokedBy"],
    ownTargetId: string,
  ) => {
    // The same item can arrive more than once, such as a fork's inherited copy.
    const key = `${item.id}:${name}`;
    if (seen.has(key)) return;
    seen.add(key);
    const run = item.runId === null ? undefined : runMessages.get(item.runId);
    entries.push({
      key,
      name,
      kind,
      invokedBy,
      at: itemTime(item),
      runId: item.runId,
      runPrompt: run?.prompt ?? null,
      targetIds:
        run && run.messageId !== ownTargetId ? [ownTargetId, run.messageId] : [ownTargetId],
    });
  };

  for (const { item } of rows) {
    if (item.type === "user_message") {
      for (const name of mentionedSkillNames(item.text, skills)) {
        push(item, name, "mention", item.createdBy === "user" ? "user" : "agent", item.messageId);
      }
    } else if (item.type === "dynamic_tool") {
      const skill = claudeSkillInvocation(item.toolName, item.input);
      if (skill) push(item, skill.name, "tool", "agent", item.id);
    }
  }
  return entries;
}
