import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type DragEvent } from "react";

import ChatView from "./ChatView";
import { resolveDraftPromotionNavigationTarget, threadHasStarted } from "./ChatView.logic";
import { waitForDraftHeroTransition } from "./chat/draftHeroTransition";
import { SplitPaneDropHint, type SplitPaneDropSide } from "./SplitPaneDropHint";
import { SplitThreadWorkspace } from "./SplitThreadWorkspace";
import { SidebarInset } from "./ui/sidebar";
import {
  endSplitThreadDrag,
  hasSplitThreadDrag,
  resolveNativeSingleSplitDrop,
  subscribePointerSplitDropTarget,
  type PointerSplitDropTarget,
} from "../splitViewDrag";
import { useSplitViewStore } from "../splitViewStore";
import { useComposerDraftStore } from "../composerDraftStore";
import { useSidebarPendingFileDropStore } from "../sidebarPendingFileDropStore";
import { endSplitThreadDrag, hasSplitThreadDrag, readSplitThreadDrag } from "../splitViewDrag";
import { selectIsSplitViewActive, useSplitViewStore } from "../splitViewStore";
import {
  useEnvironmentThreadRefs,
  useThread,
  useThreadDetail,
  useThreadRefs,
  useThreadShell,
  useThreadStatus,
} from "../state/entities";
import { useEnvironmentQuery } from "../state/query";
import { environmentShell } from "../state/shell";
import {
  buildThreadRouteParams,
  isThreadRouteSnapshotAuthoritative,
  resolveThreadRouteRenderState,
  type ThreadRouteRenderState,
  type ThreadRouteTarget,
} from "../threadRoutes";

