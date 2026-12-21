import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { defaultHandoffTarget } from "@t3tools/client-runtime/state/peerLinks";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ProjectId, ScopedThreadRef } from "@t3tools/contracts";
import { Link, useNavigate } from "@tanstack/react-router";
import { T, useGT, Var } from "gt-react";
import { useState } from "react";

import { useOwnerWindow } from "~/lib/ownerWindow";
import { useConnectedEnvironmentIds, useEnvironmentMachines } from "~/state/environments";
import { useEnvironmentQuery } from "~/state/query";
import {
  threadHandoffDialog,
  threadCloneDialog,
  threadHandoffEnvironment,
} from "~/state/threadHandoff";
import { useAtomCommand } from "~/state/use-atom-command";
import { linkedThreadRouteParams } from "../../linkedThreadSurface";
import { buildThreadRouteParams } from "../../threadRoutes";
import { DialogWindow } from "../DialogWindow";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Radio, RadioGroup } from "../ui/radio-group";
import { Spinner } from "../ui/spinner";
import { useHandoffProject } from "./useHandoffProject";
import { stackedThreadToast, toastManager } from "../ui/toast";

export function ThreadHandoffDialogHost() {
  const moveRequest = useAtomValue(threadHandoffDialog.atom);
  const cloneRequest = useAtomValue(threadCloneDialog.atom);
  const request = cloneRequest ?? moveRequest;
  if (request === null) return null;
  const cloning = cloneRequest !== null;
  const close = () =>
    cloning ? threadCloneDialog.close(request) : threadHandoffDialog.close(request);
  return (
    <DialogWindow key={`${cloning ? "clone" : "move"}:${request.id}`} onWindowClosed={close}>
      <ThreadHandoffDialog threadRef={request.threadRef} onClose={close} cloning={cloning} />
    </DialogWindow>
  );
}

