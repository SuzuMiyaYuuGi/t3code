import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { threadGroupPullRequestCount } from "@t3tools/client-runtime/state/thread-groups";
import {
  canSnooze,
  hasQueuedTurnStart,
  QUEUED_TURN_START_GRACE_MS,
} from "@t3tools/client-runtime/state/thread-settled";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { TimestampFormat } from "@t3tools/contracts/settings";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import * as Schema from "effect/Schema";
import { useLayoutEffect, useState } from "react";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useDeadlinePassed } from "../../hooks/useDeadline";
import { observeResize } from "~/lib/observeResize";
import { useUiStateStore } from "../../uiStateStore";
import { pickSnoozePreset, resolveSnoozePresets, type SnoozePreset } from "../Sidebar.snooze";
import { requestCustomSnooze } from "../customSnoozeDialogStore";
import type { CatalogGroup } from "../../state/threadGroups";
import { groupTree, threadGroupValue } from "./threadGroupTree";
import type {
  EnvironmentId,
  ProjectIconColor,
  ScopedProjectRef,
  ThreadGroup,
} from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import {
  AlarmClockOffIcon,
  ClockIcon,
  ChevronDownIcon,
  CircleCheckIcon,
  EllipsisIcon,
  PencilIcon,
  FolderPlusIcon,
  PinIcon,
  PinOffIcon,
  SquarePenIcon,
  Undo2Icon,
  UngroupIcon,
} from "lucide-react";
import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { ThreadGroupIcon } from "../ProjectFavicon";
import { projectIconTintClassName } from "../../projectIconColors";
import {
  animateSidebarLayoutChanges,
  resolveThreadLastVisitedAt,
  type SidebarListItem,
  type SidebarSection,
  type ThreadGroupDestination,
} from "../Sidebar.logic";
import {
  SIDEBAR_GROUP_DRAG_OFFSET,
  SIDEBAR_SORTABLE_DRAG_DISABLED,
  SIDEBAR_SORTABLE_DRAG_ENABLED,
  SnoozeWakeLabel,
  TopStatusIcon,
  resolveThreadStatusPresentation,
} from "./SidebarThreadRow";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
  MenuSub,
  MenuSubTrigger,
  MenuSubPopup,
  MenuItemDetail,
} from "../ui/menu";

type Thread = EnvironmentThreadShell;
interface Outline {
  readonly groupKey: string;
  readonly scoped: boolean;
  readonly depth: number;
  readonly foldedUnder?: { readonly id: string; readonly depth: number };
  readonly environmentId: EnvironmentId;
  readonly parentRow: string | undefined;
  readonly total: number;
  readonly hasChildren: boolean;
  readonly id: string;
  readonly group: ThreadGroup;
  readonly members: readonly Thread[];
  /** The Settled page lists only some of the group's loaded settled threads. */
  readonly partial: boolean;
  readonly section: SidebarSection;
  readonly active: boolean;
  readonly collapsed: boolean;
  readonly sharedWakeAt: string | null;
}

// Lower is more urgent. A status left out, like offline, leaves the heading its count.
const HEADING_STATUS_RANK: Partial<Record<ThreadListStatus, number>> = {
  input: 0,
  approval: 1,
  request: 2,
  limited: 2,
  failed: 3,
  preparing: 4,
  working: 4,
  waiting: 5,
};
const UNREAD_DONE_RANK = 6;

/** The status of the member whose row status is most urgent, or null when none has one. */
function resolveHeadingStatus(
  members: readonly Thread[],
  localLastVisitedAtById: Readonly<Record<string, string>>,
) {
  let best: { status: ThreadListStatus; unread: boolean; goal: boolean; rank: number } | null =
    null;
  for (const thread of members) {
    const lastVisitedAt = resolveThreadLastVisitedAt(
      thread.lastVisitedAt,
      localLastVisitedAtById[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
    );
    const row = { ...thread, lastVisitedAt };
    const status = resolveThreadListRowStatus(row);
    const unread = status === "ready" && hasUnseenCompletion(row);
    const rank =
      status === "ready" ? (unread ? UNREAD_DONE_RANK : undefined) : HEADING_STATUS_RANK[status];
    if (rank !== undefined && (best === null || rank < best.rank)) {
      best = { status, unread, goal: thread.goal?.status === "active", rank };
    }
  }
  return best;
}

/** The group of a heading's row id. Undefined for a thread row. */
export const outlineGroupId = (rowId: string) => /^group:[a-z]+:(.+)$/.exec(rowId)?.[1];
/** The section a heading's row id lists in. */
export const outlineSection = (rowId: string) => /^group:([a-z]+):/.exec(rowId)?.[1];

// Snoozed and Settled hold threads set aside, so their groups start collapsed.
const startsCollapsed = (section: SidebarSection) => section === "snoozed" || section === "settled";

// A saved key is a group toggled away from how its section starts. Pinned and Active cannot
// list the same group together, so sharing the bare group id preserves the state across
// pin/unpin and keeps existing saved entries working. Parked shelves keep section-scoped keys
// so toggling there never collapses or expands the same group above the viewport.
function collapseKey(section: SidebarSection, groupId: string) {
  return startsCollapsed(section) ? `${section}:${groupId}` : groupId;
}

const keyOf = (thread: Thread) => scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));

