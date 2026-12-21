import type { EnvironmentId } from "@t3tools/contracts";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { useGT } from "gt-react";
import { useRef, useState } from "react";

import { toastManager } from "~/components/ui/toast";
import { ensureLocalApi } from "~/localApi";
import { filesystemEnvironment } from "~/state/filesystem";
import { useAtomCommand } from "~/state/use-atom-command";

const SUZUMIYA_FILES_URL = "https://file.suzumiya.dev/files";

/** Copies a file into Suzumiya Files under `T3 Output/<project>` and reports the result in a toast. */
export function useSuzumiyaUpload(props: {
  environmentId: EnvironmentId;
  cwd: string;
  projectName: string;
}) {
  const gt = useGT();
  const [uploading, setUploading] = useState<ReadonlySet<string>>(new Set());
  const inFlight = useRef(new Set<string>());
  const command = useAtomCommand(filesystemEnvironment.uploadOutput, { reportFailure: false });

  const upload = async (path: string) => {
    if (inFlight.current.has(path)) return;
    const name = path.slice(Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);
    inFlight.current.add(path);
    setUploading((current) => new Set(current).add(path));
    let result: Awaited<ReturnType<typeof command>>;
    try {
      result = await command({
        environmentId: props.environmentId,
        input: { cwd: props.cwd, relativePath: path, projectName: props.projectName },
      });
    } finally {
      setUploading((current) => {
        const next = new Set(current);
        next.delete(path);
        return next;
      });
      inFlight.current.delete(path);
    }
    if (result._tag === "Failure") {
      const error = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: gt`Could not upload ${{ name }}`,
        ...(error instanceof Error ? { description: error.message } : {}),
      });
      return;
    }
    const folder = result.value.sharePath.slice(0, result.value.sharePath.lastIndexOf("/"));
    const folderUrl = `${SUZUMIYA_FILES_URL}/${folder.split("/").map(encodeURIComponent).join("/")}`;
    toastManager.add({
      type: "success",
      title: gt`Uploaded to Suzumiya File`,
      description: result.value.sharePath,
      actionProps: {
        children: gt`Open folder`,
        onClick: () => void ensureLocalApi().shell.openExternal(folderUrl),
      },
    });
  };

  return { upload, uploading };
}
