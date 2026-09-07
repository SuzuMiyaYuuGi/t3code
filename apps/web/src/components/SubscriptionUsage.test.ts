import { describe, expect, it } from "@effect/vitest";

import { remainingPercent } from "./SubscriptionUsage";

describe("subscription usage presentation", () => {
  it("calculates remaining quota from provider-reported usage", () => {
    expect(remainingPercent({ usedPercent: 42.5, resetsAt: null })).toBe(57.5);
    expect(remainingPercent({ usedPercent: 130, resetsAt: null })).toBe(0);
  });
});
