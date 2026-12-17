import { assert, describe, it } from "vite-plus/test";

import { RECENT_THREAD_LIMIT, recentThreadList } from "./recentThreadVisits.logic";

const candidates = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ key: `f${index}`, recentUse: index }));

describe("recentThreadList", () => {
  it("leaves out visited threads that are no longer visible", () => {
    const list = recentThreadList(["c", "b", "a"], new Set(["a", "c", "f0", "f1"]), candidates(2));
    assert.deepEqual(list.keys, ["c", "a", "f1", "f0"]);
    assert.strictEqual(list.ownCount, 2);
  });

  it("fills to the limit by recentUse without duplicating visits", () => {
    const fill = [{ key: "a", recentUse: 1000 }, ...candidates(12)];
    const visible = new Set(["a", "b", ...fill.map((candidate) => candidate.key)]);
    const list = recentThreadList(["b", "a"], visible, fill);
    assert.strictEqual(list.keys.length, RECENT_THREAD_LIMIT);
    assert.deepEqual(list.keys.slice(2), ["f11", "f10", "f9", "f8", "f7", "f6", "f5", "f4"]);
  });

  it("never cuts visits and adds no fill past the limit", () => {
    const visits = Array.from({ length: 11 }, (_, index) => `v${index}`);
    const visible = new Set([...visits, "f0"]);
    const list = recentThreadList(visits, visible, candidates(1));
    assert.deepEqual(list.keys, visits);
    assert.strictEqual(list.ownCount, 11);
  });

  describe("split-view groups count as one view", () => {
    const groups: Record<string, string> = { a: "g1", b: "g1", c: "g2", d: "g2" };
    const viewKeyOf = (key: string) => groups[key] ?? key;

    it("lists a group once, as its most recently visited pane", () => {
      const list = recentThreadList(["b", "x", "a"], new Set(["a", "b", "x"]), [], viewKeyOf);
      assert.deepEqual(list.keys, ["b", "x"]);
      assert.strictEqual(list.ownCount, 2);
    });

    it("keeps a group's surviving pane when its visited pane is gone", () => {
      const list = recentThreadList(["b", "a", "x"], new Set(["a", "x"]), [], viewKeyOf);
      assert.deepEqual(list.keys, ["a", "x"]);
    });

    it("does not fill with another pane of a listed group", () => {
      const fill = [
        { key: "d", recentUse: 3 },
        { key: "c", recentUse: 2 },
        { key: "b", recentUse: 1 },
      ];
      const list = recentThreadList(["a"], new Set(["a", "b", "c", "d"]), fill, viewKeyOf);
      assert.deepEqual(list.keys, ["a", "d"]);
      assert.strictEqual(list.ownCount, 1);
    });

    it("lists panes separately again once their group dissolves", () => {
      const list = recentThreadList(["b", "a"], new Set(["a", "b"]), [], (key) => key);
      assert.deepEqual(list.keys, ["b", "a"]);
    });
  });
});
