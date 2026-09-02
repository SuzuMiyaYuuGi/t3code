import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

import { ComposerPromptSuggestion } from "./ComposerPromptSuggestion";

describe("ComposerPromptSuggestion", () => {
  it("renders Thai and RTL text with an accessible acceptance action", () => {
    const markup = renderToStaticMarkup(
      <ComposerPromptSuggestion suggestion="ตรวจสอบการทดสอบ ثم أصلح المشكلة" onAccept={vi.fn()} />,
    );

    expect(markup).toContain('aria-live="polite"');
    expect(markup).toContain('dir="auto"');
    expect(markup).toContain('aria-label="Use suggested prompt"');
    expect(markup).toContain("ตรวจสอบการทดสอบ");
    expect(markup).toContain("ثم أصلح المشكلة");
  });

  it("wraps and clips very long suggestions instead of growing the composer", () => {
    const markup = renderToStaticMarkup(
      <ComposerPromptSuggestion suggestion={"รายละเอียด ".repeat(80)} onAccept={vi.fn()} />,
    );

    expect(markup).toContain("max-h-50");
    expect(markup).toContain("overflow-hidden");
    expect(markup).toContain("wrap-break-word");
  });

  it("keeps the action outside the clipped text region so long text cannot hide it", () => {
    const markup = renderToStaticMarkup(
      <ComposerPromptSuggestion suggestion={"รายละเอียด ".repeat(80)} onAccept={vi.fn()} />,
    );

    const clipEnd = markup.indexOf("</div>");
    const actionStart = markup.indexOf("<button");
    expect(markup).toContain("overflow-hidden");
    expect(clipEnd).toBeGreaterThan(-1);
    // The clipped text container closes before the action markup begins.
    expect(actionStart).toBeGreaterThan(clipEnd);
    expect(markup).toContain("shrink-0");
    // At least a 24px acceptance target.
    expect(markup).toContain("min-h-6");
  });
});
