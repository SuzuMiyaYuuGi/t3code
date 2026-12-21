import { Tooltip, TooltipTrigger, TooltipPopup } from "./ui/tooltip";
import type { ServerProvider } from "@t3tools/contracts";
import { useGT } from "gt-react";

export function compactUsageWindows(provider?: ServerProvider | null) {
  const limits = provider?.usageLimits;
  if (
    !provider ||
    (provider.driver !== "codex" && provider.driver !== "claudeAgent") ||
    !limits ||
    limits.needsUsageAccess ||
    limits.unavailable
  )
    return [];
  return (["session", "weekly"] as const).flatMap((kind) => {
    const window = limits.windows.find(
      (item) => item.kind === kind && !item.modelIds?.length && !item.providerIds?.length,
    );
    return window ? [window] : [];
  });
}

/** Compact account-wide usage from the provider's supported limits snapshot. */
export function SubscriptionUsage({
  provider,
}: {
  readonly provider?: ServerProvider | null | undefined;
}) {
  const gt = useGT();
  const windows = compactUsageWindows(provider);
  if (!windows.length || !provider?.usageLimits) return null;
  const limits = provider.usageLimits;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      {windows.map((window) => {
        const label = window.kind === "session" ? gt`Session used` : gt`Weekly used`;
        const percent = Math.round(window.usedPercent);
        return (
          <Tooltip key={window.id}>
            <TooltipTrigger
              render={<span tabIndex={0} className="inline-flex items-center gap-1" />}
            >
              <span>{label}</span>
              <span
                role="progressbar"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                className="h-1.5 w-10 overflow-hidden rounded-full bg-muted"
              >
                <span
                  className="block h-full rounded-full bg-foreground/60"
                  style={{ width: `${percent}%` }}
                />
              </span>
              <span>{percent}%</span>
            </TooltipTrigger>
            <TooltipPopup>{gt`Usage checked at ${{ time: limits.checkedAt }}`}</TooltipPopup>
          </Tooltip>
        );
      })}
    </span>
  );
}
