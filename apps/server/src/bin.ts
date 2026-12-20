// oxlint-disable effecttsgo/node-builtin-import -- The service launcher starts before the CLI runtime.
import * as NodeFS from "node:fs";
import * as NodeModule from "node:module";
import * as NodeSea from "node:sea";
import * as NodeURL from "node:url";

import { isEntrypoint } from "./entrypoint.ts";

// Loads the CLI outside the launcher's module graph. Packaged builds embed it as a raw asset.
async function loadCliMain(): Promise<typeof import("./binMain.ts")> {
  if (!NodeSea.isSea()) return import("./binMain.ts");

  // Keep the executable's module URL so the CLI finds the web client and native packages beside it.
  const require = NodeModule.createRequire(import.meta.url);
  // require() resolves links in the executable path, such as a Windows junction.
  const cliUrl = NodeURL.pathToFileURL(require.resolve(process.execPath)).href;
  // The CLI's chunks are assets that appear to sit beside the executable. The hooks stay
  // registered because the CLI imports most of its chunks lazily.
  const assets = new Map([[cliUrl, "binMain.mjs"]]);
  for (const key of NodeSea.getAssetKeys()) {
    if (key !== "binMain.mjs") assets.set(new URL(key, cliUrl).href, key);
  }
  NodeModule.registerHooks({
    resolve(specifier, context, next) {
      const { parentURL } = context;
      const url =
        parentURL !== undefined && assets.has(parentURL) && specifier.startsWith("./")
          ? new URL(specifier, parentURL).href
          : undefined;
      if (url === undefined || !assets.has(url)) return next(specifier, context);
      return { url, format: "module", shortCircuit: true };
    },
    load(url, context, next) {
      const asset = assets.get(url);
      if (asset === undefined) return next(url, context);
      return {
        format: "module",
        source: new Uint8Array(NodeSea.getRawAsset(asset)),
        shortCircuit: true,
      };
    },
  });
  return require(process.execPath) as typeof import("./binMain.ts");
}

function ignoreOutputError(): void {}

if (
  isEntrypoint({
    moduleUrl: import.meta.url,
    entryPath: process.argv[1],
    runtimeMain: import.meta.main,
  })
) {
  Command.run(cli, { version: packageJson.version }).pipe(
    Effect.scoped,
    Effect.provide(CliRuntimeLayer),
    NodeRuntime.runMain,
  );
}
