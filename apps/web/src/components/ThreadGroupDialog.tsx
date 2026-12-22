import type { EnvironmentId } from "@t3tools/contracts";
import {
  catalogGroupsAtom,
  hasGroupCatalog,
  subgroupMachinesAtom,
  useCatalogGroups,
} from "../state/threadGroups";
import { useAtomCommand } from "../state/use-atom-command";
import { serverEnvironment } from "../state/server";
import { pinOrderKeyBetween } from "@t3tools/shared/pinOrderKey";
import { useAtomValue } from "@effect/atom-react";
import { randomUUID } from "../lib/utils";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { threadGroupName } from "@t3tools/client-runtime/state/thread-groups";
import { filterVisibleThreadListThreads } from "@t3tools/client-runtime/state/thread-list";
import type { ThreadGroup } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";
import { T, useGT, useMessages } from "gt-react";
import { ListTreeIcon } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { create } from "zustand";

import { appAtomRegistry } from "../rpc/atomRegistry";
import { readEnvironmentThreadGroupsEnabled, readThreadShells } from "../state/entities";
import { environmentThreadShells, threadEnvironment } from "../state/threads";
import { useOrchestrationCommand } from "../state/use-orchestration-command";
import { textDirection } from "../textDirection";
import { Button } from "./ui/button";
import { DialogWindow } from "./DialogWindow";
import {
  Dialog,
  DialogPopup,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogPanel,
  DialogFooter,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Select, SelectTrigger, SelectValue, SelectPopup, SelectItem } from "./ui/select";
import {
  groupTree,
  threadGroupValue,
  type GroupNode,
  type GroupChoice,
} from "./sidebar/threadGroupTree";
import { toastManager } from "./ui/toast";
import { ThreadGroupIcon } from "./ProjectFavicon";

// The full Lucide set loads only when a group is edited.
const GroupIconEditor = lazy(() => import("./ThreadGroupIconEditor"));

type Thread = EnvironmentThreadShell;
type Request = { environmentId?: EnvironmentId | undefined } & (
  | {
      kind: "add";
      threads: readonly Thread[];
      parentId?: string;
      onCreated?: (() => void) | undefined;
    }
  | { kind: "rename" | "dissolve"; threads: readonly Thread[]; group: ThreadGroup }
);

const useRequest = create<{ request: (Request & { key: string }) | null }>(() => ({
  request: null,
}));
export function openThreadGroupDialog(request: Request) {
  useRequest.setState({ request: { ...request, key: randomUUID() } });
}

export function ThreadGroupDialogHost() {
  const request = useRequest((s) => s.request);
  if (!request) return null;
  const close = () => {
    if (useRequest.getState().request === request) useRequest.setState({ request: null });
  };
  return (
    <DialogWindow key={request.key} onWindowClosed={close}>
      <ThreadGroupDialog request={request} close={close} />
    </DialogWindow>
  );
}

type GroupChange = { readonly thread: Thread; readonly group: ThreadGroup | null };

/** The changes that take each grouped thread out of its group. */
export function ungrouped(threads: readonly Thread[]): GroupChange[] {
  return threads.flatMap((thread) => (thread.group ? [{ thread, group: null }] : []));
}

/**
 * The groups a menu offers for `threads`, by name: each unsettled group that does not hold all
 * of them.
 * Null when a thread's machine has Thread groups off, so the menu has no group items.
 */
function mergeCatalogGroups(groups: readonly ThreadGroup[], saved: readonly GroupNode[]) {
  const native = new Map(groups.map((g) => [g.id, g]));
  const known = new Set(saved.map((g) => g.id));
  return groupTree([
    ...saved.map((g) => ({ ...g, ...native.get(g.id) })),
    ...groups.filter((g) => !known.has(g.id)),
  ]).map(({ group, path, ancestors }) => ({
    ...group,
    groupPath: path,
    ancestors,
    parentId: ancestors.at(-1),
  }));
}

