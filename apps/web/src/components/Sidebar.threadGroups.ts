import {
  resolveSidebarRowLayout,
  type SidebarRowLayout,
} from "@t3tools/client-runtime/thread-row-layout";
import * as Schema from "effect/Schema";

/** "default" is the sidebar as it looked before view modes, so nobody's sidebar changes. */
const SIDEBAR_VIEW_MODES = ["default", "compact", "cards", "grid"] as const;
export type SidebarViewMode = (typeof SIDEBAR_VIEW_MODES)[number];
export const SidebarViewModeSchema = Schema.Literals(SIDEBAR_VIEW_MODES);
// Per device: screens differ, so the mode is not a synced setting.
export const SIDEBAR_VIEW_MODE_KEY = "t3code:sidebar:view-mode";

/** The card view: the user's layout with a title that wraps onto a second line. */
export function cardsViewRowLayout(layout: SidebarRowLayout): SidebarRowLayout {
  const wrap = (line: SidebarRowLayout["top"]) =>
    line.map((token) => (token.id === "title" ? { ...token, form: "wrap" as const } : token));
  return {
    ...layout,
    top: wrap(layout.top),
    middle: wrap(layout.middle),
    bottom: wrap(layout.bottom),
  };
}

/** A grid tile: project icon and time or status, the title, then the provider. */
export const GRID_VIEW_ROW_LAYOUT = resolveSidebarRowLayout({
  top: ["projectIcon", "spacer", "time"],
  middle: ["title:wrap"],
  bottom: ["agents"],
  hidden: [
    "projectName",
    "environment",
    "branch",
    "terminals",
    "subagents",
    "pullRequest",
    "issues",
  ],
});
