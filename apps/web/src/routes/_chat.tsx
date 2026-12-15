import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useAtomValue } from "@effect/atom-react";
import { Navigate, Outlet, createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";

import { useComposerDraftStore } from "../composerDraftStore";
import { selectSplitPaneRefs, useSplitViewStore } from "../splitViewStore";
import { resolveVisibleSplitPanes, SplitThreadWorkspace } from "../components/SplitThreadWorkspace";
import { ThreadRouteView } from "../components/ThreadRouteView";
import { GlobalVoiceInputIndicator } from "../components/chat/GlobalVoiceInputIndicator";
import { isAppModalPage } from "../components/sidebar/mainAppLocation";
import { SidebarInset } from "../components/ui/sidebar";
import { buildThreadRouteParams, resolveThreadRouteTarget } from "../threadRoutes";
import { retainThreadFindForRoute } from "../components/chat/threadFindStore";
import { ThreadLinkPrompt } from "../components/promptLinks/ThreadLinkPrompt";
import { useShownThreadRouteTarget } from "../hooks/useShownThreadRouteTarget";
import { useHiddenThreadKeys } from "../state/entities";
import { readThreadShells } from "../state/entities";
import { primaryServerKeybindingsAtom } from "../state/server";
import { resolveShortcutCommand } from "../keybindings";
import { threadShortcutContext } from "../components/Sidebar.logic";
import { isCommandPaletteOpen } from "../commandPaletteBus";
import { isModelPickerOpen } from "../modelPickerVisibility";
import { eventDocument } from "../lib/ownerWindow";
import { isEditableFocused } from "../lib/editableFocus";
import { isTerminalFocused } from "../lib/terminalFocus";
import { isPreviewFocused } from "../lib/previewFocus";
import { blockConfirmationShortcut, isInsideKeybindingCapture } from "../shortcuts/dispatcher";
import { prepareSplitViewThreadNavigation } from "../splitViewNavigation";
import {
  commitRecentViewCycle,
  recordActiveThreadView,
  stepRecentThreadView,
} from "../recentThreadViewsStore";

function ChatRouteLayout() {
  const router = useRouter();
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  // Render both routes here so draft promotion keeps the same ChatView mounted.
  const { shownTarget, modalOpen } = useShownThreadRouteTarget();
  const splitPaneRefs = useSplitViewStore(selectSplitPaneRefs);
  const splitViewActive = splitPaneRefs.length > 0;
  const hiddenKeys = useHiddenThreadKeys();
  const draftSession = useComposerDraftStore((store) =>
    shownTarget?.kind === "draft" ? store.getDraftSession(shownTarget.draftId) : null,
  );
  const promotedDraftRef = useComposerDraftStore((store) =>
    shownTarget?.kind === "draft" ? store.getPromotedDraftRedirect(shownTarget.draftId) : null,
  );
  const currentRouteRef =
    shownTarget?.kind === "server"
      ? shownTarget.threadRef
      : draftSession
        ? scopeThreadRef(draftSession.environmentId, draftSession.threadId)
        : promotedDraftRef;
  const serverThreadRef = shownTarget?.kind === "server" ? shownTarget.threadRef : null;
  const groups = useSplitViewStore((state) => state.groups);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- record route and layout changes in the navigation history
  useEffect(() => {
    if (serverThreadRef) {
      recordActiveThreadView(serverThreadRef, { ...useSplitViewStore.getState(), groups });
    }
  }, [serverThreadRef, groups]);

  const onRecentKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.repeat ||
      isCommandPaletteOpen() ||
      isModelPickerOpen() ||
      isInsideKeybindingCapture(event.target)
    )
      return;
    const command = resolveShortcutCommand(event, keybindings, {
      matchCommand: (candidate) =>
        candidate === "thread.recentNext" || candidate === "thread.recentPrevious",
      readContext: () => ({
        ...threadShortcutContext(serverThreadRef),
        terminalFocus: isTerminalFocused(eventDocument(event)),
        previewFocus: isPreviewFocused(eventDocument(event)),
        editableFocus: isEditableFocused(event.target),
        composerFocus:
          eventDocument(event).activeElement?.getAttribute("data-testid") === "composer-editor",
        modelPickerOpen: isModelPickerOpen(eventDocument(event)),
      }),
    });
    if (!command || blockConfirmationShortcut(event)) return;
    event.preventDefault();
    event.stopPropagation();
    const validKeys = new Set(
      readThreadShells().map((thread) =>
        scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)),
      ),
    );
    const target = stepRecentThreadView(
      command === "thread.recentNext" ? "next" : "previous",
      useSplitViewStore.getState(),
      (key) => validKeys.has(key),
    );
    if (!target) return;
    const replace = prepareSplitViewThreadNavigation(target);
    void router.navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(target),
      replace,
    });
    if (!event.ctrlKey) commitRecentViewCycle(useSplitViewStore.getState());
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribe to window keyboard and focus events
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => onRecentKeyDown(event);
    const keyup = (event: KeyboardEvent) => {
      if (event.key === "Control") commitRecentViewCycle(useSplitViewStore.getState());
    };
    const blur = () => commitRecentViewCycle(useSplitViewStore.getState());
    window.addEventListener("keydown", keydown, true);
    window.addEventListener("keyup", keyup, true);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", keydown, true);
      window.removeEventListener("keyup", keyup, true);
      window.removeEventListener("blur", blur);
    };
  }, []);
  const visibleSplitPaneRefs =
    splitViewActive && currentRouteRef
      ? resolveVisibleSplitPanes({ paneRefs: splitPaneRefs, hiddenKeys, routeRef: currentRouteRef })
      : null;
  return (
    <>
      {shownTarget?.kind === "server" && !modalOpen ? (
        <ThreadLinkPrompt threadRef={shownTarget.threadRef} />
      ) : null}
      {visibleSplitPaneRefs && currentRouteRef ? (
        <SplitThreadWorkspace
          currentRouteRef={currentRouteRef}
          paneRefs={visibleSplitPaneRefs}
          background={modalOpen}
        />
      ) : shownTarget ? (
        <ThreadRouteView target={shownTarget} background={modalOpen} />
      ) : modalOpen ? (
        <SidebarInset className="h-dvh" />
      ) : (
        <Outlet />
      )}
      {splitViewActive && promotedDraftRef && !modalOpen ? (
        <Navigate
          to="/$environmentId/$threadId"
          params={buildThreadRouteParams(promotedDraftRef)}
          replace
        />
      ) : null}
      {modalOpen ? <Outlet /> : null}
      <GlobalVoiceInputIndicator hidden={modalOpen} />
    </>
  );
}

export const Route = createFileRoute("/_chat")({
  beforeLoad: async ({ context, location }) => {
    if (
      context.authGateState.status !== "authenticated" &&
      context.authGateState.status !== "hosted-static"
    ) {
      throw redirect({ to: "/pair", replace: true });
    }
    return { appModalPage: isAppModalPage(location.pathname) };
  },
  component: ChatRouteLayout,
  // Every match carries the whole location's params, so this layout sees the thread route's too.
  onEnter: ({ context, params }) => retainThreadFindForRouteMatch(context.appModalPage, params),
  onStay: ({ context, params }) => retainThreadFindForRouteMatch(context.appModalPage, params),
  onLeave: () => retainThreadFindForRoute({ modalPage: false, threadRef: null }),
});

function retainThreadFindForRouteMatch(
  modalPage: boolean,
  params: Partial<Record<"environmentId" | "threadId", string>>,
) {
  const target = resolveThreadRouteTarget(params);
  retainThreadFindForRoute({
    modalPage,
    threadRef: target?.kind === "server" ? target.threadRef : null,
  });
}
