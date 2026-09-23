import { createEnvironmentRpcCommand } from "@t3tools/client-runtime/state/runtime";
import { type MessageId, type ScopedThreadRef, WS_METHODS } from "@t3tools/contracts";
import { create } from "zustand";

import { connectionAtomRuntime } from "../connection/runtime";

export const threadFork = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:threads:fork",
  tag: WS_METHODS.threadsFork,
});

export interface ThreadForkDialogRequest {
  readonly threadRef: ScopedThreadRef;
  /** `null` clones the whole thread. */
  readonly upToMessageId: MessageId | null;
  readonly sourceTitle: string;
  readonly sourceBranch: string | null;
  /**
   * Set when editing a sent prompt: the fork ends before that user message
   * and this text, once edited, becomes the new thread's first turn.
   */
  readonly editPrompt?: string;
}

interface ThreadForkDialogState {
  readonly request: ThreadForkDialogRequest | null;
  readonly open: (request: ThreadForkDialogRequest) => void;
  readonly close: () => void;
}

/** One dialog serves every entry point (sidebar menu, chat header, message actions). */
export const useThreadForkDialogStore = create<ThreadForkDialogState>((set) => ({
  request: null,
  open: (request) => set({ request }),
  close: () => set({ request: null }),
}));

export function openThreadForkDialog(request: ThreadForkDialogRequest): void {
  useThreadForkDialogStore.getState().open(request);
}

/** Default branch for a forked worktree: `fork/<source-branch-or-title>`. */
export function suggestForkBranchName(input: {
  readonly sourceBranch: string | null;
  readonly sourceTitle: string;
}): string {
  const base = (input.sourceBranch ?? input.sourceTitle)
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `fork/${base || "thread"}`;
}