function sidebarOutlines(
  sections: ReadonlyArray<readonly [SidebarSection, readonly Thread[]]>,
  toggled: ReadonlySet<string>,
  activeKey: string | null,
  settledThreads: readonly Thread[],
  loadedThreads: readonly Thread[],
  catalog: readonly CatalogGroup[],
  showEmpty: boolean,
  groupsFirst: boolean,
) {
  const outlines = new Map<string, Outline>();
  const groupOutlines = new Map<string, Outline>();
  // A flat group may be shared by id. A nested branch belongs to its machine.
  // Scope only conflicting ids so existing collapse keys keep working.
  const owners = new Map<string, EnvironmentId>();
  const shared = new Set<string>();
  const nested = new Set<string>();
  const remember = (id: string, machine: EnvironmentId) => {
    if (owners.has(id) && owners.get(id) !== machine) shared.add(id);
    owners.set(id, machine);
  };
  for (const g of catalog) {
    remember(g.id, g.environmentId);
    if (g.parentId) {
      nested.add(g.id);
      nested.add(g.parentId);
    }
  }
  for (const t of loadedThreads) if (t.group) remember(t.group.id, t.environmentId);
  const groupKey = (id: string, machine: EnvironmentId) =>
    shared.has(id) && nested.has(id) ? `${machine}/${id}` : id;
  const groupedMembers = (items: readonly Thread[]) => {
    const result = new Map<string, Thread[]>();
    for (const thread of items) {
      if (!thread.group) continue;
      const key = groupKey(thread.group.id, thread.environmentId);
      const members = result.get(key);
      if (members) members.push(thread);
      else result.set(key, [thread]);
    }
    return result;
  };
  const settledGroups = groupedMembers(settledThreads);
  const groupIcons = new Map<string, NonNullable<ThreadGroup["icon"]>>();
  const populated = new Set<string>();
  for (const thread of loadedThreads) {
    if (!thread.group) continue;
    const key = groupKey(thread.group.id, thread.environmentId);
    populated.add(key);
    if (thread.group.icon && !groupIcons.has(key)) groupIcons.set(key, thread.group.icon);
  }
  const saved = new Map(catalog.map((g) => [groupKey(g.id, g.environmentId), g]));
  const tree = groupTree(
    [...saved].map(([id, { parentId, ...g }]) => ({
      ...g,
      id,
      ...(parentId ? { parentId: groupKey(parentId, g.environmentId) } : {}),
    })),
  );
  const byId = new Map(tree.map((entry) => [entry.group.id, entry]));
  const sectionGroups = sections.map(([section, threads]) => ({
    section,
    groups: groupedMembers(threads),
  }));
  // Each shelf gets its own ancestors. Empty groups appear only once, near their parent.
  const shelf = new Map<string, SidebarSection>();
  for (const { section, groups } of sectionGroups) {
    for (const id of groups.keys()) {
      for (const key of [id, ...(byId.get(id)?.ancestors ?? [])]) {
        if (!shelf.has(key)) shelf.set(key, section);
      }
    }
  }
  const emptyRows: SidebarListItem[] = [];
  const blocks = new Map<string, SidebarListItem[]>();
  for (const { section, groups } of sectionGroups) {
    const visible = new Set<string>();
    const firstKey = new Map<string, string>();
    const counts = new Map<string, number>();
    const hasChildren = new Set<string>();
    const activeGroups = new Set<string>();
    for (const [id, members] of groups) {
      const ancestors = byId.get(id)?.ancestors ?? [];
      const root = ancestors[0] ?? id;
      if (!firstKey.has(root)) firstKey.set(root, keyOf(members[0]!));
      const active = activeKey !== null && members.some((t) => keyOf(t) === activeKey);
      for (const key of [...ancestors, id]) {
        visible.add(key);
        counts.set(key, (counts.get(key) ?? 0) + members.length);
        if (key !== id) hasChildren.add(key);
        if (active) activeGroups.add(key);
      }
    }
    if (showEmpty) {
      for (const { group, ancestors } of tree) {
        if (populated.has(group.id) || shelf.has(group.id)) continue;
        const root = ancestors[0] ?? group.id;
        if ((shelf.get(root) ?? "active") !== section) continue;
        visible.add(group.id);
        for (const id of ancestors) {
          visible.add(id);
          hasChildren.add(id);
        }
      }
    }
    const orderedIds = [
      ...tree.map(({ group }) => group.id).filter((id) => visible.has(id)),
      ...[...groups.keys()].filter((id) => !saved.has(id)),
    ];
    // The active shelf sorts roots by the catalog, even when the first member belongs
    // to a later child. Other shelves and manual order retain the first member's slot.
    const catalogOrder = groupsFirst && section === "active";
    const activeSlot = firstKey.values().next().value;
    const hidden = new Map<string, Outline>();
    for (const groupId of orderedIds) {
      const entry = byId.get(groupId);
      const ancestors = entry?.ancestors ?? [];
      const parent = ancestors.at(-1);
      const members = groups.get(groupId) ?? [];
      const first = members[0];
      const original = saved.get(groupId);
      const source = first?.group ?? (original && threadGroupValue(original));
      const environmentId = first?.environmentId ?? entry?.group.environmentId;
      if (!source || !environmentId) continue;
      const id = `group:${section}:${groupId}`;
      const icon = groupIcons.get(groupId);
      const collapsed = toggled.has(collapseKey(section, groupId)) !== startsCollapsed(section);
      const foldedUnder = parent ? hidden.get(parent) : undefined;
      const outline: Outline = {
        ...(foldedUnder ? { foldedUnder } : {}),
        id,
        groupKey: groupId,
        scoped: nested.has(source.id),
        environmentId,
        depth: ancestors.length,
        parentRow: parent ? `group:${section}:${parent}` : undefined,
        total: counts.get(groupId) ?? 0,
        hasChildren: hasChildren.has(groupId),
        group: icon ? { ...source, icon } : source,
        section,
        members,
        collapsed,
        active: activeGroups.has(groupId),
        partial:
          section === "settled" && (settledGroups.get(groupId)?.length ?? 0) > members.length,
        sharedWakeAt:
          section === "snoozed" &&
          first &&
          members.every((t) => t.snoozedUntil === first.snoozedUntil)
            ? (first.snoozedUntil ?? null)
            : null,
      };
      groupOutlines.set(id, outline);
      for (const thread of members) outlines.set(keyOf(thread), outline);
      if (foldedUnder || collapsed) hidden.set(groupId, foldedUnder ?? outline);
      const slot = catalogOrder ? activeSlot : firstKey.get(ancestors[0] ?? groupId);
      const rows = slot ? (blocks.get(slot) ?? []) : emptyRows;
      if (!foldedUnder)
        rows.push({
          kind: "group",
          key: id,
          group: groupId,
          section,
          ...(collapsed ? { collapsed: true } : {}),
        });
      for (const member of members) {
        const key = keyOf(member);
        rows.push({
          kind: "thread",
          key,
          group: groupId,
          section,
          ...((foldedUnder || collapsed) && key !== activeKey ? { hidden: true } : {}),
        });
      }
      if (slot) blocks.set(slot, rows);
    }
  }
  const rowsOf = (list: readonly Thread[], section: SidebarSection) => {
    const rows: SidebarListItem[] = section === "active" && groupsFirst ? [...emptyRows] : [];
    for (const thread of list) {
      const key = keyOf(thread);
      if (outlines.has(key)) rows.push(...(blocks.get(key) ?? []));
      else rows.push({ kind: "thread", key, section });
    }
    if (section === "active" && !groupsFirst) rows.push(...emptyRows);
    return rows;
  };
  return {
    outlines,
    groupOutlines,
    groupedMembers,
    blocks,
    rowsOf,
    hasEmptyGroups: emptyRows.length > 0,
  };
}