function ThreadHandoffDialog({
  threadRef,
  onClose,
  cloning,
}: {
  readonly threadRef: ScopedThreadRef;
  readonly onClose: () => void;
  readonly cloning: boolean;
}) {
  const gt = useGT();
  const view = useOwnerWindow();
  const navigate = useNavigate();
  const connected = useConnectedEnvironmentIds();
  const machines = useEnvironmentMachines();
  const targets = useEnvironmentQuery(
    threadHandoffEnvironment.options({
      environmentId: threadRef.environmentId,
      input: { threadId: threadRef.threadId },
    }),
  );
  const start = useAtomCommand(threadHandoffEnvironment.start, { reportFailure: false });
  const clone = useAtomCommand(threadHandoffEnvironment.clone, { reportFailure: false });
  const [picked, setPicked] = useState<EnvironmentId | null>(null);
  const options = targets.data?.options ?? [];
  const chosen = defaultHandoffTarget(options, picked);
  const needsProject = chosen?.projectSelectionRequired === true;
  const project = useHandoffProject(
    threadRef,
    chosen?.environmentId,
    needsProject,
    false,
    chosen?.projectChoices,
  );

  const copy = (projectId?: ProjectId) => {
    if (chosen === undefined) return;
    onClose();
    const machine = chosen.label;
    const progress = toastManager.add({ type: "loading", title: gt`Cloning to ${{ machine }}…` });
    void clone({
      environmentId: threadRef.environmentId,
      input: {
        threadId: threadRef.threadId,
        environmentId: chosen.environmentId,
        ...(projectId === undefined ? {} : { projectId }),
      },
    }).then((result) => {
      if (result._tag === "Failure") {
        if (isAtomCommandInterrupted(result)) return toastManager.close(progress);
        const error = squashAtomCommandFailure(result);
        toastManager.update(
          progress,
          stackedThreadToast({
            type: "error",
            title: gt`Could not clone the thread to ${{ machine }}`,
            ...(error instanceof Error ? { description: error.message } : {}),
          }),
        );
        return;
      }
      const there = scopeThreadRef(result.value.environmentId, result.value.threadId);
      toastManager.update(progress, {
        type: "success",
        title: gt`Cloned to ${{ machine }}`,
        description: gt`The original thread stays here.`,
        actionProps: {
          children: gt`Open on ${{ machine }}`,
          onClick: () => {
            toastManager.close(progress);
            void (connected.includes(there.environmentId)
              ? navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(there) })
              : navigate({
                  to: "/linked/$viaEnvironmentId/$linkedEnvironmentId/$linkedThreadId",
                  params: linkedThreadRouteParams({
                    viaEnvironmentId: threadRef.environmentId,
                    ...there,
                  }),
                }));
          },
        },
      });
    });
  };

  // The move outlasts the dialog: the thread's own notice shows how it goes.
  const move = (projectId?: ProjectId) => {
    if (chosen === undefined) return;
    onClose();
    void start({
      environmentId: threadRef.environmentId,
      input: {
        threadId: threadRef.threadId,
        environmentId: chosen.environmentId,
        ...(projectId === undefined ? {} : { projectId }),
      },
    }).then((result) => {
      if (result._tag !== "Failure" || isAtomCommandInterrupted(result)) return;
      const error = squashAtomCommandFailure(result);
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Could not move the thread to ${{ machine: chosen.label }}`,
          ...(error instanceof Error ? { description: error.message } : {}),
        }),
      );
    });
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {cloning ? <T>Clone to another machine</T> : <T>Continue on another machine</T>}
          </DialogTitle>
          <DialogDescription>
            {cloning ? (
              <T>
                A copy starts there with its conversation and code, including unpushed commits and
                uncommitted changes. The original continues here.
              </T>
            ) : (
              <T>
                The thread moves with its conversation and its code, including commits you have not
                pushed and uncommitted changes. This copy becomes read-only.
              </T>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          {targets.data === null && targets.error === null ? (
            <p className="flex items-center gap-2 text-muted-foreground text-sm">
              <Spinner size="sm" />
              <T>Asking linked machines…</T>
            </p>
          ) : targets.data === null ? (
            <p role="alert" className="text-destructive text-sm">
              {targets.error}
            </p>
          ) : options.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {gt`This machine has no linked machines.`}{" "}
              <Link
                to="/settings/connections"
                className="underline"
                onClick={() => {
                  if (view !== window) void window.desktopBridge?.revealWindow();
                  onClose();
                }}
              >
                {gt`Link one in Settings`}
              </Link>
            </p>
          ) : (
            <RadioGroup
              aria-label={cloning ? gt`Machine to clone to` : gt`Machine to continue on`}
              value={chosen?.environmentId ?? ""}
              onValueChange={(value) => setPicked(value as EnvironmentId)}
            >
              {options.map((option) => (
                <label
                  key={option.environmentId}
                  className="flex items-start gap-2.5 text-sm has-data-disabled:text-muted-foreground"
                >
                  <Radio
                    className="mt-0.5"
                    value={option.environmentId}
                    disabled={option.reason !== null && !option.projectSelectionRequired}
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex min-w-0 items-center gap-1.5 font-medium">
                      <EnvironmentMachineIcon
                        kind={machines.get(option.environmentId) ?? "server"}
                        className="size-3.5 shrink-0"
                      />
                      <span className="truncate">
                        <Var>{option.label}</Var>
                      </span>
                    </span>
                    {option.reason === null ? null : (
                      <span className="text-muted-foreground text-xs">{option.reason}</span>
                    )}
                  </span>
                </label>
              ))}
            </RadioGroup>
          )}
          {project.picker}
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose}>
            <T>Cancel</T>
          </Button>
          <Button
            size="sm"
            onClick={() => {
              const send = cloning ? copy : move;
              if (project.clone) project.clone(send);
              else send(project.projectId);
            }}
            disabled={
              chosen === undefined || (needsProject && !project.projectId && !project.clone)
            }
          >
            {cloning
              ? project.clone
                ? gt`Add project and clone`
                : chosen === undefined
                  ? gt`Clone thread`
                  : gt`Clone to ${{ machine: chosen.label }}`
              : project.clone
                ? gt`Add project and move`
                : chosen === undefined
                  ? gt`Move thread`
                  : gt`Move to ${{ machine: chosen.label }}`}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
