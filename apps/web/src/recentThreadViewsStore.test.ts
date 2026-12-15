import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { createRecentThreadViewsStore } from "./recentThreadViewsStore";
import type { SplitViewState } from "./splitViewStore";

const [a, b, c, d] = ["a", "b", "c", "d"].map((id) =>
  scopeThreadRef(EnvironmentId.make("env"), ThreadId.make(id)),
) as [
  ReturnType<typeof scopeThreadRef>,
  ReturnType<typeof scopeThreadRef>,
  ReturnType<typeof scopeThreadRef>,
  ReturnType<typeof scopeThreadRef>,
];
const empty: SplitViewState = { groups: [], activeGroupId: null, activeThreadKey: null };
const split: SplitViewState = { ...empty, groups: [{ id: "one", colorHue: 0, paneRefs: [a, b] }] };
const valid = () => true;

describe("recent thread views", () => {
  it("revalidates deleted and merged views during a cycle", () => {
    const store = createRecentThreadViewsStore();
    for (const ref of [d, c, b, a]) store.recordActiveThreadView(ref, empty);
    expect(store.stepRecentThreadView("next", empty, valid)).toEqual(b);
    expect(store.stepRecentThreadView("next", empty, (key) => key !== scopedThreadKey(c))).toEqual(
      d,
    );
    expect(store.stepRecentThreadView("next", split, (key) => key !== scopedThreadKey(c))).toEqual(
      a,
    );
    expect(store.stepRecentThreadView("next", empty, (key) => key !== scopedThreadKey(c))).toEqual(
      d,
    );
  });
  it("toggles on release and cycles in both directions while held", () => {
    const store = createRecentThreadViewsStore();
    for (const ref of [c, b, a]) store.recordActiveThreadView(ref, empty);
    expect(store.stepRecentThreadView("next", empty, valid)).toEqual(b);
    store.recordActiveThreadView(b, empty);
    expect(store.stepRecentThreadView("next", empty, valid)).toEqual(c);
    expect(store.stepRecentThreadView("next", empty, valid)).toEqual(a);
    expect(store.stepRecentThreadView("previous", empty, valid)).toEqual(c);
    store.commitRecentViewCycle(empty);
    expect(store.stepRecentThreadView("next", empty, valid)).toEqual(a);
    store.commitRecentViewCycle(empty);
    expect(store.stepRecentThreadView("next", empty, valid)).toEqual(c);
  });

  it("collapses split panes and remembers their most recent focus", () => {
    const store = createRecentThreadViewsStore();
    store.recordActiveThreadView(a, split);
    store.recordActiveThreadView(b, split);
    store.recordActiveThreadView(c, split);
    expect(store.stepRecentThreadView("next", split, valid)).toEqual(b);
    expect(store.stepRecentThreadView("next", split, valid)).toEqual(c);
  });

  it("recovers a surviving pane and follows a dissolved group during a cycle", () => {
    const store = createRecentThreadViewsStore();
    store.recordActiveThreadView(b, split);
    store.recordActiveThreadView(c, split);
    store.recordActiveThreadView(d, split);
    expect(store.stepRecentThreadView("next", split, valid)).toEqual(c);
    const withoutB = (key: string) => key !== scopedThreadKey(b);
    expect(store.stepRecentThreadView("next", split, withoutB)).toEqual(a);
    expect(store.stepRecentThreadView("next", empty, withoutB)).toEqual(d);
  });

  it("prunes deleted threads, recovers dissolved groups, and deduplicates newly grouped views", () => {
    const store = createRecentThreadViewsStore();
    for (const ref of [a, b, c, d]) store.recordActiveThreadView(ref, empty);
    const available = (key: string) => key !== scopedThreadKey(c) && key !== scopedThreadKey(b);
    expect(store.stepRecentThreadView("next", split, available)).toEqual(a);
    store.commitRecentViewCycle(split);
    expect(store.stepRecentThreadView("next", empty, available)).toEqual(d);
    expect(store.stepRecentThreadView("next", empty, available)).toEqual(a);
  });
});