const COLLAPSED_GROUPS_KEY = "t3code:sidebar:collapsed-groups";
const CollapsedGroupIds = Schema.Array(Schema.String);
const MAX_COLLAPSED_GROUPS = 200;
const NO_COLLAPSED_GROUPS: ReadonlyArray<string> = [];

/**
 * The sidebar's group outlines and the collapse state they depend on. This is a hook so that
 * its maps are frozen for the sidebar: a map built in the sidebar's render and read on both
 * sides of a hook call stops the compiler from caching the drag callbacks.
 */
export function useSidebarOutlines(input: {
  readonly catalog: readonly CatalogGroup[];
  readonly showEmpty: boolean;
  readonly groupsFirst: boolean;
  readonly sections: ReadonlyArray<readonly [SidebarSection, readonly Thread[]]>;
  readonly routeKey: string | null;
  /** Every thread key the sections list, in order. */
  readonly threadKeys: readonly string[];
  /** Every loaded settled thread, to tell a group the Settled page shows in part. */
  readonly settledThreads: readonly Thread[];
  /** Every loaded thread, so a heading finds its group's icon in a closed section. */
  readonly loadedThreads: readonly Thread[];
}) {
  const { routeKey, threadKeys } = input;
  const [stored, setStored] = useLocalStorage(
    COLLAPSED_GROUPS_KEY,
    NO_COLLAPSED_GROUPS,
    CollapsedGroupIds,
  );
  const toggleGroup = (section: SidebarSection, groupId: string) => {
    const key = collapseKey(section, groupId);
    // The list can hide a group's threads, so ids it does not show stay saved. The cap bounds storage.
    setStored((ids) =>
      ids.includes(key)
        ? ids.filter((id) => id !== key)
        : [...ids, key].slice(-MAX_COLLAPSED_GROUPS),
    );
  };
  const { outlines, groupOutlines, groupedMembers, blocks, rowsOf, hasEmptyGroups } =
    sidebarOutlines(
      input.sections,
      new Set(stored),
      routeKey,
      input.settledThreads,
      input.loadedThreads,
      input.catalog,
      input.showEmpty,
      input.groupsFirst,
    );
  return {
    outlines,
    groupOutlines,
    rowsOf,
    hasEmptyGroups,
    groupedMembers,
    groupOutlinesByGroup: new Map(
      [...groupOutlines.values()].map((outline) => [outline.groupKey, outline]),
    ),
    toggleGroup,
    orderedThreadKeys: threadKeys.flatMap((key) =>
      outlines.has(key)
        ? (blocks.get(key) ?? []).flatMap((row) =>
            row.kind === "thread" && !row.hidden ? [row.key] : [],
          )
        : [key],
    ),
  };
}

