import { describe, expect, it } from "vite-plus/test";

import { promptSuggestionPreference } from "./promptSuggestion.logic";

describe("promptSuggestionPreference", () => {
  it.each([
    {
      name: "a server with suggestions on",
      server: { promptSuggestionsEnabled: true },
      enabled: true,
    },
    { name: "an older server", server: { promptSuggestionsEnabled: false }, enabled: false },
    { name: "an unloaded server config", server: undefined, enabled: false },
  ])("follows $name", ({ server, enabled }) => {
    expect(promptSuggestionPreference({ claudeNativePromptSuggestions: false }, server)).toEqual({
      enabled,
      claudeNative: false,
    });
  });
});
