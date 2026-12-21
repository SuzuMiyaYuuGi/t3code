import { create } from "zustand";

/** Asks the timeline showing `threadKey` to scroll to the first row that holds one of `targetIds`. */
export interface TimelineRevealRequest {
  readonly threadKey: string;
  readonly targetIds: ReadonlyArray<string>;
}

export const useTimelineRevealStore = create<{
  readonly request: TimelineRevealRequest | null;
}>(() => ({ request: null }));

export function requestTimelineReveal(request: TimelineRevealRequest) {
  useTimelineRevealStore.setState({ request });
}

export function clearTimelineReveal(request: TimelineRevealRequest) {
  if (useTimelineRevealStore.getState().request === request) {
    useTimelineRevealStore.setState({ request: null });
  }
}
