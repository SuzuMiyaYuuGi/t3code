import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { FlaskConicalIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";
import { Button } from "../ui/button";

/**
 * A Labs beta the dialog needs, still off on `environmentId`: what it does and a button that turns
 * it on there, so the user need not find the switch in Settings > Labs.
 */
export function LabsFeatureSetup(props: {
  readonly environmentId: EnvironmentId;
  readonly setting: "guestSharingEnabled";
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const update = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });
  const [state, setState] = useState<"idle" | "saving" | { readonly error: string }>("idle");
  const turnOn = async () => {
    setState("saving");
    const result = await update({
      environmentId: props.environmentId,
      input: { patch: { [props.setting]: true } },
    });
    if (result._tag === "Success") return;
    const error = squashAtomCommandFailure(result);
    setState({ error: error instanceof Error ? error.message : gt`Setting not saved` });
  };
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/40 p-3 text-sm">
      <div className="flex items-start gap-2">
        <FlaskConicalIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="flex min-w-0 flex-col gap-1">{props.children}</div>
      </div>
      <div className="flex items-center gap-2 pl-6">
        <Button size="sm" onClick={() => void turnOn()} disabled={state === "saving"}>
          {state === "saving" ? gt`Turning on…` : gt`Turn on here`}
        </Button>
      </div>
      {typeof state === "object" ? (
        <p role="alert" className="pl-6 text-destructive text-xs">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
