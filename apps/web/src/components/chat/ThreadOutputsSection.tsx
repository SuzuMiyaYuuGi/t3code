import type { EnvironmentId, ProjectThreadOutputFile, ThreadId } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";
import { CloudUploadIcon, FileOutputIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useStableCallback } from "../../hooks/useStableCallback";
import { useSuzumiyaUpload } from "../../hooks/useSuzumiyaUpload";
import { useRightPanelStore } from "../../rightPanelStore";
import { useQuietThreadVisibleTurnItems } from "../../state/entities";
import { filesystemEnvironment } from "../../state/filesystem";
import { useAtomCommand } from "../../state/use-atom-command";
import { Menu, MenuItem, MenuPopup } from "../ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import { THREAD_DETAILS_PANEL_ROW_CONTENT_CLASS } from "./threadDetailsPanelStyles";

const OUTPUTS_OPEN_STORAGE_KEY = "t3code:thread-details:outputs-open";
// Coalesces the item bursts of a running turn into one listing.
const REFRESH_DELAY_MS = 1500;

type ThreadOutputFile = ProjectThreadOutputFile;

export function ThreadOutputsSection(props: {
  environmentId: EnvironmentId;
  threadId: ThreadId;
  cwd: string;
  projectName: string;
}) {
  const gt = useGT();
  const threadRef = { environmentId: props.environmentId, threadId: props.threadId };
  const rows = useQuietThreadVisibleTurnItems(threadRef);
  const [open, setOpen] = useLocalStorage(OUTPUTS_OPEN_STORAGE_KEY, true, Schema.Boolean);
  const [menu, setMenu] = useState<{ file: ThreadOutputFile; x: number; y: number } | null>(null);
  // The server reads the whole thread history; loaded rows only tell when to ask again.
  const [listing, setListing] = useState<{
    key: string;
    files: ReadonlyArray<ThreadOutputFile>;
  } | null>(null);
  const listOutputs = useAtomCommand(filesystemEnvironment.listThreadOutputs, {
    reportFailure: false,
  });
  const { upload, uploading } = useSuzumiyaUpload(props);
  const listingKey = `${props.environmentId}:${props.threadId}:${props.cwd}`;
  const lastRow = rows.at(-1);
  const historyVersion = `${rows.length}:${lastRow?.item.id ?? ""}:${lastRow?.item.status ?? ""}`;
  const files = listing?.key === listingKey ? listing.files : [];

  const refresh = useStableCallback(async (key: string) => {
    const result = await listOutputs({
      environmentId: props.environmentId,
      input: { cwd: props.cwd, threadId: props.threadId },
    });
    if (result._tag === "Success") setListing({ key, files: result.value.files });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a debounce timer re-reads the server's listing while the section is open and the thread's history grows
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => void refresh(listingKey), REFRESH_DELAY_MS);
    return () => clearTimeout(timer);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- historyVersion is the re-read trigger
  }, [open, listingKey, historyVersion, refresh]);

  const uploadFile = (file: ThreadOutputFile) => void upload(file.path);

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
          <T>No documents, slides or pages from this thread yet.</T>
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
                      onClick={() => uploadFile(file)}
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
              if (menu) uploadFile(menu.file);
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