export function SidebarThreadGroup(props: {
  outline: Outline;
  canEdit: boolean;
  canSettle: boolean;
  canPin: boolean;
  /** Pins the threads under the heading, or in Pinned unpins every pinned thread of the group. */
  onPin: (outlineId: string) => void;
  /** Dragging the heading moves the group. */
  draggable: boolean;
  /** The drag left the list, so the heading stays in place. */
  contextDrag: boolean;
  onToggle: () => void;
  onNewSubgroup?: (() => void) | undefined;
  onSettle: () => void;
  timestampFormat: TimestampFormat;
  onSnooze: (choice: Pick<SnoozePreset, "snoozedUntil">) => void;
  onWake: () => void;
  onEdit: (action: "rename" | "dissolve") => void;
  /** Read when the menu opens: the projects and machines a new thread in the group can start in. */
  newThreadDestinations: () => readonly ThreadGroupDestination[];
  onNewThread: (projectRef: ScopedProjectRef) => void;
  tint: ProjectIconColor | undefined;
}) {
  const gt = useGT();
  const { group, active, collapsed, members, id, section } = props.outline;
  const settled = section === "settled";
  const snoozed = section === "snoozed";
  // Pinning promotes snoozed and settled threads, so those sections do not offer it.
  const pinnable = !settled && !snoozed;
  const m = useMessages();
  const [presets, setPresets] = useState<readonly SnoozePreset[]>([]);
  const [destinations, setDestinations] = useState<readonly ThreadGroupDestination[]>([]);
  const { environmentId } = props.outline;
  const [menuOpen, setMenuOpen] = useState(false);
  // Right click opens the menu at the pointer; the ⋯ button opens it under the button.
  const [menuPoint, setMenuPoint] = useState<{ x: number; y: number } | null>(null);
  // Read when the menu opens and advanced only at the edges of a member's
  // queued-turn grace, the one clock input to whether the group may snooze. The
  // grace spans both sides of the message time, so a message dated ahead by
  // another device's clock enters it later.
  const [snoozeGateNowMs, setSnoozeGateNowMs] = useState(0);
  const snoozeGateNow = new Date(snoozeGateNowMs).toISOString();
  let snoozeGateEdgeAt: number | null = null;
  if (menuOpen && !snoozed) {
    for (const member of members) {
      const messageAt = Date.parse(member.latestUserMessageAt ?? "");
      if (Number.isNaN(messageAt)) continue;
      if (!hasQueuedTurnStart(member, { now: member.latestUserMessageAt ?? "" })) continue;
      // The grace holds through its last millisecond, so it ends one after.
      for (const edgeAt of [
        messageAt - QUEUED_TURN_START_GRACE_MS,
        messageAt + QUEUED_TURN_START_GRACE_MS + 1,
      ]) {
        if (edgeAt <= snoozeGateNowMs) continue;
        if (snoozeGateEdgeAt === null || edgeAt < snoozeGateEdgeAt) snoozeGateEdgeAt = edgeAt;
      }
    }
  }
  const snoozeGateEdgePassed = useDeadlinePassed(snoozeGateEdgeAt);
  if (snoozeGateEdgePassed && snoozeGateEdgeAt !== null) {
    const edgeAt = snoozeGateEdgeAt;
    // Reading the clock in the updater moves past every edge that passed meanwhile
    // (e.g. across a laptop sleep) in one step.
    setSnoozeGateNowMs(() => Math.max(Date.now(), edgeAt));
  }
  const prepareMenu = () => {
    const now = new Date();
    setSnoozeGateNowMs(now.getTime());
    setDestinations(props.newThreadDestinations());
    if (!snoozed) setPresets(resolveSnoozePresets(now, props.timestampFormat, environmentId, m));
  };
  const sharedWake = props.outline.sharedWakeAt;
  const localLastVisitedAtById = useUiStateStore((state) =>
    collapsed ? state.threadLastVisitedAtById : null,
  );
  const headingStatus = localLastVisitedAtById
    ? resolveHeadingStatus(members, localLastVisitedAtById)
    : null;
  const status = headingStatus
    ? resolveThreadStatusPresentation(gt, { ...headingStatus, woke: false })
    : null;
  const pullRequestCount = threadGroupPullRequestCount(members);
  const pullRequestLabel = `${pullRequestCount}${props.outline.partial ? "+" : ""}`;
  const { listeners, node, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: props.draggable ? SIDEBAR_SORTABLE_DRAG_ENABLED : SIDEBAR_SORTABLE_DRAG_DISABLED,
    animateLayoutChanges: animateSidebarLayoutChanges,
  });
  const [cutOffName, setCutOffName] = useState<string | null>(null);
  const dragging = isDragging && !props.contextDrag;
  const offset = dragging ? (transform?.y ?? 0) : null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- publishes the lifted heading's offset to its member rows, so they move in the same frame
  useLayoutEffect(() => {
    const keys = new Set(
      members.map((t) => scopedThreadKey(scopeThreadRef(t.environmentId, t.id))),
    );
    for (
      let row = node.current?.nextElementSibling;
      row instanceof HTMLElement && keys.has(row.dataset.threadItem ?? "");
      row = row.nextElementSibling
    ) {
      if (offset === null) row.style.removeProperty(SIDEBAR_GROUP_DRAG_OFFSET);
      else row.style.setProperty(SIDEBAR_GROUP_DRAG_OFFSET, `${offset}px`);
    }
  }, [members, node, offset]);
  return (
    <li
      ref={setNodeRef}
      data-group-depth={props.outline.depth}
      data-thread-group-target={id}
      // The gap above is padding: the drag preview sums row heights and ignores margins.
      className={cn(
        "group/thread-group relative flex h-9 shrink-0 list-none items-center pt-1",
        props.tint &&
          cn(
            "isolate before:absolute before:inset-x-0 before:top-1 before:bottom-0 before:-z-10 before:rounded-t-md",
            collapsed && "before:rounded-b-md",
            projectIconTintClassName(props.tint),
          ),
        dragging && "z-20 rounded-md bg-sidebar shadow-lg",
      )}
      style={{
        paddingInlineStart: `${Math.min(props.outline.depth, 6) * 0.875}rem`,
        transform: props.contextDrag ? undefined : CSS.Translate.toString(transform),
        transition,
        visibility: !dragging && transform?.scaleY === 0 ? "hidden" : undefined,
      }}
      // React bubbles events from the portaled menu here; only the heading's own DOM counts.
      onPointerDown={(event) => {
        if (event.currentTarget.contains(event.target as Node)) listeners?.onPointerDown?.(event);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        if (!event.currentTarget.contains(event.target as Node)) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        // The keyboard menu key reports no pointer position.
        setMenuPoint(
          event.clientX === 0 && event.clientY === 0
            ? { x: bounds.left, y: bounds.bottom }
            : { x: event.clientX, y: event.clientY },
        );
        prepareMenu();
        setMenuOpen(true);
      }}
    >
      <button
        type="button"
        data-sidebar-row={id}
        data-sidebar-parent={
          props.outline.parentRow ??
          (section === "active" || section === "pinned" ? undefined : `shelf:${section}`)
        }
        aria-expanded={!collapsed}
        onClick={props.onToggle}
        className={cn(
          // The count ends where the rows' status icons end. A touch screen shows the menu button beside it.
          "flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md ps-1.5 pe-2.5 any-pointer-coarse:pe-9 text-left text-sm font-medium outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          "group-data-thread-move-over/thread-group:bg-sidebar-row-hover group-data-thread-move-over/thread-group:ring-2 group-data-thread-move-over/thread-group:ring-inset group-data-thread-move-over/thread-group:ring-primary",
          active
            ? "text-sidebar-foreground"
            : "text-sidebar-foreground/75 hover:text-sidebar-foreground",
        )}
      >
        <ChevronDownIcon
          className={cn("size-3 shrink-0 text-icon-muted", collapsed && "-rotate-90")}
        />
        {group.icon ? <ThreadGroupIcon icon={group.icon} className="size-4 shrink-0" /> : null}
        <SharedTooltipTrigger
          render={
            <span
              ref={(name) => {
                if (name === null) return;
                return observeResize(name, () =>
                  setCutOffName(name.scrollWidth > name.clientWidth ? group.name : null),
                );
              }}
              className="min-w-0 flex-1 truncate"
              dir={textDirection(group.name)}
            />
          }
          label={group.name}
          align="start"
          disabled={cutOffName !== group.name || isDragging || menuOpen}
        >
          {group.name}
        </SharedTooltipTrigger>
        {sharedWake ? (
          <span className="flex shrink-0 items-center gap-1 text-xs font-normal text-info-foreground">
            <ClockIcon className="size-3" />
            <SnoozeWakeLabel snoozedUntil={sharedWake} />
          </span>
        ) : null}
        {pullRequestCount > 0 ? (
          <span className="flex shrink-0 items-center gap-0.5 text-xs font-normal text-secondary-label tabular-nums">
            <PullRequestGlyph.pullRequest aria-hidden className="size-3" />
            <span aria-hidden>{pullRequestLabel}</span>
            <span className="sr-only">{gt`Pull requests: ${{ count: pullRequestLabel }}`}</span>
          </span>
        ) : null}
        <span
          className={cn(
            "flex min-w-3 justify-center text-xs font-normal text-secondary-label tabular-nums not-any-pointer-coarse:group-has-[[data-sidebar-action-for]:focus-visible]/thread-group:opacity-0 not-any-pointer-coarse:group-any-hover/thread-group:opacity-0",
            menuOpen && "not-any-pointer-coarse:opacity-0",
          )}
        >
          {status ? (
            <>
              <TopStatusIcon
                icon={status.icon}
                className={status.icon === "waiting" ? "text-info-foreground" : status.className}
              />
              <span className="sr-only">{status.label}</span>
            </>
          ) : (
            <>
              {props.outline.total}
              {props.outline.partial ? "+" : null}
            </>
          )}
        </span>
      </button>
      <Menu
        open={menuOpen}
        onOpenChange={(open) => {
          if (open) {
            setMenuPoint(null);
            prepareMenu();
          }
          setMenuOpen(open);
        }}
      >
        {/* Sits over the count, which hides while this shows. The open menu takes the hover. */}
        <span
          className={cn(
            "absolute top-1 right-0.5 bottom-0 flex items-center opacity-0 group-any-hover/thread-group:opacity-100 has-[:focus-visible]:opacity-100 any-pointer-coarse:opacity-100 sm:right-1",
            menuOpen && "opacity-100",
          )}
        >
          <MenuTrigger
            render={
              <Button
                data-sidebar-action-for={id}
                size="icon-xs"
                variant="ghost-muted"
                aria-label={gt`Group actions for ${{ name: group.name }}`}
              />
            }
          >
            <EllipsisIcon />
          </MenuTrigger>
        </span>
        <MenuPopup
          align={menuPoint ? "start" : "end"}
          {...(menuPoint
            ? {
                sideOffset: 0,
                anchor: {
                  getBoundingClientRect: () =>
                    DOMRect.fromRect({ x: menuPoint.x, y: menuPoint.y, width: 0, height: 0 }),
                },
              }
            : {})}
        >
          {props.onNewSubgroup ? (
            <MenuItem disabled={!props.canEdit} onClick={props.onNewSubgroup}>
              <FolderPlusIcon />
              <T>New subgroup…</T>
            </MenuItem>
          ) : null}
          {destinations.length > 1 ? (
            <MenuSub>
              <MenuSubTrigger>
                <SquarePenIcon />
                <T>New thread in group</T>
              </MenuSubTrigger>
              <MenuSubPopup>
                {destinations.map(({ projectRef, projectLabel, environmentLabel }) => (
                  <MenuItem
                    key={`${projectRef.environmentId}:${projectRef.projectId}`}
                    onClick={() => props.onNewThread(projectRef)}
                  >
                    {projectLabel}
                    {environmentLabel ? <MenuItemDetail>{environmentLabel}</MenuItemDetail> : null}
                  </MenuItem>
                ))}
              </MenuSubPopup>
            </MenuSub>
          ) : (
            <MenuItem
              disabled={destinations.length === 0}
              onClick={() => {
                const [destination] = destinations;
                if (destination) props.onNewThread(destination.projectRef);
              }}
            >
              <SquarePenIcon />
              <T>New thread in group</T>
            </MenuItem>
          )}
          <MenuSeparator />
          {pinnable ? (
            <MenuItem disabled={!props.canPin} onClick={() => props.onPin(id)}>
              {section === "pinned" ? <PinOffIcon /> : <PinIcon />}
              {section === "pinned" ? <T>Unpin group</T> : <T>Pin group</T>}
            </MenuItem>
          ) : null}
          <MenuItem disabled={!props.canSettle} onClick={props.onSettle}>
            {settled ? <Undo2Icon /> : <CircleCheckIcon />}
            {settled ? <T>Reopen group</T> : <T>Settle group</T>}
          </MenuItem>
          {snoozed ? (
            <MenuItem disabled={!props.canSettle} onClick={props.onWake}>
              <AlarmClockOffIcon />
              <T>Wake group</T>
            </MenuItem>
          ) : (
            <MenuSub>
              <MenuSubTrigger
                disabled={
                  !props.canSettle || !members.every((t) => canSnooze(t, { now: snoozeGateNow }))
                }
              >
                <ClockIcon />
                <T>Snooze group</T>
              </MenuSubTrigger>
              <MenuSubPopup>
                {presets.map((preset) => (
                  <MenuItem
                    key={preset.id}
                    onClick={() => {
                      const choice = pickSnoozePreset(
                        presets,
                        preset.id,
                        props.timestampFormat,
                        environmentId,
                        m,
                      );
                      if (choice) props.onSnooze(choice);
                    }}
                  >
                    {preset.label}
                    <MenuItemDetail>{preset.whenLabel}</MenuItemDetail>
                  </MenuItem>
                ))}
                {presets.length ? <MenuSeparator /> : null}
                <MenuItem
                  onClick={async () => {
                    const choice = await requestCustomSnooze();
                    if (choice) props.onSnooze(choice);
                  }}
                >
                  <T>Custom…</T>
                </MenuItem>
              </MenuSubPopup>
            </MenuSub>
          )}
          <MenuSeparator />
          <MenuItem disabled={!props.canEdit} onClick={() => props.onEdit("rename")}>
            <PencilIcon />
            <T>Edit group</T>
          </MenuItem>
          <MenuItem disabled={!props.canEdit} onClick={() => props.onEdit("dissolve")}>
            <UngroupIcon />
            <T>Ungroup threads</T>
          </MenuItem>
        </MenuPopup>
      </Menu>
    </li>
  );
}
