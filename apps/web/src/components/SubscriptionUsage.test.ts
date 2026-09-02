import { ProviderDriverKind, ProviderInstanceId, type ServerProvider } from "@t3tools/contracts";
import { describe, expect, it } from "@effect/vitest";

import { providersWithSubscriptionUsage, remainingPercent } from "./SubscriptionUsage";

const provider = (
  input: Partial<ServerProvider> & Pick<ServerProvider, "instanceId">,
): ServerProvider => {
  const { instanceId, ...overrides } = input;
  return {
    instanceId,
    driver: ProviderDriverKind.make("codex"),
    enabled: true,
    installed: true,
    version: null,
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt: "2026-08-20T00:00:00.000Z",
    models: [],
    slashCommands: [],
    skills: [],
    ...overrides,
  };
};

describe("subscription usage presentation", () => {
  it("calculates remaining quota from provider-reported usage", () => {
    expect(remainingPercent({ usedPercent: 42.5, resetsAt: null })).toBe(57.5);
    expect(remainingPercent({ usedPercent: 130, resetsAt: null })).toBe(0);
  });

  it("keeps weekly-only accounts and omits accounts with no supported window", () => {
    const weeklyOnly = provider({
      instanceId: ProviderInstanceId.make("codex-work"),
      usage: { session: null, weekly: { usedPercent: 25, resetsAt: null } },
    });
    const unsupported = provider({
      instanceId: ProviderInstanceId.make("opencode"),
      driver: ProviderDriverKind.make("opencode"),
    });

    expect(providersWithSubscriptionUsage([unsupported, weeklyOnly])).toEqual([weeklyOnly]);
  });
});
