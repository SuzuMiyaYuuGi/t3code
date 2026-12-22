import type { ThreadGroup } from "@t3tools/contracts";
import { groupTree, type GroupNode } from "./threadGroupTree";
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, UngroupIcon } from "lucide-react";

import type { SidebarThreadOrderingMode } from "@t3tools/contracts/settings";
import { msg, T, useGT, useMessages } from "gt-react";
import { CheckIcon, ListFilterIcon, PlusIcon } from "lucide-react";

import {
  sidebarThreadFilterCount,
  type SidebarThreadLifecycleFilter,
  type SidebarThreadStatusFilter,
} from "~/components/Sidebar.logic";
import type { SidebarViewMode } from "~/components/Sidebar.threadGroups";
import { Button } from "~/components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import { SidebarMenuButton } from "~/components/ui/sidebar";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { useSidebarThreadFilterStore } from "~/sidebarThreadFilterStore";

export interface SidebarFilterOption {
  readonly value: string;
  readonly label: string;
}

const STATUS_OPTIONS: ReadonlyArray<{ value: SidebarThreadStatusFilter; label: string }> = [
  { value: "working", label: msg("Working") },
  { value: "needs-you", label: msg("Needs you") },
  { value: "settled", label: msg("Settled") },
];

const LIFECYCLE_OPTIONS: ReadonlyArray<{ value: SidebarThreadLifecycleFilter; label: string }> = [
  { value: "pinned", label: msg("Pinned") },
  { value: "snoozed", label: msg("Snoozed") },
  { value: "archived", label: msg("Archived") },
];

const VIEW_MODE_OPTIONS: ReadonlyArray<{ value: SidebarViewMode; label: string }> = [
  { value: "default", label: msg("Standard rows") },
  { value: "compact", label: msg("Compact rows") },
  { value: "cards", label: msg("Cards") },
  { value: "grid", label: msg("Two-column grid") },
];

const SORT_OPTIONS: ReadonlyArray<{ value: SidebarThreadOrderingMode; label: string }> = [
  { value: "manual", label: msg("Manual") },
  { value: "last_input", label: msg("Last input") },
  { value: "updated_at", label: msg("Last used") },
  { value: "created_at", label: msg("Newest") },
];

function FilterRow(props: {
  readonly label: string;
  readonly checked: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={props.checked}
      onClick={props.onToggle}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none transition-colors hover:bg-accent focus-visible:bg-accent",
        props.checked ? "text-foreground" : "text-muted-foreground",
      )}
    >
      <CheckIcon className={cn("size-3.5 shrink-0", props.checked ? "opacity-100" : "opacity-0")} />
      <span className="min-w-0 flex-1 truncate">{props.label}</span>
    </button>
  );
}

function FilterSection(props: { readonly title: string; readonly children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-1">
      <span className="px-2 py-1 text-2xs font-semibold uppercase tracking-widest text-muted-foreground/80">
        {props.title}
      </span>
      {props.children}
    </div>
  );
}

/**
 * Sort order plus the four filter dimensions in one popover. Sort lives in
 * client settings (it is a preference worth syncing); the filters stay local
 * because they describe what the user is looking at right now.
 */
