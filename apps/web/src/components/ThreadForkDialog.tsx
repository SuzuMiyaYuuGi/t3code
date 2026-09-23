import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { ensureClientSettingsHydrated, getClientSettings } from "~/hooks/useSettings";
import { useAtomCommand } from "~/state/use-atom-command";
import {
  suggestForkBranchName,
  threadFork,
  useThreadForkDialogStore,
  type ThreadForkDialogRequest,
} from "~/state/threadFork";
import { buildThreadRouteParams } from "~/threadRoutes";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Radio, RadioGroup } from "./ui/radio-group";
import { Textarea } from "./ui/textarea";
import { toastManager } from "./ui/toast";

/**
 * Mounted once at the root. Opens through `openThreadForkDialog` from the
 * sidebar thread menu, the chat header menu, and per-message fork buttons.
 */
export function ThreadForkDialog() {
  const request = useThreadForkDialogStore((state) => state.request);
  const close = useThreadForkDialogStore((state) => state.close);
  if (!request) return null;
  return <ThreadForkDialogBody key={requestKey(request)} request={request} onClose={close} />;
}

function requestKey(request: ThreadForkDialogRequest): string {
  return `${request.threadRef.environmentId}:${request.threadRef.threadId}:${request.upToMessageId ?? "all"}:${request.editPrompt === undefined ? "fork" : "edit"}`;
}

function ThreadForkDialogBody({
  request,
  onClose,
}: {
  request: ThreadForkDialogRequest;
  onClose: () => void;
}) {
  const router = useRouter();
  const fork = useAtomCommand(threadFork, { reportFailure: false });
  const isClone = request.upToMessageId === null;
  const isEdit = request.editPrompt !== undefined;
  const [title, setTitle] = useState(`Fork of ${request.sourceTitle}`);
  const [prompt, setPrompt] = useState(request.editPrompt ?? "");
  const [workspace, setWorkspace] = useState<"same" | "worktree">("same");
  const [branch, setBranch] = useState(() =>
    suggestForkBranchName({ sourceBranch: request.sourceBranch, sourceTitle: request.sourceTitle }),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const promptField = promptRef.current;
      if (promptField) {
        promptField.focus();
        promptField.setSelectionRange(promptField.value.length, promptField.value.length);
        return;
      }
      titleRef.current?.focus();
      titleRef.current?.select();
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const trimmedBranch = branch.trim();
  const trimmedPrompt = prompt.trim();
  const canSubmit =
    !pending &&
    (workspace === "same" || trimmedBranch.length > 0) &&
    (!isEdit || trimmedPrompt.length > 0);

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    setPending(true);
    setError(null);
    let promptSuggestion: { enabled: boolean; instructions?: string } | undefined;
    if (isEdit) {
      // The edited prompt is a real turn, so it carries the same suggestion
      // preference the composer would send.
      await ensureClientSettingsHydrated();
      const settings = getClientSettings();
      const instructions = settings.promptSuggestionInstructions.trim();
      promptSuggestion = {
        enabled: settings.enablePromptSuggestion,
        ...(instructions ? { instructions } : {}),
      };
    }
    const result = await fork({
      environmentId: request.threadRef.environmentId,
      input: {
        sourceThreadId: request.threadRef.threadId,
        upToMessageId: request.upToMessageId,
        workspace:
          workspace === "same" ? { kind: "same" } : { kind: "worktree", branch: trimmedBranch },
        ...(title.trim() ? { title: title.trim() } : {}),
        ...(isEdit ? { prompt: trimmedPrompt } : {}),
        ...(promptSuggestion ? { promptSuggestion } : {}),
      },
    });
    setPending(false);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        const failure = squashAtomCommandFailure(result);
        setError(failure instanceof Error ? failure.message : "Could not fork this thread.");
      }
      return;
    }
    onClose();
    if (result.value.continuation === "transcript") {
      toastManager.add({
        type: "info",
        title: "Forked as a transcript",
        description:
          "This provider cannot resume the copied conversation, so the history is sent as context with your first message.",
      });
    }
    void router.navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams({
        environmentId: request.threadRef.environmentId,
        threadId: result.value.threadId,
      }),
    });
  }, [
    canSubmit,
    fork,
    isEdit,
    onClose,
    request,
    router,
    title,
    trimmedBranch,
    trimmedPrompt,
    workspace,
  ]);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogPopup className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit and fork" : isClone ? "Clone thread" : "Fork from here"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Start a new thread from just before this message and send your edited prompt there. The original thread stays as it is."
              : isClone
                ? "Start a new thread with this whole conversation. The agent keeps the context and the original thread stays as it is."
                : "Start a new thread that keeps the conversation up to this point. The original thread stays as it is."}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel className="space-y-4">
          {isEdit ? (
            <label className="grid gap-1.5">
              <span className="text-xs font-medium text-foreground">Prompt</span>
              <Textarea
                ref={promptRef}
                value={prompt}
                rows={6}
                className="max-h-72"
                onChange={(event) => setPrompt(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault();
                    void submit();
                  }
                }}
              />
            </label>
          ) : null}
          <label className="grid gap-1.5">
            <span className="text-xs font-medium text-foreground">Thread title</span>
            <Input
              ref={titleRef}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void submit();
                }
              }}
            />
          </label>
          <RadioGroup
            value={workspace}
            onValueChange={(value) => setWorkspace(value === "worktree" ? "worktree" : "same")}
          >
            <label className="flex items-start gap-2.5">
              <Radio value="same" className="mt-0.5" />
              <span className="grid gap-0.5">
                <span className="text-sm font-medium">Same workspace</span>
                <span className="text-muted-foreground text-xs">
                  Both threads edit the same files
                  {request.sourceBranch ? ` on ${request.sourceBranch}` : ""}.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2.5">
              <Radio value="worktree" className="mt-0.5" />
              <span className="grid gap-0.5">
                <span className="text-sm font-medium">New worktree</span>
                <span className="text-muted-foreground text-xs">
                  Branch off {request.sourceBranch ?? "the current commit"} so the two threads can
                  diverge.
                </span>
              </span>
            </label>
          </RadioGroup>
          {workspace === "worktree" ? (
            <label className="grid gap-1.5">
              <span className="text-xs font-medium text-foreground">Branch name</span>
              <Input
                value={branch}
                onChange={(event) => setBranch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void submit();
                  }
                }}
              />
            </label>
          ) : null}
          {error ? <p className="text-destructive text-xs">{error}</p> : null}
        </DialogPanel>
        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="button" size="sm" onClick={() => void submit()} disabled={!canSubmit}>
            {pending ? "Forking…" : isEdit ? "Fork and send" : isClone ? "Clone" : "Fork"}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