export function joinableGroups(threads: readonly Thread[]): GroupChoice[] | null {
  if (!threads.every((thread) => readEnvironmentThreadGroupsEnabled(thread.environmentId)))
    return null;
  const environmentId = threads[0]?.environmentId;
  const saved = appAtomRegistry
    .get(catalogGroupsAtom)
    .filter(
      (group) =>
        group.environmentId === environmentId &&
        threads.every((t) => t.environmentId === environmentId),
    );
  const visible = new Set(
    readThreadShells()
      .filter((t) => t.environmentId === environmentId)
      .map((t) => t.group?.id),
  );
  return mergeCatalogGroups(
    appAtomRegistry
      .get(environmentThreadShells.listedThreadGroupsAtom)
      .filter((g) => visible.has(g.id)),
    saved,
  ).filter((group) => threads.some((thread) => thread.group?.id !== group.id));
}

/**
 * Moves threads into or out of groups, each on its own environment. A thread that changed group
 * since the caller read it keeps its newer group. Returns the changes that failed.
 */
export function useSetThreadGroups() {
  const gt = useGT();
  const m = useMessages();
  const setGroup = useOrchestrationCommand(threadEnvironment.setGroup, { reportFailure: false });
  return async (changes: readonly GroupChange[]): Promise<readonly GroupChange[]> => {
    const results = await Promise.all(
      changes.map(({ thread, group }) =>
        setGroup({
          environmentId: thread.environmentId,
          input: {
            threadId: thread.id,
            group: group && threadGroupValue(group),
            expectedGroup: thread.group ?? null,
          },
        }),
      ),
    );
    const failed = results.find((result) => result._tag === "Failure");
    if (failed) {
      toastManager.add({
        type: "error",
        title: gt`Some threads could not be updated`,
        description:
          thrownErrorMessage(squashAtomCommandFailure(failed), m) ??
          gt`Check the connection and try again.`,
      });
    }
    return changes.filter((_, index) => results[index]?._tag === "Failure");
  };
}

const EMPTY_THREAD_GROUPS_ATOM = Atom.make<ReadonlyArray<ThreadGroup>>(Object.freeze([]));
const ZERO_MEMBER_COUNT_ATOM = Atom.make(0);

const visibleThreadsAtom = Atom.make((get) =>
  filterVisibleThreadListThreads(get(environmentThreadShells.threadShellsAtom), {
    delegatedUnderParent: get(environmentThreadShells.delegatedUnderParentAtom),
  }),
);

const visibleGroupMemberCountAtom = Atom.family((groupId: string) =>
  Atom.make(
    (get) => get(visibleThreadsAtom).filter((thread) => thread.group?.id === groupId).length,
  ),
);

