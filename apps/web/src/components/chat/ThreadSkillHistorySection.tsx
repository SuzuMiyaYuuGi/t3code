import type { ProviderMentionSkill } from "@t3tools/client-runtime/providerSkills";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { formatProviderSkillDisplayName } from "@t3tools/shared/inlineSkills";
import * as Schema from "effect/Schema";
import { T, useGT, useMessages } from "gt-react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useEnvironmentSettings } from "../../hooks/useSettings";
import { useQuietThreadVisibleTurnItems, useThreadHistory } from "../../state/entities";
import { requestTimelineReveal } from "../../timelineRevealStore";
import { formatDayAwareTimestamp } from "../../timestampFormat";
import { SkillChipIcon } from "./SkillInlineText";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import { THREAD_DETAILS_PANEL_ROW_CONTENT_CLASS } from "./threadDetailsPanelStyles";
import { deriveThreadSkillHistory, type SkillHistoryEntry } from "./threadSkillHistory";

const SKILL_HISTORY_OPEN_STORAGE_KEY = "t3code:thread-details:skill-history-open";

export function ThreadSkillHistorySection(props: {
  environmentId: EnvironmentId;
  threadId: ThreadId;
  skills: ReadonlyArray<ProviderMentionSkill>;
}) {
  const gt = useGT();
  const m = useMessages();
  const threadRef = { environmentId: props.environmentId, threadId: props.threadId };
  const rows = useQuietThreadVisibleTurnItems(threadRef);
  const history = useThreadHistory(threadRef);
  const { timestampFormat } = useEnvironmentSettings(props.environmentId);
  const [open, setOpen] = useLocalStorage(SKILL_HISTORY_OPEN_STORAGE_KEY, true, Schema.Boolean);
  const entries = deriveThreadSkillHistory(rows, props.skills);
  // Older turns, or collapsed work the server has not sent, may hold more calls.
  const partial = history.hasMoreHistory || rows.some((row) => row.item.deferredWork !== undefined);

  const invokedByLabel = (entry: SkillHistoryEntry) =>
    entry.kind === "tool"
      ? gt`Called by the agent`
      : entry.invokedBy === "user"
        ? gt`Mentioned by you`
        : gt`Mentioned by an agent`;
  const skillLabel = (name: string) => {
    const skill = props.skills.find((candidate) => candidate.name === name);
    return skill ? formatProviderSkillDisplayName(skill) : name;
  };

  return (
    <ThreadDetailsSection
      headingId="thread-details-skill-history-heading"
      title={gt`Called Skill History`}
      expanded={open}
      onExpandedChange={setOpen}
      summary={entries.length > 0 ? entries.length : undefined}
    >
      <div className="flex flex-col gap-1">
        {entries.length === 0 ? (
          <p className="px-2.5 py-1.5 text-xs text-muted-foreground">
            {partial ? (
              <T>No skills called in the loaded history.</T>
            ) : (
              <T>No skills called in this thread yet.</T>
            )}
          </p>
        ) : (
          <ul
            aria-label={gt`Called skills`}
            className="m-0 max-h-[13.5rem] list-none overflow-y-auto p-0"
          >
            {entries.map((entry) => (
              <li key={entry.key}>
                <button
                  type="button"
                  onClick={() =>
                    requestTimelineReveal({
                      threadKey: scopedThreadKey(threadRef),
                      targetIds: entry.targetIds,
                    })
                  }
                  className={`flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-lg py-1.5 ${THREAD_DETAILS_PANEL_ROW_CONTENT_CLASS} outline-none hover:bg-black/[0.035] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70 dark:hover:bg-white/[0.08]`}
                >
                  <span className="flex w-full min-w-0 items-center gap-1.5 text-sm font-medium text-foreground/80">
                    <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-3.5">
                      <SkillChipIcon />
                    </span>
                    <span className="min-w-0 truncate">{skillLabel(entry.name)}</span>
                    {entry.at ? (
                      <span className="ms-auto shrink-0 text-xs font-normal tabular-nums text-muted-foreground">
                        {formatDayAwareTimestamp(
                          entry.at,
                          timestampFormat,
                          undefined,
                          undefined,
                          m,
                        )}
                      </span>
                    ) : null}
                  </span>
                  <span className="flex w-full min-w-0 gap-1 ps-5.5 text-xs text-muted-foreground">
                    <span className="shrink-0">{invokedByLabel(entry)}</span>
                    {entry.runPrompt ? (
                      <span className="min-w-0 truncate">
                        <span aria-hidden>· </span>
                        {gt`Run: ${{ prompt: entry.runPrompt }}`}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {partial && entries.length > 0 ? (
          <p className="px-2.5 text-2xs text-muted-foreground">
            <T>From loaded history. Load earlier messages in the chat to see older calls.</T>
          </p>
        ) : null}
      </div>
    </ThreadDetailsSection>
  );
}
