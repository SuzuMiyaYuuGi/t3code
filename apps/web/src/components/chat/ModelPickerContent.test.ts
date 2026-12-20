import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";
import { providerModelKey } from "../../modelOrdering";
import { filterModelPickerModels, type ModelPickerItem } from "./ModelPickerContent";

import { deriveProviderInstanceEntries } from "../../providerInstances";
import {
  filterModelPickerModels,
  adjacentModelPickerProvider,
  resolveModelPickerSelectedModel,
  shouldIncludeModelPickerOption,
  shouldOfferModelPickerSetup,
  type ModelPickerItem,
} from "./ModelPickerContent";

function pickerModel(
  instanceId: ProviderInstanceId,
  driverKind: string,
  slug: string,
  name: string,
  continuationGroupKey?: string,
): ModelPickerItem {
  return {
    instanceId,
    driverKind: ProviderDriverKind.make(driverKind),
    slug,
    name,
    instanceDisplayName: driverKind,
    ...(continuationGroupKey ? { continuationGroupKey } : {}),
  };
}

describe("filterModelPickerModels", () => {
  const codex = ProviderInstanceId.make("codex_work");
  const claude = ProviderInstanceId.make("claude_work");
  const models = [
    pickerModel(codex, "codex", "gpt-5", "GPT-5"),
    pickerModel(claude, "claude", "sonnet", "Sonnet"),
  ];
  const baseInput = {
    models,
    searchQuery: "t",
    favorites: new Set<string>(),
    lockedProvider: null,
    instanceOrder: [codex, claude],
  } as const;

  it("keeps search scoped to the selected provider and preserves the query for another selection", () => {
    expect(
      filterModelPickerModels({ ...baseInput, selection: codex }).map((model) => model.slug),
    ).toEqual(["gpt-5"]);
    expect(
      filterModelPickerModels({ ...baseInput, selection: claude }).map((model) => model.slug),
    ).toEqual(["sonnet"]);
  });

  it("searches across providers only when All is selected", () => {
    expect(
      filterModelPickerModels({ ...baseInput, selection: ":all" }).map((model) => model.slug),
    ).toEqual(["gpt-5", "sonnet"]);
  });

  it("limits Favorites search to favorited models", () => {
    expect(
      filterModelPickerModels({
        ...baseInput,
        favorites: new Set([`${claude}:sonnet`]),
        selection: "favorites",
      }).map((model) => model.slug),
    ).toEqual(["sonnet"]);
  });

  it("keeps a provider instance named all distinct from the All group", () => {
    const allInstance = ProviderInstanceId.make("all");
    expect(
      filterModelPickerModels({
        ...baseInput,
        models: [...models, pickerModel(allInstance, "codex", "gpt-work", "GPT Work")],
        selection: allInstance,
      }).map((model) => model.slug),
    ).toEqual(["gpt-work"]);
  });

  it("keeps locked continuation groups scoped even when All is selected", () => {
    const lockedModels = [
      pickerModel(codex, "codex", "gpt-5", "GPT-5", "work"),
      pickerModel(claude, "codex", "sonnet", "Sonnet", "personal"),
    ];
    expect(
      filterModelPickerModels({
        ...baseInput,
        models: lockedModels,
        selection: ":all",
        lockedProvider: ProviderDriverKind.make("codex"),
        lockedContinuationGroupKey: "work",
      }).map((model) => model.slug),
    ).toEqual(["gpt-5"]);
  });
});

function entry(status: ServerProvider["status"], driver = "opencode") {
  return deriveProviderInstanceEntries([
    {
      instanceId: ProviderInstanceId.make(`${driver}_work`),
      driver: ProviderDriverKind.make(driver),
      enabled: true,
      installed: true,
      version: null,
      status,
      auth: { status: "authenticated" },
      checkedAt: "2026-08-28T00:00:00.000Z",
      models: [],
      slashCommands: [],
      skills: [],
    },
  ])[0]!;
}