function ThreadGroupDialog({ request, close }: { request: Request; close: () => void }) {
  const gt = useGT();
  const environmentId = request.environmentId ?? request.threads[0]?.environmentId;
  const saved = useCatalogGroups().filter((g) => g.environmentId === environmentId);
  const canNest =
    useAtomValue(subgroupMachinesAtom).some((id) => id === environmentId) &&
    request.threads.every((t) => t.environmentId === environmentId);
  const editingId = request.kind === "add" ? undefined : request.group.id;
  const [parentChange, setParentChange] = useState<string | undefined>(
    request.kind === "add" ? request.parentId : undefined,
  );
  const parent = parentChange ?? saved.find((g) => g.id === editingId)?.parentId ?? "";
  const nativeGroups = useAtomValue(
    request.kind !== "dissolve"
      ? environmentThreadShells.listedThreadGroupsAtom
      : EMPTY_THREAD_GROUPS_ATOM,
  );
  const visible = new Set(
    readThreadShells()
      .filter((t) => t.environmentId === environmentId)
      .map((t) => t.group?.id),
  );
  const groups = mergeCatalogGroups(
    nativeGroups.filter((g) => visible.has(g.id)),
    saved,
  );
  const parents = groups.filter(
    (group) => !editingId || (group.id !== editingId && !group.ancestors.includes(editingId)),
  );
  const parentMissing =
    parent !== "" && (!canNest || !parents.some((group) => group.id === parent));
  const upsert = useAtomCommand(serverEnvironment.upsertThreadGroup);
  const remove = useAtomCommand(serverEnvironment.deleteThreadGroup);
  const memberCount = useAtomValue(
    request.kind === "rename"
      ? visibleGroupMemberCountAtom(request.group.id)
      : ZERO_MEMBER_COUNT_ATOM,
  );
  const [name, setName] = useState(request.kind === "rename" ? request.group.name : "");
  // The heading may miss the icon when a filter hides the member that holds it.
  const [icon, setIcon] = useState<ThreadGroup["icon"] | null>(() =>
    request.kind === "rename"
      ? (request.group.icon ??
        readThreadShells().find(
          (thread) => thread.group?.id === request.group.id && thread.group.icon,
        )?.group?.icon)
      : undefined,
  );
  const [busy, setBusy] = useState(false);
  // After a partial failure, retry only the threads that did not move: the moved ones no longer
  // match their snapshot group, so resending them would fail the server's membership check.
  const [pendingThreads, setPendingThreads] = useState(
    request.kind === "add" ? request.threads : [],
  );
  const setGroups = useSetThreadGroups();
  const removing = request.kind === "dissolve";
  const groupName = threadGroupName(name);
  // Match only offered groups so typing a name cannot silently reopen a settled group.
  const namedGroup =
    request.kind === "add" && request.threads.length > 0
      ? groups.find(
          (g) => (g.parentId ?? "") === parent && g.name.toLowerCase() === groupName?.toLowerCase(),
        )
      : undefined;

  const apply = async (target: ThreadGroup | null) => {
    setBusy(true);
    if (
      environmentId &&
      hasGroupCatalog(environmentId) &&
      request.threads.every((t) => t.environmentId === environmentId)
    ) {
      if (request.kind === "dissolve") {
        const result = await remove({ environmentId, input: { id: request.group.id } });
        if (result._tag === "Success") close();
        else setBusy(false);
        return;
      }
      if (target && (request.kind === "rename" || !saved.some((g) => g.id === target?.id))) {
        const result = await upsert({
          environmentId,
          input: {
            id: target.id,
            ...(parentChange !== undefined ? { parentId: parentChange || null } : {}),
            name: target.name,
            ...(target.color ? { color: target.color } : {}),
            ...(target.icon ? { icon: target.icon } : {}),
            orderKey:
              target.orderKey ?? pinOrderKeyBetween(saved.at(-1)?.orderKey ?? null, null) ?? "m",
          },
        });
        if (result._tag === "Failure") {
          setBusy(false);
          return;
        }
        if (request.kind === "rename" || request.threads.length === 0) {
          if (request.kind === "add") request.onCreated?.();
          close();
          return;
        }
        target = result.value;
      }
    }
    // A rename or ungroup covers every member, including threads a filter or the archive hides.
    const targets =
      request.kind === "add"
        ? pendingThreads
        : readThreadShells().filter(
            (thread) =>
              thread.environmentId === environmentId && thread.group?.id === request.group.id,
          );
    const failed = await setGroups(targets.map((thread) => ({ thread, group: target })));
    if (failed.length === 0) {
      close();
      return;
    }
    setPendingThreads(failed.map((change) => change.thread));
    setBusy(false);
  };

  const title =
    request.kind === "rename"
      ? gt`Edit group`
      : removing
        ? gt`Ungroup threads`
        : request.threads.length === 0
          ? parent
            ? gt`Create subgroup`
            : gt`Create group`
          : gt`Add to group`;
  const submit = () => {
    if (busy || (!removing && parentMissing)) return;
    if (removing) return void apply(null);
    if (groupName === null || icon === null) return;
    void apply(
      request.kind === "rename"
        ? {
            id: request.group.id,
            name: groupName,
            ...(request.group.orderKey ? { orderKey: request.group.orderKey } : {}),
            ...(request.group.color ? { color: request.group.color } : {}),
            ...(icon ? { icon } : {}),
          }
        : (namedGroup ?? { id: randomUUID(), name: groupName }),
    );
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogPopup className={request.kind === "rename" ? "sm:w-[34rem]" : "sm:max-w-md"}>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              <span className="flex items-center gap-2">
                <ListTreeIcon className="size-4" />
                {title}
              </span>
            </DialogTitle>
            {removing ? (
              <DialogDescription>
                <T>Threads stay in their current lists.</T>
                {saved.some((g) => g.parentId === editingId) ? (
                  <T>Subgroups move to the top level with their threads.</T>
                ) : null}
              </DialogDescription>
            ) : request.kind === "rename" ? (
              <DialogDescription>
                <T>Change the group's name, icon, and color.</T>
              </DialogDescription>
            ) : null}
          </DialogHeader>
          <DialogPanel>
            {request.kind === "rename" ? (
              <Suspense fallback={<div className="h-[34rem]" />}>
                <GroupIconEditor
                  name={name}
                  onNameChange={setName}
                  fallbackName={request.group.name}
                  icon={icon}
                  onIconChange={setIcon}
                  count={memberCount}
                />
              </Suspense>
            ) : removing ? null : (
              <Input
                aria-label={gt`Group name`}
                dir="auto"
                autoFocus
                placeholder={gt`Group name`}
                value={name}
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
              />
            )}
            {!removing && canNest && (parents.length > 0 || parentMissing) ? (
              <div className="mt-3 flex min-w-0 flex-col gap-1.5">
                <span className="text-sm text-muted-foreground">{gt`Parent group`}</span>
                <Select
                  value={parent}
                  onValueChange={(value) => {
                    if (value !== null) setParentChange(value);
                  }}
                  disabled={busy}
                >
                  <SelectTrigger aria-label={gt`Parent group`}>
                    <SelectValue>
                      {parent
                        ? (parents.find((group) => group.id === parent)?.groupPath ??
                          gt`Group unavailable`)
                        : gt`Top level`}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectPopup>
                    <SelectItem value="">{gt`Top level`}</SelectItem>
                    {parents.map((group) => (
                      <SelectItem key={group.id} value={group.id}>
                        {group.groupPath}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </div>
            ) : null}
            {!removing && parentMissing ? (
              <p
                role="alert"
                className="mt-2 text-sm text-destructive"
              >{gt`Parent group unavailable. Choose another group or reopen this dialog.`}</p>
            ) : null}
            {request.kind === "add" && request.threads.length > 0 && groups.length > 0 ? (
              <div className="mt-3 flex flex-col">
                {groups
                  .filter(
                    (g) =>
                      request.threads.some((t) => t.group?.id !== g.id) &&
                      g.groupPath.toLowerCase().includes((groupName ?? "").toLowerCase()),
                  )
                  .map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void apply(g)}
                      className="flex h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-accent"
                    >
                      <ThreadGroupIcon
                        icon={g.icon}
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                      <span className="truncate" dir={textDirection(g.name)}>
                        {g.groupPath}
                      </span>
                    </button>
                  ))}
              </div>
            ) : null}
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              <T>Cancel</T>
            </Button>
            <Button
              type="submit"
              disabled={
                busy || (!removing && (parentMissing || groupName === null || icon === null))
              }
            >
              {removing
                ? title
                : request.kind === "rename"
                  ? gt`Save`
                  : namedGroup
                    ? gt`Add to group`
                    : parent
                      ? gt`Create subgroup`
                      : gt`Create group`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