export function SidebarThreadFilterMenu(props: {
  readonly projectOptions: ReadonlyArray<SidebarFilterOption>;
  readonly providerOptions: ReadonlyArray<SidebarFilterOption>;
  readonly sortOrder: SidebarThreadOrderingMode;
  readonly onSortOrderChange: (sortOrder: SidebarThreadOrderingMode) => void;
  readonly groupByProject: boolean;
  readonly onGroupByProjectChange: (groupByProject: boolean) => void;
  readonly viewMode: SidebarViewMode;
  readonly onViewModeChange: (viewMode: SidebarViewMode) => void;
  /** Absent where no machine serves thread groups. */
  readonly groups: readonly GroupNode[];
  readonly onSubgroup?: ((id: string) => void) | undefined;
  readonly onManage: (kind: "rename" | "dissolve", group: ThreadGroup) => void;
  readonly onMove: (id: string, delta: -1 | 1) => void;
  readonly onNewThreadGroup?: (() => void) | undefined;
}) {
  const filter = useSidebarThreadFilterStore((state) => state.filter);
  const toggleStatus = useSidebarThreadFilterStore((state) => state.toggleStatus);
  const toggleProjectKey = useSidebarThreadFilterStore((state) => state.toggleProjectKey);
  const toggleProviderId = useSidebarThreadFilterStore((state) => state.toggleProviderId);
  const toggleLifecycle = useSidebarThreadFilterStore((state) => state.toggleLifecycle);
  const clear = useSidebarThreadFilterStore((state) => state.clear);
  const activeCount = sidebarThreadFilterCount(filter);
  const gt = useGT();
  const messages = useMessages();

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <SidebarMenuButton
                  size="icon"
                  type="button"
                  className="relative"
                  aria-label={
                    activeCount > 0 ? gt`Filter threads (${{ activeCount }})` : gt`Filter threads`
                  }
                />
              }
            >
              <ListFilterIcon />
              {activeCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute right-1 top-1 size-1.5 rounded-full bg-primary"
                />
              ) : null}
            </PopoverTrigger>
          }
        />
        <TooltipPopup side="right">
          <T>Sort and filter threads</T>
        </TooltipPopup>
      </Tooltip>
      <PopoverPopup align="start" side="bottom" width="sm" padding="compact">
        {/* The cap lives on this wrapper, not the popup: the popup's viewport sizes to its
            content, so a popup max-height let long project lists spill past the panel. */}
        <div className="max-h-[min(28rem,70vh)] overflow-y-auto">
          <FilterSection title={gt`Sort by`}>
            {SORT_OPTIONS.map((option) => (
              <FilterRow
                key={option.value}
                label={messages(option.label)}
                checked={props.sortOrder === option.value}
                onToggle={() => props.onSortOrderChange(option.value)}
              />
            ))}
          </FilterSection>
          <FilterSection title={gt`View`}>
            <FilterRow
              label={gt`Group by project`}
              checked={props.groupByProject}
              onToggle={() => props.onGroupByProjectChange(!props.groupByProject)}
            />
            {props.onNewThreadGroup ? (
              <button
                type="button"

                onClick={props.onNewThreadGroup}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:bg-accent"
              >
                <PlusIcon className="size-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{gt`New group…`}</span>
              </button>
            ) : null}
          </FilterSection>
          {props.groups.length > 0 && (
            <FilterSection title={gt`Thread groups`}>
              {groupTree(props.groups).map(({ group, path, ancestors, first, last }) => (
                <div
                  key={group.id}
                  className="flex items-center gap-1"
                  role="group"
                  aria-label={path}
                  style={{ paddingInlineStart: `${Math.min(ancestors.length, 4) * 0.5}rem` }}
                >
                  <Tooltip>
                    <TooltipTrigger
                      render={<span dir="auto" className="min-w-0 flex-1 truncate text-sm" />}
                    >
                      {group.name}
                    </TooltipTrigger>
                    <TooltipPopup>{path}</TooltipPopup>
                  </Tooltip>
                  {props.onSubgroup ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={gt`New subgroup in ${{ name: path }}`}
                      onClick={() => props.onSubgroup?.(group.id)}
                    >
                      <PlusIcon />
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={gt`Move up`}
                    disabled={first}
                    onClick={() => props.onMove(group.id, -1)}
                  >
                    <ArrowUpIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={gt`Move down`}
                    disabled={last}
                    onClick={() => props.onMove(group.id, 1)}
                  >
                    <ArrowDownIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={gt`Edit group`}
                    onClick={() => props.onManage("rename", group)}
                  >
                    <PencilIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={gt`Ungroup threads`}
                    onClick={() => props.onManage("dissolve", group)}
                  >
                    <UngroupIcon />
                  </Button>
                </div>
              ))}
            </FilterSection>
          )}
          <FilterSection title={gt`Layout`}>
            {VIEW_MODE_OPTIONS.map((option) => (
              <FilterRow
                key={option.value}
                label={messages(option.label)}
                checked={props.viewMode === option.value}
                onToggle={() => props.onViewModeChange(option.value)}
              />
            ))}
          </FilterSection>
          <FilterSection title={gt`Status`}>
            {STATUS_OPTIONS.map((option) => (
              <FilterRow
                key={option.value}
                label={messages(option.label)}
                checked={filter.statuses.includes(option.value)}
                onToggle={() => toggleStatus(option.value)}
              />
            ))}
          </FilterSection>
          {props.projectOptions.length > 1 || filter.projectKeys.length > 0 ? (
            <FilterSection title={gt`Project`}>
              {props.projectOptions.map((option) => (
                <FilterRow
                  key={option.value}
                  label={option.label}
                  checked={filter.projectKeys.includes(option.value)}
                  onToggle={() => toggleProjectKey(option.value)}
                />
              ))}
            </FilterSection>
          ) : null}
          {props.providerOptions.length > 1 || filter.providerIds.length > 0 ? (
            <FilterSection title={gt`Model`}>
              {props.providerOptions.map((option) => (
                <FilterRow
                  key={option.value}
                  label={option.label}
                  checked={filter.providerIds.includes(option.value)}
                  onToggle={() => toggleProviderId(option.value)}
                />
              ))}
            </FilterSection>
          ) : null}
          <FilterSection title={gt`Shelf`}>
            {LIFECYCLE_OPTIONS.map((option) => (
              <FilterRow
                key={option.value}
                label={messages(option.label)}
                checked={filter.lifecycles.includes(option.value)}
                onToggle={() => toggleLifecycle(option.value)}
              />
            ))}
          </FilterSection>
          {activeCount > 0 ? (
            <div className="border-t border-border/60 p-1 pt-1.5">
              <Button variant="ghost" size="sm" className="w-full" onClick={clear}>
                <T>Clear filters</T>
              </Button>
            </div>
          ) : null}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
