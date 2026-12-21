import { create } from "zustand";

import {
  EMPTY_SIDEBAR_THREAD_FILTER,
  type SidebarThreadFilterState,
  type SidebarThreadLifecycleFilter,
  type SidebarThreadStatusFilter,
} from "./components/Sidebar.logic";

// Filters are a view of the local sidebar, not a synced preference: they stay
// in localStorage so a reload keeps the view, and never travel to the server.
const STORAGE_KEY = "t3.sidebar.thread-filter";

function readPersistedFilter(): SidebarThreadFilterState {
  if (typeof window === "undefined") return EMPTY_SIDEBAR_THREAD_FILTER;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_SIDEBAR_THREAD_FILTER;
    const parsed = JSON.parse(raw) as Partial<SidebarThreadFilterState>;
    const strings = (value: unknown): string[] =>
      Array.isArray(value)
        ? value.filter((entry): entry is string => typeof entry === "string")
        : [];
    return {
      statuses: strings(parsed.statuses) as SidebarThreadStatusFilter[],
      projectKeys: strings(parsed.projectKeys),
      providerIds: strings(parsed.providerIds),
      lifecycles: strings(parsed.lifecycles) as SidebarThreadLifecycleFilter[],
    };
  } catch {
    return EMPTY_SIDEBAR_THREAD_FILTER;
  }
}

function persistFilter(filter: SidebarThreadFilterState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(filter));
  } catch {
    // Storage quota/private mode must never break the sidebar.
  }
}

function toggleValue<T extends string>(values: readonly T[], value: T): T[] {
  return values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];
}

interface SidebarThreadFilterStore {
  readonly filter: SidebarThreadFilterState;
  readonly toggleStatus: (status: SidebarThreadStatusFilter) => void;
  readonly toggleProjectKey: (projectKey: string) => void;
  readonly toggleProviderId: (providerId: string) => void;
  readonly toggleLifecycle: (lifecycle: SidebarThreadLifecycleFilter) => void;
  readonly clear: () => void;
}

export const useSidebarThreadFilterStore = create<SidebarThreadFilterStore>()((set) => {
  const update = (next: (filter: SidebarThreadFilterState) => SidebarThreadFilterState) =>
    set((state) => {
      const filter = next(state.filter);
      persistFilter(filter);
      return { filter };
    });
  return {
    filter: readPersistedFilter(),
    toggleStatus: (status) =>
      update((filter) => ({ ...filter, statuses: toggleValue(filter.statuses, status) })),
    toggleProjectKey: (projectKey) =>
      update((filter) => ({ ...filter, projectKeys: toggleValue(filter.projectKeys, projectKey) })),
    toggleProviderId: (providerId) =>
      update((filter) => ({ ...filter, providerIds: toggleValue(filter.providerIds, providerId) })),
    toggleLifecycle: (lifecycle) =>
      update((filter) => ({ ...filter, lifecycles: toggleValue(filter.lifecycles, lifecycle) })),
    clear: () => update(() => EMPTY_SIDEBAR_THREAD_FILTER),
  };
});
