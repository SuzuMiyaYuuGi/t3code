import { describe, expect, it } from "vite-plus/test";
import { moveSkillGridIndex } from "./ComposerSkillsButton";

describe("skill picker keyboard navigation", () => {
  it("moves within a two-column grid and clamps at its edges", () => {
    expect(moveSkillGridIndex(0, "ArrowRight", 5)).toBe(1);
    expect(moveSkillGridIndex(1, "ArrowDown", 5)).toBe(3);
    expect(moveSkillGridIndex(4, "ArrowDown", 5)).toBe(4);
    expect(moveSkillGridIndex(0, "ArrowUp", 5)).toBe(0);
    expect(moveSkillGridIndex(0, "ArrowDown", 0)).toBe(-1);
  });
});
