/**
 * Machine picker above the sidebar search. Scopes the thread list, search and
 * project scope to one environment, and makes it the default target for new
 * threads and new projects. Only rendered while two or more machines are saved.
 */
import type { EnvironmentMachineKind } from "@t3tools/contracts";
import { MonitorIcon } from "lucide-react";
import { memo, useMemo } from "react";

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

function MachineRow({ option }: { option: SidebarEnvironmentScopeOption }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <EnvironmentMachineIcon kind={option.machine} className="size-4 shrink-0" />
      <span className="min-w-0 truncate">
        {option.label}
        {option.isPrimary ? <span className="text-muted-foreground"> (เครื่องนี้)</span> : null}
      </span>
      <span
        aria-label={option.isConnected ? "ออนไลน์" : "ออฟไลน์"}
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
  /** The scoped machine, or null for all machines. */
  environmentId: string | null;
  onEnvironmentChange: (environmentId: string | null) => void;
}) {
  const selected = options.find((option) => option.environmentId === environmentId) ?? null;
  const items = useMemo(
    () => [
      { value: ALL_MACHINES, label: "ทุกเครื่อง" },
      ...options.map((option) => ({ value: option.environmentId, label: option.label })),
    ],
    [options],
  );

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
        aria-label="เลือกเครื่อง"
        className="h-8 w-full min-w-0 justify-between px-2 font-medium text-sm"
      >
        {selected ? (
          <MachineRow option={selected} />
        ) : (
          <span className="flex min-w-0 items-center gap-2">
            <MonitorIcon className="size-4 shrink-0 text-[var(--sidebar-icon-color)]" />
            <span className="truncate">ทุกเครื่อง</span>
          </span>
        )}
      </SelectTrigger>
      <SelectPopup alignItemWithTrigger={false}>
        <SelectItem value={ALL_MACHINES}>
          <span className="flex items-center gap-2">
            <MonitorIcon className="size-4 shrink-0" />
            ทุกเครื่อง
          </span>
        </SelectItem>
        {options.map((option) => (
          <SelectItem key={option.environmentId} value={option.environmentId}>
            <MachineRow option={option} />
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
});
