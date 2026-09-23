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
  finalizePromotedDraftThreadByRef,
  markPromotedDraftThreadByRef,
  useBackgroundDraftSubmissionPending,
  useComposerDraftStore,
} from "../composerDraftStore";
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
  resolveThreadRouteRenderState,
  type ThreadRouteTarget,
} from "../threadRoutes";
import { resolveThreadSyncPhase } from "../threadSync";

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
 * The single chat surface behind both `/draft/$draftId` and
 * `/$environmentId/$threadId`. Each draft gets its own ChatView instance (so
 * a background send's state stays with the draft it came from), and that
 * instance carries the draft through its promotion to a server thread: the
 * thread route keeps keying by the draft id while the draft record exists,
 * so the route swap only changes props and the timeline never paints an
 * empty frame. Plain server threads are unkeyed, so navigating between them
 * reuses one instance as ChatView expects.
 *
 * Rendered by the `_chat` layout rather than by the two leaf routes, since
 * an element only survives a route swap when the same parent renders it.
 */
export function ThreadRouteView({ target }: { target: ThreadRouteTarget }) {
  const navigate = useNavigate();
  const splitViewActive = useSplitViewStore(selectIsSplitViewActive);
  const draftId = target.kind === "draft" ? target.draftId : null;
  const draftSession = useComposerDraftStore((store) =>
    draftId === null ? null : store.getDraftSession(draftId),
  );
  const threadRefs = useThreadRefs();
  // The server thread this view is about: the route's own ref, or the draft's
  // reserved ref once the server knows it.
  const inferredThreadRef = draftSession
    ? (threadRefs.find(
        (ref) =>
          ref.environmentId === draftSession.environmentId &&
          ref.threadId === draftSession.threadId,
      ) ?? null)
    : null;
  const serverThreadRef: ScopedThreadRef | null =
    target.kind === "server" ? target.threadRef : (draftSession?.promotedTo ?? inferredThreadRef);
  const serverThread = useThread(serverThreadRef);
  const backgroundSubmissionPending = useBackgroundDraftSubmissionPending(
    target.kind === "draft" ? serverThreadRef : null,
  );
  const canonicalThreadRef =
    target.kind === "draft"
      ? resolveDraftPromotionNavigationTarget({
          serverThreadRef,
          serverThread,
          backgroundSubmissionPending,
        })
      : null;

  const shell = useEnvironmentQuery(
    serverThreadRef === null ? null : environmentShell.stateAtom(serverThreadRef.environmentId),
  );
  const serverThreadShell = useThreadShell(serverThreadRef);
  const serverThreadDetail = useThreadDetail(serverThreadRef);
  const serverThreadStatus = useThreadStatus(serverThreadRef);
  const environmentThreadRefs = useEnvironmentThreadRefs(serverThreadRef?.environmentId ?? null);
  const bootstrapComplete = shell.data?.snapshot._tag === "Some";
  const draftThread = useComposerDraftStore((store) =>
    serverThreadRef ? store.getDraftThreadByRef(serverThreadRef) : null,
  );
  const promotedDraftId = useComposerDraftStore((store) =>
    target.kind === "server" ? store.getDraftIdByRef(target.threadRef) : null,
  );
  // The draft record is removed once the promoted thread has started, which
  // is after the route swap. Latch the key so the element that carried the
  // draft keeps its identity for as long as this thread stays on screen.
  const [chatViewKey, setChatViewKey] = useState<{ threadKey: string; key: string } | null>(null);
  const serverThreadKey = target.kind === "server" ? scopedThreadKey(target.threadRef) : null;
  const nextChatViewKey =
    serverThreadKey === null
      ? null
      : chatViewKey?.threadKey === serverThreadKey
        ? chatViewKey
        : promotedDraftId
          ? { threadKey: serverThreadKey, key: promotedDraftId }
          : null;
  if (nextChatViewKey !== chatViewKey) {
    setChatViewKey(nextChatViewKey);
  }
  const environmentHasDraftThreads = useComposerDraftStore((store) =>
    serverThreadRef ? store.hasDraftThreadsInEnvironment(serverThreadRef.environmentId) : false,
  );
  const renderState = resolveThreadRouteRenderState({
    bootstrapComplete,
    serverThreadShellExists: serverThreadShell !== null,
    serverThreadDetailExists: serverThreadDetail !== null,
    serverThreadDetailDeleted: serverThreadStatus === "deleted",
    draftThreadExists: draftThread !== null,
  });
  const threadSyncPhase = resolveThreadSyncPhase({
    detailExists: serverThreadDetail !== null,
    shellExists: serverThreadShell !== null,
    status: serverThreadStatus,
  });
  const serverThreadStarted = threadHasStarted(serverThreadDetail);
  const environmentHasAnyThreads = environmentThreadRefs.length > 0 || environmentHasDraftThreads;

  useEffect(() => {
    if (!inferredThreadRef || draftSession?.promotedTo) {
      return;
    }
    markPromotedDraftThreadByRef(inferredThreadRef);
  }, [draftSession?.promotedTo, inferredThreadRef]);

  useEffect(() => {
    if (!canonicalThreadRef) {
      return;
    }
    let cancelled = false;
    void waitForDraftHeroTransition().then(() => {
      if (cancelled) {
        return;
      }
      void navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(canonicalThreadRef),
        replace: true,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [canonicalThreadRef, navigate]);

  useEffect(() => {
    if (target.kind !== "draft" || draftSession || canonicalThreadRef) {
      return;
    }
    void navigate({ to: "/", replace: true });
  }, [canonicalThreadRef, draftSession, navigate, target.kind]);

  useEffect(() => {
    if (target.kind !== "server" || !bootstrapComplete) {
      return;
    }
    // Navigation already resolved onto this path, so a drop aimed here
    // passed its landing check; once the thread reads as missing it can
    // never be attached, release it even when there is nowhere to redirect.
    if (renderState === "missing") {
      const { clearPendingFileDropsForThread } = useSidebarPendingFileDropStore.getState();
      clearPendingFileDropsForThread(target.threadRef);
      if (environmentHasAnyThreads) {
        void navigate({ to: "/", replace: true });
      }
    }
  }, [bootstrapComplete, environmentHasAnyThreads, navigate, renderState, target]);

  useEffect(() => {
    if (target.kind !== "server" || !serverThreadStarted || !draftThread) {
      return;
    }
    finalizePromotedDraftThreadByRef(target.threadRef);
  }, [draftThread, serverThreadStarted, target]);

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
  if (target.kind === "draft") {
    if (draftSession) {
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
    }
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
    <SidebarInset className="h-svh min-h-0 overflow-hidden overscroll-y-none bg-background text-foreground md:h-dvh">
      {view}
    </SidebarInset>
  );
}
