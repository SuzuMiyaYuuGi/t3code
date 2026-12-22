import { expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { buildSidebarThreadMenuItems } from "./components/threadActionMenu.logic";
import {
  dismissContextMenu,
  isContextMenuOpen,
  showContextMenuFallback,
} from "./contextMenuFallback";

const items = [
  { id: "heading", label: "Thread actions", header: true },
  { id: "disabled", label: "Unavailable", disabled: true },
  { id: "rename", label: "Rename" },
  { id: "pin", label: "Pinned", checked: true, separatorBefore: true },
  {
    id: "copy",
    label: "Copy",
    children: [
      { id: "copy-unavailable", label: "Unavailable copy", disabled: true },
      { id: "path", label: "Path" },
      { id: "branch", label: "Branch" },
    ],
  },
];

function setup() {
  const origin = document.createElement("button");
  origin.textContent = "Selected thread";
  document.body.append(origin);
  origin.focus();
  return {
    origin,
    [Symbol.dispose]() {
      dismissContextMenu();
      origin.remove();
    },
  };
}

function press(key: string, shiftKey = false) {
  const event = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
  document.activeElement!.dispatchEvent(event);
  return event;
}

const label = () => document.activeElement?.textContent;

it("opens and cancels one submenu level at a time, then returns to the thread", async () => {
  using fixture = setup();
  const result = showContextMenuFallback(items);
  press("End");
  const parent = document.activeElement;
  press("ArrowRight");
  expect(label()).toBe("Path");
  press("ArrowLeft");
  expect(document.activeElement).toBe(parent);
  press("Enter");
  expect(label()).toBe("Path");
  press("Escape");
  expect(document.activeElement).toBe(parent);
  expect(isContextMenuOpen()).toBe(true);
  press("Escape");
  expect(document.activeElement).toBe(fixture.origin);
  await expect(result).resolves.toBeNull();
});

it("activates the focused action with Space or Enter", async () => {
  using _fixture = setup();
  const first = showContextMenuFallback(items);
  press(" ");
  await expect(first).resolves.toBe("rename");
  const second = showContextMenuFallback(items);
  press("Enter");
  await expect(second).resolves.toBe("rename");
});

it("allows clone and ungroup from the first menu level at a narrow viewport", async () => {
  using fixture = setup();
  const previousViewport = { width: window.innerWidth, height: window.innerHeight };
  await page.viewport(360, 480);
  try {
    const actions = buildSidebarThreadMenuItems({
      canOperate: true,
      canClone: true,
      grouped: true,
      branch: null,
      isPinned: false,
      isSettled: false,
      isSnoozed: false,
      canSnoozeNow: true,
      isRegeneratingTitle: false,
      isRunning: false,
      hasCompletedRun: true,
      supports: { pinning: true, settlement: true, snooze: true, titleRegeneration: true },
      snoozePresets: [],
      confirmsDelete: true,
    });
    for (const [action, key] of [
      ["clone", "Enter"],
      ["ungroup", " "],
    ] as const) {
      const result = showContextMenuFallback(actions, { x: 350, y: 470 });
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      press("Home");
      const labelToSelect = action === "clone" ? "Clone thread" : "Remove from group";
      for (let i = 0; i < actions.length && label() !== labelToSelect; i++) {
        press("ArrowDown");
      }
      expect(label()).toBe(labelToSelect);
      const bounds = document.activeElement!.getBoundingClientRect();
      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(360);
      expect(bounds.bottom).toBeLessThanOrEqual(480);
      press(key);
      await expect(result).resolves.toBe(action);
      expect(document.activeElement).toBe(fixture.origin);
    }
  } finally {
    await page.viewport(previousViewport.width, previousViewport.height);
  }
});
