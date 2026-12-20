export const RECENT_THREAD_LIMIT = 10;

interface RecentThreadFillCandidate {
  readonly key: string;
  readonly recentUse: number;
}

/**
 * Visits come first and are never cut; fill candidates top the list up to the limit. Keys that
 * share a view (the panes of one split-view group) list once, as the most recently visited pane.
 */
export function recentThreadList(
  visits: readonly string[],
  visibleKeys: Pick<ReadonlySet<string>, "has">,
  fill: readonly RecentThreadFillCandidate[] | (() => readonly RecentThreadFillCandidate[]),
  viewKeyOf: (key: string) => string = (key) => key,
): { readonly keys: readonly string[]; readonly ownCount: number } {
  const seenViews = new Set<string>();
  const firstOfView = (key: string) => {
    if (!visibleKeys.has(key)) return false;
    const view = viewKeyOf(key);
    if (seenViews.has(view)) return false;
    seenViews.add(view);
    return true;
  };
  const keys = visits.filter(firstOfView);
  const ownCount = keys.length;
  if (ownCount >= RECENT_THREAD_LIMIT) return { keys, ownCount };
  const candidates = typeof fill === "function" ? fill() : fill;
  for (const candidate of candidates.toSorted((a, b) => b.recentUse - a.recentUse)) {
    if (keys.length >= RECENT_THREAD_LIMIT) break;
    if (firstOfView(candidate.key)) keys.push(candidate.key);
  }
  return { keys, ownCount };
}
