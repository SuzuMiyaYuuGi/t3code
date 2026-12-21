import { resolveAssetUrl } from "@t3tools/client-runtime/state/assets";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ScopedThreadRef } from "@t3tools/contracts";
import { msg, useMessages } from "gt-react";

import { stackedThreadToast, toastManager } from "~/components/ui/toast";
import { assetEnvironment } from "~/state/assets";
import { readPreparedConnection } from "~/state/session";
import { useAtomQueryRunner } from "~/state/use-atom-query-runner";

/**
 * Downloads a file from the environment's host through a fresh signed URL, so remote clients
 * (phones, tablets, app.t3.codes) get the bytes on their own device. Failures show a toast.
 */
export function useHostFileDownload() {
  const m = useMessages();
  const createAssetUrl = useAtomQueryRunner(assetEnvironment.createUrl, {
    reportFailure: false,
    refresh: true,
  });
  const download = async (input: {
    readonly environmentId: EnvironmentId;
    readonly threadRef: ScopedThreadRef;
    readonly path: string;
    /** Draft threads are unknown to the server, so their files resolve against this folder. */
    readonly draftCwd?: string | undefined;
  }) => {
    const connection = readPreparedConnection(input.environmentId);
    if (!connection) throw new Error("The environment is not connected.");
    const result = await createAssetUrl({
      environmentId: input.environmentId,
      input: {
        resource:
          input.draftCwd !== undefined
            ? {
                _tag: "draft-workspace-file",
                cwd: input.draftCwd,
                path: input.path,
                disposition: "attachment",
              }
            : {
                _tag: "media-file",
                threadId: input.threadRef.threadId,
                path: input.path,
                disposition: "attachment",
              },
      },
    });
    if (result._tag === "Failure") throw squashAtomCommandFailure(result);
    const url = resolveAssetUrl(connection.httpBaseUrl, result.value.relativeUrl);
    if (url === null) throw new Error("The download URL is invalid.");
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "";
    anchor.click();
  };
  return (input: Parameters<typeof download>[0]) => {
    download(input).catch((error: unknown) => {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: m(msg("Unable to download file")),
          description: error instanceof Error ? error.message : m(msg("An error occurred.")),
        }),
      );
    });
  };
}
