import type { EnvironmentMachineKind } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { MonitorIcon } from "lucide-react";
import { memo } from "react";

import { cn } from "~/lib/utils";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { Select, SelectItem, SelectPopup, SelectTrigger } from "../ui/select";

const ALL_MACHINES = "all";

export interface SidebarEnvironmentScopeOption {
  readonly environmentId: string;
  readonly label: string;
  readonly machine: EnvironmentMachineKind;
  readonly isConnected: boolean;
  readonly isPrimary: boolean;
}

function MachineRow({
  option,
  thisMachine,
}: {
  option: SidebarEnvironmentScopeOption;
  thisMachine: string;
}) {
  const gt = useGT();
  return (
    <span className="flex min-w-0 items-center gap-2">
      <EnvironmentMachineIcon kind={option.machine} className="size-4 shrink-0" />
      <span className="min-w-0 truncate">
        {option.label}
        {option.isPrimary ? <span className="text-muted-foreground"> ({thisMachine})</span> : null}
      </span>
      <span
        aria-label={option.isConnected ? gt`Connected` : gt`Offline`}
        className={cn(
          "ml-auto size-1.5 shrink-0 rounded-full",
          option.isConnected ? "bg-success" : "bg-muted-foreground/40",
        )}
      />
    </span>
  );
}

export const SidebarEnvironmentScope = memo(function SidebarEnvironmentScope({
  options,
  environmentId,
  onEnvironmentChange,
}: {
  options: readonly SidebarEnvironmentScopeOption[];
  environmentId: string | null;
  onEnvironmentChange: (environmentId: string | null) => void;
}) {
  const gt = useGT();
  const selected = options.find((option) => option.environmentId === environmentId) ?? null;
  const items = [
    { value: ALL_MACHINES, label: gt`All environments` },
    ...options.map((option) => ({ value: option.environmentId, label: option.label })),
  ];
  const thisMachine = gt`This machine`;

  return (
    <Select
      modal={false}
      items={items}
      value={environmentId ?? ALL_MACHINES}
      onValueChange={(value) =>
        onEnvironmentChange(value === ALL_MACHINES || value == null ? null : String(value))
      }
    >
      <SelectTrigger
        variant="ghost"
        size="sm"
        aria-label={gt`Choose machine…`}
        className="h-8 w-full min-w-0 justify-between"
      >
        {selected ? (
          <MachineRow option={selected} thisMachine={thisMachine} />
        ) : (
          <span className="flex min-w-0 items-center gap-2">
            <MonitorIcon className="size-4 shrink-0 text-(--sidebar-icon-color)" />
            <span className="truncate">{gt`All environments`}</span>
          </span>
        )}
      </SelectTrigger>
      <SelectPopup alignItemWithTrigger={false}>
        <SelectItem value={ALL_MACHINES}>
          <span className="flex items-center gap-2">
            <MonitorIcon className="size-4 shrink-0" />
            {gt`All environments`}
          </span>
        </SelectItem>
        {options.map((option) => (
          <SelectItem key={option.environmentId} value={option.environmentId}>
            <MachineRow option={option} thisMachine={thisMachine} />
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
});
