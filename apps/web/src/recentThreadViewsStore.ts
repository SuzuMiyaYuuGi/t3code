import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";

import { findSplitViewGroupForThread, type SplitViewState } from "./splitViewStore";

type RecentView = { id: string; ref: ScopedThreadRef };

function viewFor(ref: ScopedThreadRef, state: SplitViewState): RecentView {
  const group = findSplitViewGroupForThread(state, ref);
  return { id: group ? `group:${group.id}` : `thread:${scopedThreadKey(ref)}`, ref };
}

export function createRecentThreadViewsStore() {
  let views: RecentView[] = [];
  let cycle: { views: RecentView[]; index: number } | null = null;

  function recordActiveThreadView(ref: ScopedThreadRef, state: SplitViewState) {
    if (cycle) return;
    const view = viewFor(ref, state);
    views = [view, ...views.filter((item) => item.id !== view.id)].slice(0, 50);
  }

  function stepRecentThreadView(
    direction: "next" | "previous",
    state: SplitViewState,
    isValidThreadKey: (key: string) => boolean,
  ): ScopedThreadRef | null {
    const source = cycle?.views ?? views;
    const activeIndex = cycle?.index ?? 0;
    const normalized = source.map((item) => {
      const group = item.id.startsWith("group:")
        ? state.groups.find((candidate) => `group:${candidate.id}` === item.id)
        : undefined;
      const ref = group
        ? (group.paneRefs.find(
            (pane) =>
              scopedThreadKey(pane) === scopedThreadKey(item.ref) &&
              isValidThreadKey(scopedThreadKey(pane)),
          ) ?? group.paneRefs.find((pane) => isValidThreadKey(scopedThreadKey(pane))))
        : isValidThreadKey(scopedThreadKey(item.ref))
          ? item.ref
          : undefined;
      return ref ? viewFor(ref, state) : null;
    });
    const seen = new Set<string>();
    views = normalized.flatMap((view) => {
      if (!view || seen.has(view.id)) return [];
      seen.add(view.id);
      return [view];
    });
    if (views.length < 2) {
      cycle = null;
      return null;
    }
    const active = normalized[activeIndex];
    const offset = direction === "next" ? 1 : -1;
    let index = active ? views.findIndex((view) => view.id === active.id) : -1;
    if (index >= 0) {
      index = (index + offset + views.length) % views.length;
    } else {
      for (let distance = 1; distance <= source.length; distance++) {
        const candidate =
          normalized[(activeIndex + offset * distance + source.length) % source.length];
        if (candidate) {
          index = views.findIndex((view) => view.id === candidate.id);
          break;
        }
      }
    }
    cycle = { views: [...views], index };
    return cycle.views[cycle.index]?.ref ?? null;
  }

  function commitRecentViewCycle(state: SplitViewState) {
    if (!cycle) return;
    const landed = cycle.views[cycle.index];
    cycle = null;
    if (landed) recordActiveThreadView(landed.ref, state);
  }

  return { recordActiveThreadView, stepRecentThreadView, commitRecentViewCycle };
}

export const { recordActiveThreadView, stepRecentThreadView, commitRecentViewCycle } =
  createRecentThreadViewsStore();