describe("shouldIncludeModelPickerOption", () => {
  it.each(["ready", "error"] as const)(
    "never offers the internal Antigravity default marker as a model when %s",
    (status) => {
      const providerEntry = entry(status, "antigravity");
      expect(
        shouldIncludeModelPickerOption({
          entry: providerEntry,
          option: {
            slug: ANTIGRAVITY_DEFAULT_MODEL,
            name: ANTIGRAVITY_DEFAULT_MODEL,
            isUnavailable: true,
          },
          activeInstanceId: providerEntry.instanceId,
          activeModel: ANTIGRAVITY_DEFAULT_MODEL,
        }),
      ).toBe(false);
    },
  );

  it.each([
    ["opencode", "error"],
    ["opencode", "warning"],
    ["antigravity", "error"],
    ["antigravity", "warning"],
  ] as const)(
    "keeps only the active synthetic %s row when the provider status is %s",
    (driver, status) => {
      const providerEntry = entry(status, driver);
      const activeInstanceId = providerEntry.instanceId;
      const activeModel = "missing-model";

      expect(
        shouldIncludeModelPickerOption({
          entry: providerEntry,
          option: {
            slug: activeModel,
            name: activeModel,
            isUnavailable: true,
          },
          activeInstanceId,
          activeModel,
        }),
      ).toBe(true);
      expect(
        shouldIncludeModelPickerOption({
          entry: providerEntry,
          option: { slug: "stale/model", name: "Stale model" },
          activeInstanceId,
          activeModel,
        }),
      ).toBe(false);
      expect(
        shouldIncludeModelPickerOption({
          entry: providerEntry,
          option: {
            slug: "other/missing",
            name: "Other missing",
            isUnavailable: true,
          },
          activeInstanceId,
          activeModel,
        }),
      ).toBe(false);
      expect(
        shouldIncludeModelPickerOption({
          entry: providerEntry,
          option: { slug: activeModel, name: activeModel, isUnavailable: true },
          activeInstanceId: ProviderInstanceId.make(`${driver}_personal`),
          activeModel,
        }),
      ).toBe(false);
    },
  );
});

describe("resolveModelPickerSelectedModel", () => {
  it("follows the catalog default for the marker but keeps an explicit native model", () => {
    const driverKind = ProviderDriverKind.make("antigravity");
    const previousOptions = [
      { slug: "gemini-fast", name: "Gemini Fast", aliases: [ANTIGRAVITY_DEFAULT_MODEL] },
      { slug: "gemini-pro", name: "Gemini Pro" },
    ];
    const nextOptions = [
      { slug: "gemini-fast", name: "Gemini Fast" },
      { slug: "gemini-pro", name: "Gemini Pro", aliases: [ANTIGRAVITY_DEFAULT_MODEL] },
    ];

describe("model picker group search", () => {
  it("keeps matching names within the selected instance", () => {
    expect(
      filterModelPickerModels({ ...base, selection: first, searchQuery: "fast" }).map(
        (model) => model.instanceId,
      ),
    ).toEqual([first]);
  });
  it("keeps matching names within Favorites", () => {
    expect(
      filterModelPickerModels({ ...base, selection: "favorites", searchQuery: "fast" }).map(
        (model) => model.instanceId,
      ),
    ).toEqual([second]);
  });
  it("matches a model ID within the selected instance", () => {
    expect(
      filterModelPickerModels({ ...base, selection: first, searchQuery: "other-preview" }).map(
        (model) => model.slug,
      ),
    ).toEqual(["gpt-other-preview"]);
  });
  it("searches matching names across instances only in All", () => {
    expect(
      filterModelPickerModels({ ...base, selection: ":all", searchQuery: "fast" }),
    ).toHaveLength(2);
  });
  it("retains continuation restrictions in an All search", () => {
    expect(
      filterModelPickerModels({
        ...base,
        selection: ":all",
        searchQuery: "fast",
        lockedProvider: ProviderDriverKind.make("codex"),
        lockedContinuationGroupKey: "one",
      }).map((model) => model.instanceId),
    ).toEqual([first]);
  });
});
