import { describe, expect, it } from "@effect/vitest";

import { lastMessagePreview } from "./lastMessagePreview.ts";

describe("lastMessagePreview", () => {
  it("reads Markdown as one line of plain text", () => {
    expect(
      lastMessagePreview(
        "## Done\n\nI fixed **the bug** in [`Sidebar.tsx`](src/Sidebar.tsx).\n\n- one\n- two",
      ),
    ).toBe("Done I fixed the bug in Sidebar.tsx. one two");
  });

  it("drops fenced code, closed or not", () => {
    expect(lastMessagePreview("Run this:\n```sh\nvp check\n```\nThen commit.")).toBe(
      "Run this: Then commit.",
    );
    expect(lastMessagePreview("Start:\n```ts\nconst a = 1;")).toBe("Start:");
  });

  it("is null for missing or empty text", () => {
    expect(lastMessagePreview(null)).toBeNull();
    expect(lastMessagePreview("```\ncode only\n```")).toBeNull();
  });

  it("cuts long text at 140 characters without splitting a character", () => {
    const preview = lastMessagePreview("ก".repeat(300));
    expect(Array.from(preview ?? "")).toHaveLength(140);
    expect(preview?.endsWith("…")).toBe(true);
  });
});
