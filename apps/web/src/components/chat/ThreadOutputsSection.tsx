import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";
import { CloudUploadIcon, FileOutputIcon } from "lucide-react";
import { useState } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { ensureLocalApi } from "../../localApi";
import { useRightPanelStore } from "../../rightPanelStore";
import { useQuietThreadVisibleTurnItems, useThreadHistory } from "../../state/entities";
import { filesystemEnvironment } from "../../state/filesystem";
import { useAtomCommand } from "../../state/use-atom-command";
import { Menu, MenuItem, MenuPopup } from "../ui/menu";
import { toastManager } from "../ui/toast";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import { THREAD_DETAILS_PANEL_ROW_CONTENT_CLASS } from "./threadDetailsPanelStyles";
import { deriveThreadOutputFiles, type ThreadOutputFile } from "./threadOutputFiles";

const OUTPUTS_OPEN_STORAGE_KEY = "t3code:thread-details:outputs-open";
const SUZUMIYA_FILES_URL = "https://file.suzumiya.dev/files";

export function ThreadOutputsSection(props: {
  environmentId: EnvironmentId;
  threadId: ThreadId;
  cwd: string;
  projectName: string;
}) {
  const gt = useGT();
  const threadRef = { environmentId: props.environmentId, threadId: props.threadId };
  const rows = useQuietThreadVisibleTurnItems(threadRef);
  const history = useThreadHistory(threadRef);
  const [open, setOpen] = useLocalStorage(OUTPUTS_OPEN_STORAGE_KEY, true, Schema.Boolean);
  const [menu, setMenu] = useState<{ file: ThreadOutputFile; x: number; y: number } | null>(null);
  const [uploading, setUploading] = useState<ReadonlySet<string>>(new Set());
  const upload = useAtomCommand(filesystemEnvironment.uploadOutput, { reportFailure: false });
  const files = deriveThreadOutputFiles(rows, props.cwd);
  const partial = history.hasMoreHistory || rows.some((row) => row.item.deferredWork !== undefined);

  const uploadFile = async (file: ThreadOutputFile) => {
    setUploading((current) => new Set(current).add(file.path));
    const result = await upload({
      environmentId: props.environmentId,
      input: { cwd: props.cwd, relativePath: file.path, projectName: props.projectName },
    });
    setUploading((current) => {
      const next = new Set(current);
      next.delete(file.path);
      return next;
    });
    if (result._tag === "Failure") {
      const error = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: gt("Could not upload {name}", { name: file.name }),
        ...(error instanceof Error ? { description: error.message } : {}),
      });
      return;
    }
    const folder = result.value.sharePath.slice(0, result.value.sharePath.lastIndexOf("/"));
    const folderUrl = `${SUZUMIYA_FILES_URL}/${folder.split("/").map(encodeURIComponent).join("/")}`;
    toastManager.add({
      type: "success",
      title: gt("Uploaded to Suzumiya File"),
      description: result.value.sharePath,
      actionProps: {
        children: gt("Open folder"),
        onClick: () => void ensureLocalApi().shell.openExternal(folderUrl),
      },
    });
  };

  return (
    <ThreadDetailsSection
      headingId="thread-details-outputs-heading"
      title={gt("Outputs")}
      expanded={open}
      onExpandedChange={setOpen}
      summary={files.length > 0 ? files.length : undefined}
    >
      {files.length === 0 ? (
        <p className="px-2.5 py-1.5 text-xs text-muted-foreground">
          {partial ? (
            <T>No output files in the loaded history.</T>
          ) : (
            <T>No output files from this thread yet.</T>
          )}
        </p>
      ) : (
        <ul
          aria-label={gt("Output files")}
          className="m-0 max-h-[13.5rem] list-none overflow-y-auto p-0"
        >
          {files.map((file) => (
            <li
              key={file.path}
              className="group/output relative flex items-center"
              onContextMenu={(event) => {
                event.preventDefault();
                // The card's own menu would open too.
                event.stopPropagation();
                setMenu({ file, x: event.clientX, y: event.clientY });
              }}
            >
              <button
                type="button"
                onClick={() => useRightPanelStore.getState().openFile(threadRef, file.path)}
                className={`flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-lg py-1.5 pe-8 ${THREAD_DETAILS_PANEL_ROW_CONTENT_CLASS} text-sm text-foreground/80 outline-none hover:bg-black/[0.035] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70 dark:hover:bg-white/[0.08]`}
              >
                <FileOutputIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 truncate">{file.name}</span>
                <span className="ms-auto shrink-0 text-2xs uppercase text-muted-foreground">
                  {file.extension}
                </span>
              </button>
              <Tooltip>
                <TooltipTrigger
                  delay={200}
                  render={
                    <button
                      type="button"
                      aria-label={gt("Upload {name} to Suzumiya File", { name: file.name })}
                      disabled={uploading.has(file.path)}
                      onClick={() => void uploadFile(file)}
                      className="absolute end-1 flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-0 outline-none hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70 disabled:cursor-wait disabled:opacity-60 group-hover/output:opacity-100 pointer-coarse:opacity-100"
                    />
                  }
                >
                  <CloudUploadIcon className="size-3.5" aria-hidden />
                </TooltipTrigger>
                <TooltipPopup>
                  <T>Upload to Suzumiya File</T>
                </TooltipPopup>
              </Tooltip>
            </li>
          ))}
        </ul>
      )}
      <Menu open={menu !== null} onOpenChange={(next) => !next && setMenu(null)}>
        <MenuPopup
          anchor={
            menu ? { getBoundingClientRect: () => new DOMRect(menu.x, menu.y, 0, 0) } : undefined
          }
          align="start"
          side="bottom"
        >
          <MenuItem
            disabled={menu !== null && uploading.has(menu.file.path)}
            onClick={() => {
              if (menu) void uploadFile(menu.file);
              setMenu(null);
            }}
          >
            <CloudUploadIcon aria-hidden />
            <T>Upload to Suzumiya File</T>
          </MenuItem>
          <MenuItem
            onClick={() => {
              if (menu) useRightPanelStore.getState().openFile(threadRef, menu.file.path);
              setMenu(null);
            }}
          >
            <FileOutputIcon aria-hidden />
            <T>Open</T>
          </MenuItem>
        </MenuPopup>
      </Menu>
    </ThreadDetailsSection>
  );
}
