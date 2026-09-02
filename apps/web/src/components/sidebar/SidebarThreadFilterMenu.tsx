"use client";

import type { SidebarThreadSortOrder } from "@t3tools/contracts/settings";
import { CheckIcon, ListFilterIcon } from "lucide-react";

import {
  sidebarThreadFilterCount,
  type SidebarThreadLifecycleFilter,
  type SidebarThreadStatusFilter,
} from "~/components/Sidebar.logic";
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
  { value: "working", label: "Working" },
  { value: "needs-you", label: "Needs you" },
  { value: "settled", label: "Settled" },
];

const LIFECYCLE_OPTIONS: ReadonlyArray<{ value: SidebarThreadLifecycleFilter; label: string }> = [
  { value: "pinned", label: "Pinned" },
  { value: "snoozed", label: "Snoozed" },
  { value: "archived", label: "Archived" },
];

const SORT_OPTIONS: ReadonlyArray<{ value: SidebarThreadSortOrder; label: string }> = [
  { value: "updated_at", label: "Last used" },
  { value: "created_at", label: "Newest" },
];

function FilterRow(props: {
  readonly label: string;
  readonly checked: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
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
      <span className="px-2 py-1 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/80">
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
  readonly sortOrder: SidebarThreadSortOrder;
  readonly onSortOrderChange: (sortOrder: SidebarThreadSortOrder) => void;
}) {
  const filter = useSidebarThreadFilterStore((state) => state.filter);
  const toggleStatus = useSidebarThreadFilterStore((state) => state.toggleStatus);
  const toggleProjectKey = useSidebarThreadFilterStore((state) => state.toggleProjectKey);
  const toggleProviderId = useSidebarThreadFilterStore((state) => state.toggleProviderId);
  const toggleLifecycle = useSidebarThreadFilterStore((state) => state.toggleLifecycle);
  const clear = useSidebarThreadFilterStore((state) => state.clear);
  const activeCount = sidebarThreadFilterCount(filter);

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
                  className="relative focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
                  aria-label={
                    activeCount > 0 ? `Filter threads (${activeCount})` : "Filter threads"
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
        <TooltipPopup side="right">Sort and filter threads</TooltipPopup>
      </Tooltip>
      <PopoverPopup
        align="start"
        side="bottom"
        className="max-h-[min(28rem,70vh)] w-64 overflow-y-auto p-1"
      >
        <FilterSection title="Sort by">
          {SORT_OPTIONS.map((option) => (
            <FilterRow
              key={option.value}
              label={option.label}
              checked={props.sortOrder === option.value}
              onToggle={() => props.onSortOrderChange(option.value)}
            />
          ))}
        </FilterSection>
        <FilterSection title="Status">
          {STATUS_OPTIONS.map((option) => (
            <FilterRow
              key={option.value}
              label={option.label}
              checked={filter.statuses.includes(option.value)}
              onToggle={() => toggleStatus(option.value)}
            />
          ))}
        </FilterSection>
        {props.projectOptions.length > 1 ? (
          <FilterSection title="Project">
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
        {props.providerOptions.length > 1 ? (
          <FilterSection title="Model">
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
        <FilterSection title="Shelf">
          {LIFECYCLE_OPTIONS.map((option) => (
            <FilterRow
              key={option.value}
              label={option.label}
              checked={filter.lifecycles.includes(option.value)}
              onToggle={() => toggleLifecycle(option.value)}
            />
          ))}
        </FilterSection>
        {activeCount > 0 ? (
          <div className="border-t border-border/60 p-1 pt-1.5">
            <Button variant="ghost" size="sm" className="w-full" onClick={clear}>
              Clear filters
            </Button>
          </div>
        ) : null}
      </PopoverPopup>
    </Popover>
  );
}