/** Wraps a standalone server thread so dragging a sidebar thread onto it opens a split. */
function StandaloneThreadDropWorkspace({
  threadRef,
  children,
}: {
  threadRef: ScopedThreadRef;
  children: React.ReactNode;
}) {
  const [dropHint, setDropHint] = useState<{
    position: SplitPaneDropSide;
    bounds: { left: number; top: number; width: number; height: number };
  } | null>(null);
  const resolveDropHint = useCallback((event: DragEvent<HTMLDivElement>) => {
    const threadArea = event.currentTarget.querySelector<HTMLElement>(
      "[data-chat-column-maximized-away]",
    );
    if (!threadArea) return null;
    const bounds = threadArea.getBoundingClientRect();
    const pointerInsideThreadArea =
      event.clientX >= bounds.left &&
      event.clientX <= bounds.right &&
      event.clientY >= bounds.top &&
      event.clientY <= bounds.bottom;
    if (!pointerInsideThreadArea || bounds.width <= 0 || bounds.height <= 0) return null;

    const workspaceBounds = event.currentTarget.getBoundingClientRect();
    return {
      position: event.clientX < bounds.left + bounds.width / 2 ? "before" : "after",
      bounds: {
        left: bounds.left - workspaceBounds.left,
        top: bounds.top - workspaceBounds.top,
        width: bounds.width,
        height: bounds.height,
      },
    } satisfies NonNullable<typeof dropHint>;
  }, []);
  const handleDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (!hasSplitThreadDrag(event.dataTransfer)) return;
      const draggedRef = readSplitThreadDrag(event.dataTransfer);
      if (!draggedRef || scopedThreadKey(draggedRef) === scopedThreadKey(threadRef)) {
        setDropHint(null);
        return;
      }
      const nextDropHint = resolveDropHint(event);
      if (!nextDropHint) {
        setDropHint(null);
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      setDropHint(nextDropHint);
    },
    [resolveDropHint, threadRef],
  );
  const handleDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return;
    setDropHint(null);
  }, []);
  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (!hasSplitThreadDrag(event.dataTransfer)) return;
      const draggedRef = readSplitThreadDrag(event.dataTransfer);
      const nextDropHint = resolveDropHint(event);
      setDropHint(null);
      if (!nextDropHint) return;
      event.preventDefault();
      if (!draggedRef || scopedThreadKey(draggedRef) === scopedThreadKey(threadRef)) return;
      const insertionIndex = nextDropHint.position === "before" ? 0 : 1;
      useSplitViewStore.getState().placePane(threadRef, draggedRef, insertionIndex);
    },
    [resolveDropHint, threadRef],
  );

  return (
    <div
      className="relative flex min-h-0 min-w-0 flex-1"
      onDragEnd={() => {
        endSplitThreadDrag();
        setDropHint(null);
      }}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {children}
      {dropHint ? (
        <SplitPaneDropHint
          position={dropHint.position}
          style={{
            left: dropHint.bounds.left,
            top: dropHint.bounds.top,
            width: dropHint.bounds.width,
            height: dropHint.bounds.height,
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Keeps the family of an open thread the shell leaves out (an older settled thread) in the shell
 * rows until the route leaves it, so every reader of its shell row finds it.
 */
export function useOpenThreadFamily(threadRef: ScopedThreadRef | null, missing: boolean) {
  const key = threadRef === null ? null : scopedThreadKey(threadRef);
  // Sticks to the route thread, so the row the family brings in does not release it.
  const [mountedKey, setMountedKey] = useState<string | null>(null);
  const nextKey = missing || mountedKey === key ? key : null;
  if (nextKey !== mountedKey) setMountedKey(nextKey);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- holds the open thread's family in the thread family registry until the route leaves it
  useEffect(() => {
    const ref = mountedKey === null ? null : parseScopedThreadKey(mountedKey);
    if (ref === null) return;
    return threadFamilies.mount(appAtomRegistry, ref.environmentId, ref.threadId);
  }, [mountedKey]);
}

/**
 * The load error of an unloaded thread, or null. Each retry clears the error while it runs, so
 * the failure stays until a retry succeeds or the thread changes.
 */
export function useThreadLoadFailure(
  threadRef: ScopedThreadRef | null,
  renderState: ThreadRouteRenderState,
  error: Option.Option<ThreadSyncError>,
): ThreadSyncError | null {
  const key = threadRef === null ? null : scopedThreadKey(threadRef);
  const [last, setLast] = useState<{ key: string; error: ThreadSyncError } | null>(null);
  const next =
    renderState === "failed" && key !== null && Option.isSome(error)
      ? last?.key === key && last.error.message === error.value.message
        ? last
        : { key, error: error.value }
      : renderState === "loading" && last?.key === key
        ? last
        : null;
  if (next !== last) setLast(next);
  return next?.error ?? null;
}

/**
 * Unkeyed so navigating between server threads reuses one ChatView. Rendered by the `_chat`
 * layout, since an element only survives a route swap when the same parent renders it. Draft
 * promotion runs in the draft store; this only follows the redirect it leaves behind.
 * `background` keeps the thread mounted, inert and in place under Settings or Usage.
 */
export function ThreadRouteView({
  target,
  background = false,
}: {
  target: ThreadRouteTarget;
  background?: boolean;
}) {
  const [splitDropPosition, setSplitDropPosition] = useState<
    Extract<PointerSplitDropTarget, { kind: "single" }>["position"] | null
  >(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Track external drag targets and clear them on native drag end.
  useEffect(() => {
    const unsubscribe = subscribePointerSplitDropTarget((dropTarget) =>
      setSplitDropPosition(dropTarget?.kind === "single" ? dropTarget.position : null),
    );
    const clearNativeDrop = () => setSplitDropPosition(null);
    document.addEventListener("dragend", clearNativeDrop);
    return () => {
      unsubscribe();
      document.removeEventListener("dragend", clearNativeDrop);
    };
  }, []);
  const navigate = useNavigate();
  const splitViewActive = useSplitViewStore(selectIsSplitViewActive);
  const draftId = target.kind === "draft" ? target.draftId : null;
  const draftSession = useComposerDraftStore((store) =>
    draftId === null ? null : store.getDraftSession(draftId),
  );
  const draftRedirect = useComposerDraftStore((store) =>
    draftId === null ? null : store.getPromotedDraftRedirect(draftId),
  );
  const currentSplitRef =
    target.kind === "server"
      ? target.threadRef
      : draftSession
        ? scopeThreadRef(draftSession.environmentId, draftSession.threadId)
        : null;
  const serverThreadRef = target.kind === "server" ? target.threadRef : null;
  const serverThreadShell = useQuietThreadShell(serverThreadRef);
  // One view per thread: its own window has the chat, so this one offers the way back.
  const poppedOut = useThreadPopout(serverThreadRef) !== undefined;
  const shellStatus = useEnvironmentShellStatus(serverThreadRef?.environmentId ?? null);
  const environmentUnreachable = useAtomValue(
    environmentUnreachableAtom(serverThreadRef?.environmentId ?? null),
  );
  const bootstrapComplete = isThreadRouteSnapshotAuthoritative(shellStatus);
  const draftThread = useComposerDraftStore((store) =>
    serverThreadRef ? store.getDraftThreadByRef(serverThreadRef) : null,
  );
  // Reached from the sidebar before finalize, the thread still has its draft.
  const serverThreadDraftId = useComposerDraftStore((store) =>
    serverThreadRef ? store.getDraftIdByRef(serverThreadRef) : null,
  );
  // The ChatView that carried a draft keeps its key through the redirect to its thread, and only
  // until the route leaves that thread, so later visits reuse the shared unkeyed ChatView.
  const [handoffKey, setHandoffKey] = useState<{ threadKey: string; key: string } | null>(null);
  const nextHandoffKey =
    draftId !== null && draftSession === null && draftRedirect
      ? handoffKey?.key === draftId
        ? handoffKey
        : { threadKey: scopedThreadKey(draftRedirect), key: draftId }
      : serverThreadRef && handoffKey?.threadKey === scopedThreadKey(serverThreadRef)
        ? handoffKey
        : serverThreadRef && serverThreadDraftId
          ? { threadKey: scopedThreadKey(serverThreadRef), key: serverThreadDraftId }
          : null;
  if (nextHandoffKey !== handoffKey) {
    setHandoffKey(nextHandoffKey);
  }
  // Until the shell lists the thread, its own load (HTTP, then the socket)
  // decides whether it exists. Read only then: once listed, ChatView keeps
  // this stream open and its updates need not re-render the route.
  const unlistedThreadRef =
    target.kind === "server" && serverThreadShell === null && draftThread === null
      ? target.threadRef
      : null;
  const unlistedThreadDetail = useEnvironmentThread(
    unlistedThreadRef?.environmentId ?? null,
    unlistedThreadRef?.threadId ?? null,
  );
  useOpenThreadFamily(serverThreadRef, bootstrapComplete && unlistedThreadRef !== null);
  const hiddenKeys = useAtomValue(environmentThreadShells.hiddenThreadKeysAtom);
  const unlistedThread = Option.getOrNull(Option.map(unlistedThreadDetail.data, (p) => p.thread));
  const unlistedParentKey =
    unlistedThreadRef === null || unlistedThread === null
      ? null
      : visibilityParentKey(unlistedThreadRef.environmentId, unlistedThread);
  const unlistedParentShell = useQuietThreadShell(
    unlistedParentKey === null ? null : parseThreadKey(unlistedParentKey),
  );
  const hidingAnywhere = useAnyEnvironmentHiding();
  const draftRedirectShell = useQuietThreadShell(draftRedirect ?? null);
  const hiddenByTagFilter = serverThreadRef !== null && hiddenKeys.has(threadKey(serverThreadRef));
  // Cached detail can predate a tag or an archive, so while hiding an off-shell thread opens only
  // as the child of a loaded, visible parent (lineage never changes); anything else stays closed.
  const offShellBlocked =
    hidingAnywhere &&
    unlistedThreadRef !== null &&
    !(
      unlistedParentKey !== null &&
      unlistedParentShell !== null &&
      !hiddenKeys.has(unlistedParentKey)
    );
  const renderState = resolveThreadRouteRenderState({
    bootstrapComplete,
    serverThreadExists: serverThreadShell !== null,
    serverThreadDeleted: serverThreadShell?.deletedAt != null,
    unlistedThreadDetail,
    draftThreadExists: draftThread !== null,
    environmentUnreachable,
  });
  const loadFailure = useThreadLoadFailure(
    unlistedThreadRef,
    renderState,
    unlistedThreadDetail.error,
  );

  const handleNativeDragOver = (event: DragEvent<HTMLElement>) => {
    if (!hasSplitThreadDrag(event.dataTransfer)) return;
    const drop = resolveNativeSingleSplitDrop(event, currentSplitRef);
    if (!drop) {
      setSplitDropPosition(null);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setSplitDropPosition(drop.position);
  };
  const handleNativeDragLeave = (event: DragEvent<HTMLElement>) => {
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return;
    setSplitDropPosition(null);
  };
  const handleNativeDrop = (event: DragEvent<HTMLElement>) => {
    if (!hasSplitThreadDrag(event.dataTransfer)) return;
    const drop = resolveNativeSingleSplitDrop(event, currentSplitRef);
    event.preventDefault();
    setSplitDropPosition(null);
    endSplitThreadDrag();
    if (drop && currentSplitRef) {
      const bottomPaneKey =
        drop.position === "above"
          ? scopedThreadKey(currentSplitRef)
          : drop.position === "below"
            ? scopedThreadKey(drop.threadRef)
            : undefined;
      useSplitViewStore
        .getState()
        .placePane(currentSplitRef, drop.threadRef, drop.insertionIndex, bottomPaneKey);
    }
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears pending file drops and navigates the router home once a server thread is confirmed missing
  useEffect(() => {
    if (target.kind !== "server" || !bootstrapComplete) {
      return;
    }
    if (renderState === "missing") {
      const { clearPendingFileDropsForThread } = useSidebarPendingFileDropStore.getState();
      clearPendingFileDropsForThread(target.threadRef);
      // A navigation under way, such as archive opening the project's draft, is not replaced.
      if (!background && !navigating) {
        void navigate({ to: "/", replace: true });
      }
    }
  }, [background, bootstrapComplete, navigate, navigating, renderState, target]);

  if (splitViewActive && (target.kind === "server" || draftSession)) {
    const draftThreadRef = draftSession
      ? scopeThreadRef(draftSession.environmentId, draftSession.threadId)
      : null;
    return (
      <SplitThreadWorkspace
        currentRouteRef={
          target.kind === "server"
            ? target.threadRef
            : (canonicalThreadRef ?? serverThreadRef ?? draftThreadRef!)
        }
      />
    );
  }

  let view: React.ReactNode = null;
  let redirect: React.ReactNode = null;
  if (target.kind === "draft") {
    if (
      draftSession &&
      hiddenKeys.has(
        threadKey({ environmentId: draftSession.environmentId, threadId: draftSession.threadId }),
      )
    ) {
      // A draft whose thread is already live and hidden (mid-promotion): never mount it.
      redirect = <Navigate to="/" replace />;
    } else if (draftSession) {
      view = (
        <ChatView
          key={target.draftId}
          draftId={target.draftId}
          environmentId={draftSession.environmentId}
          threadId={draftSession.threadId}
          routeKind="draft"
          forceExpandedMobileComposer
        />
      );
    } else if (draftRedirect && hiddenKeys.has(threadKey(draftRedirect))) {
      // Back to a promoted draft whose thread is now hidden: never mount it.
      redirect = <Navigate to="/" replace />;
    } else if (draftRedirect && hidingAnywhere && draftRedirectShell === null) {
      // While hiding, a thread outside the live list is judged by the server route, unmounted here.
      redirect = (
        <Navigate
          to="/$environmentId/$threadId"
          params={buildThreadRouteParams(draftRedirect)}
          replace
        />
      );
    } else if (draftRedirect) {
      // Same slot and key as the server route renders, so the swap keeps this instance.
      view = (
        <ChatView
          key={target.draftId}
          environmentId={draftRedirect.environmentId}
          threadId={draftRedirect.threadId}
          routeKind="server"
        />
      );
      redirect = (
        <Navigate
          to="/$environmentId/$threadId"
          params={buildThreadRouteParams(draftRedirect)}
          replace
        />
      );
    } else {
      redirect = <Navigate to="/" replace />;
    }
  } else if (renderState === "unreachable") {
    view = <UnreachableEnvironmentState />;
  } else if (hiddenByTagFilter) {
    redirect = <Navigate to="/" replace />;
  } else if (loadFailure !== null) {
    view = <ThreadLoadFailedState error={loadFailure} />;
  } else if (offShellBlocked) {
    // Before the shell bootstraps, a listed visible thread can still look off-shell.
    if (bootstrapComplete && unlistedThread !== null) redirect = <Navigate to="/" replace />;
  } else if (poppedOut) {
    view = <PoppedOutThreadState threadRef={target.threadRef} />;
  } else if (renderState === "ready" || (renderState === "loading" && serverThreadShell !== null)) {
    view = (
      <StandaloneThreadDropWorkspace threadRef={target.threadRef}>
        <ChatView
          {...(nextChatViewKey ? { key: nextChatViewKey.key } : {})}
          environmentId={target.threadRef.environmentId}
          threadId={target.threadRef.threadId}
          routeKind="server"
          threadSyncPhase={threadSyncPhase}
        />
      </StandaloneThreadDropWorkspace>
    );
  }

  return (
    <SidebarInset
      data-thread-route-workspace
      className="relative h-svh min-h-0 overflow-hidden overscroll-y-none md:h-dvh"
      inert={background}
      onDragLeave={handleNativeDragLeave}
      onDragOver={handleNativeDragOver}
      onDrop={handleNativeDrop}
    >
      <BackgroundThreadContext value={background}>
        <HiddenThreadContext value={background}>{view}</HiddenThreadContext>
      </BackgroundThreadContext>
      {background ? null : redirect}
      {splitDropPosition ? (
        <SplitPaneDropHint className="inset-0" position={splitDropPosition} />
      ) : null}
    </SidebarInset>
  );
}

function ThreadLoadFailedState({ error }: { error: ThreadSyncError }) {
  const messages = useMessages();
  return (
    <Empty className="flex-1">
      <EmptyHeader>
        <EmptyTitle>
          <T>Could not load this thread</T>
        </EmptyTitle>
        <EmptyDescription>{threadErrorText(error, messages)}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function UnreachableEnvironmentState() {
  return (
    <Empty className="flex-1">
      <EmptyHeader>
        <EmptyTitle>
          <T>Thread unavailable</T>
        </EmptyTitle>
        <EmptyDescription>
          <T>This thread is on an environment this app is not connected to.</T>
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button render={<Link to="/settings/connections" />} size="sm">
          <T>Open Environments</T>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
