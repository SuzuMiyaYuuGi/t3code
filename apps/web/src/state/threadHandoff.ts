import { offersLinkedEnvironments } from "@t3tools/client-runtime/link-request";
import { createThreadHandoffEnvironmentAtoms } from "@t3tools/client-runtime/state/peerLinks";
import type { EnvironmentId } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";

import { createThreadDialog } from "../components/chat/threadOverlayRetention";
import { connectionAtomRuntime } from "../connection/runtime";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { environmentPresentations } from "./presentation";

export const threadHandoffEnvironment = createThreadHandoffEnvironmentAtoms(connectionAtomRuntime);

/** Whether `environmentId` offers links and this client may move its threads over one. */
export const canMoveThreadsAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.make(
    (get) =>
      offersLinkedEnvironments(
        get(environmentPresentations.serverConfigsAtom).get(environmentId),
      ) && get(threadHandoffEnvironment.start.permissionAtom(environmentId)),
  ).pipe(Atom.withLabel(`thread-handoff:available:${environmentId}`)),
);

export function readCanMoveThreads(environmentId: EnvironmentId): boolean {
  return appAtomRegistry.get(canMoveThreadsAtom(environmentId));
}

export function readCanCloneThreads(environmentId: EnvironmentId): boolean {
  const config = appAtomRegistry.get(environmentPresentations.serverConfigsAtom).get(environmentId);
  return (
    offersLinkedEnvironments(config) &&
    config?.environment.capabilities.threadClone === true &&
    appAtomRegistry.get(threadHandoffEnvironment.clone.permissionAtom(environmentId))
  );
}

export const threadCloneDialog = createThreadDialog("thread-clone:dialog-thread");
export const threadHandoffDialog = createThreadDialog("thread-handoff:dialog-thread");
export function openThreadCloneDialog(
  threadRef: Parameters<typeof threadCloneDialog.open>[0],
): void {
  const other = appAtomRegistry.get(threadHandoffDialog.atom);
  if (other) threadHandoffDialog.close(other);
  threadCloneDialog.open(threadRef);
}
export function openThreadHandoffDialog(
  threadRef: Parameters<typeof threadHandoffDialog.open>[0],
): void {
  const other = appAtomRegistry.get(threadCloneDialog.atom);
  if (other) threadCloneDialog.close(other);
  threadHandoffDialog.open(threadRef);
}

/** Failed moves this client closed, hidden until the environment clears them. */
export const dismissedThreadHandoffsAtom = Atom.make<ReadonlySet<string>>(new Set<string>()).pipe(
  Atom.keepAlive,
  Atom.withLabel("thread-handoff:dismissed"),
);
