import type { ServerProvider } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";
import { compactUsageWindows } from "./SubscriptionUsage";

const provider = (overrides: Partial<ServerProvider> = {}) =>
  ({
    driver: "codex",
    usageLimits: {
      checkedAt: "2026-12-21T00:00:00.000Z",
      windows: [
        { id: "session", kind: "session", label: "Session", usedPercent: 20 },
        { id: "weekly", kind: "weekly", label: "Weekly", usedPercent: 50 },
      ],
    },
    ...overrides,
  }) as ServerProvider;

describe("compact account limits", () => {
  it("shows the general session and weekly windows", () => {
    expect(compactUsageWindows(provider()).map((window) => window.id)).toEqual([
      "session",
      "weekly",
    ]);
  });
  it("does not imply a model-specific window is account-wide or show unavailable data", () => {
    const usageLimits = {
      checkedAt: "2026-12-21T00:00:00.000Z",
      windows: [
        { id: "model", kind: "weekly" as const, label: "Model", usedPercent: 50, modelIds: ["x"] },
      ],
    };
    expect(compactUsageWindows(provider({ usageLimits }))).toEqual([]);
    expect(
      compactUsageWindows(
        provider({ usageLimits: { ...usageLimits, unavailable: { reason: "probeFailed" } } }),
      ),
    ).toEqual([]);
  });
});
