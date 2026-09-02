import {
  isProviderDriverKind,
  type ServerProvider,
  type ServerProviderUsage,
  type ServerProviderUsageWindow,
} from "@t3tools/contracts";

import { normalizeProviderAccentColor } from "../providerInstances";
import { ProviderInstanceIcon } from "./chat/ProviderInstanceIcon";
import { getDriverOption } from "./settings/providerDriverMeta";
import { RedactedSensitiveText } from "./settings/RedactedSensitiveText";
import { Popover, PopoverPopup, PopoverTrigger } from "./ui/popover";
import { Tooltip, TooltipPopup, TooltipTrigger } from "./ui/tooltip";

const WINDOW_LABELS = { session: "5h", weekly: "Weekly" } as const;
type UsageKind = keyof typeof WINDOW_LABELS;

/**
 * Remaining-quota color: full quota renders in the neutral foreground
 * ("white" in the dark theme), dropping to yellow at ≤30% remaining and
 * red at ≤15% remaining.
 */
export function usageColor(remainingPercent: number): string {
  if (remainingPercent <= 15) return "var(--color-red-500)";
  if (remainingPercent <= 30) return "var(--color-yellow-500)";
  return "var(--color-foreground)";
}

export const remainingPercent = (window: ServerProviderUsageWindow): number =>
  Math.max(0, Math.min(100, 100 - window.usedPercent));

export const providersWithSubscriptionUsage = (
  providers: ReadonlyArray<ServerProvider>,
): ReadonlyArray<ServerProvider> =>
  providers.filter((provider) => provider.usage?.session || provider.usage?.weekly);

function usageTooltipText(kind: UsageKind, window: ServerProviderUsageWindow): string {
  const left = `${Math.round(remainingPercent(window))}% left`;
  const resetTime = usageResetTime(window);
  if (!resetTime) return `${WINDOW_LABELS[kind]}: ${left}`;
  return `${WINDOW_LABELS[kind]}: ${left} · resets ${resetTime}`;
}

export function usageResetTime(window: ServerProviderUsageWindow): string | null {
  if (!window.resetsAt) return null;
  return new Date(window.resetsAt).toLocaleString(undefined, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Circular remaining-quota indicator (same geometry as ContextWindowMeter)
 * with a `s`/`w` letter in the middle.
 */
function SubscriptionUsageRing(props: { kind: UsageKind; window: ServerProviderUsageWindow }) {
  const remaining = remainingPercent(props.window);
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (remaining / 100) * circumference;
  const color = usageColor(remaining);
  const resetTime = usageResetTime(props.window);

  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={150}
        closeDelay={0}
        render={
          <button
            type="button"
            className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full border border-transparent text-muted-foreground outline-none transition-colors hover:bg-accent data-pressed:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
            aria-label={usageTooltipText(props.kind, props.window)}
          >
            <span className="relative inline-flex size-5.5 items-center justify-center">
              <svg
                viewBox="0 0 48 48"
                className="-rotate-90 absolute inset-0 size-full transform-gpu"
                aria-hidden="true"
              >
                <circle
                  cx="24"
                  cy="24"
                  r={radius}
                  fill="none"
                  stroke="color-mix(in oklab, var(--color-muted-foreground) 35%, transparent)"
                  strokeWidth="4"
                />
                <circle
                  cx="24"
                  cy="24"
                  r={radius}
                  fill="none"
                  stroke={color}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
                />
              </svg>
              <span className="relative mt-[-0.62px] text-[10px] font-semibold select-none leading-none text-muted-foreground">
                {props.kind === "session" ? "s" : "w"}
              </span>
            </span>
          </button>
        }
      />
      <PopoverPopup tooltipStyle side="top" align="end" className="w-64 max-w-none p-0">
        <div className="flex flex-col gap-2 p-3">
          <div className="flex items-center justify-between gap-3">
            <div className="font-medium text-muted-foreground text-xs">
              {WINDOW_LABELS[props.kind]} usage
            </div>
            <div className="text-[11px] tabular-nums text-muted-foreground/70">
              {Math.round(remaining)}% left
            </div>
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-muted/60"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(remaining)}
            aria-label={`${WINDOW_LABELS[props.kind]} quota remaining`}
          >
            <div
              className="h-full rounded-full transition-[width,background-color] duration-500 ease-out motion-reduce:transition-none"
              style={{ width: `${remaining}%`, backgroundColor: color }}
            />
          </div>
          {resetTime ? (
            <div className="text-[11px] leading-4 text-muted-foreground/60">Resets {resetTime}</div>
          ) : null}
        </div>
      </PopoverPopup>
    </Popover>
  );
}

/** Session + weekly rings for the title bar. Renders nothing without data. */
export function SubscriptionUsageRings(props: { usage: ServerProviderUsage | null | undefined }) {
  const { usage } = props;
  if (!usage || (usage.session === null && usage.weekly === null)) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      {usage.session ? <SubscriptionUsageRing kind="session" window={usage.session} /> : null}
      {usage.weekly ? <SubscriptionUsageRing kind="weekly" window={usage.weekly} /> : null}
    </span>
  );
}

function SubscriptionUsageBar(props: { kind: UsageKind; window: ServerProviderUsageWindow }) {
  const remaining = remainingPercent(props.window);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className="inline-flex min-w-0 flex-1 items-center gap-1.5">
            <span className="shrink-0">{WINDOW_LABELS[props.kind]}</span>
            <span
              className="h-1 min-w-8 flex-1 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(remaining)}
              aria-label={`${WINDOW_LABELS[props.kind]} quota remaining`}
            >
              <span
                className="block h-full rounded-full transition-[width,background-color] duration-500 ease-out motion-reduce:transition-none"
                style={{
                  width: `${remaining}%`,
                  backgroundColor: usageColor(remaining),
                }}
              />
            </span>
          </span>
        }
      />
      <TooltipPopup side="top">{usageTooltipText(props.kind, props.window)}</TooltipPopup>
    </Tooltip>
  );
}

/** `Session ───── | Weekly ─────` row for the provider settings card. */
export function SubscriptionUsageBars(props: { usage: ServerProviderUsage }) {
  const { usage } = props;
  if (usage.session === null && usage.weekly === null) return null;
  return (
    <div className="flex max-w-72 items-center gap-2 text-xs text-muted-foreground/80">
      {usage.session ? <SubscriptionUsageBar kind="session" window={usage.session} /> : null}
      {usage.session && usage.weekly ? (
        <span aria-hidden className="text-muted-foreground/40">
          |
        </span>
      ) : null}
      {usage.weekly ? <SubscriptionUsageBar kind="weekly" window={usage.weekly} /> : null}
    </div>
  );
}

/** Remaining quota rows embedded in an existing popover such as the context meter. */
export function SubscriptionUsagePopoverContent(props: { usage: ServerProviderUsage }) {
  const windows = (
    [
      ["session", props.usage.session],
      ["weekly", props.usage.weekly],
    ] as const
  ).filter((entry): entry is readonly [UsageKind, ServerProviderUsageWindow] => entry[1] !== null);
  if (windows.length === 0) return null;

  return (
    <div className="mt-1 flex flex-col gap-2 border-t border-border/70 pt-3">
      <div className="text-xs font-medium text-muted-foreground">Subscription remaining</div>
      {windows.map(([kind, window]) => {
        const remaining = remainingPercent(window);
        const resetTime = usageResetTime(window);
        return (
          <div key={kind} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3 text-[11px]">
              <span className="text-secondary-label">{WINDOW_LABELS[kind]}</span>
              <span className="font-medium text-secondary-label tabular-nums">
                {Math.round(remaining)}% left
              </span>
            </div>
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-muted/60"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(remaining)}
              aria-label={`${WINDOW_LABELS[kind]} quota remaining`}
            >
              <span
                className="block h-full rounded-full transition-[width,background-color] duration-500 ease-out motion-reduce:transition-none"
                style={{ width: `${remaining}%`, backgroundColor: usageColor(remaining) }}
              />
            </div>
            {resetTime ? (
              <span className="text-[11px] leading-4 text-secondary-label">Resets {resetTime}</span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function SubscriptionUsageCell(props: {
  readonly kind: UsageKind;
  readonly window: ServerProviderUsageWindow;
}) {
  const remaining = remainingPercent(props.window);
  const resetTime = usageResetTime(props.window);
  return (
    <div className="min-w-0 py-2 sm:px-3 sm:py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-medium text-muted-foreground sm:hidden">
          {WINDOW_LABELS[props.kind]}
        </span>
        <span className="text-sm font-medium text-foreground tabular-nums">
          {Math.round(remaining)}% left
        </span>
      </div>
      <div
        className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(remaining)}
        aria-label={`${WINDOW_LABELS[props.kind]} quota remaining`}
      >
        <span
          className="block h-full rounded-full transition-[width,background-color] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${remaining}%`, backgroundColor: usageColor(remaining) }}
        />
      </div>
      <span className="mt-1 block truncate text-[11px] text-muted-foreground">
        {resetTime ? `Resets ${resetTime}` : "Reset time unavailable"}
      </span>
    </div>
  );
}

/** All provider accounts that expose live subscription limits. */
export function SubscriptionUsageAccounts(props: {
  readonly providers: ReadonlyArray<ServerProvider>;
}) {
  const providers = providersWithSubscriptionUsage(props.providers);
  if (providers.length === 0) return null;

  return (
    <section aria-labelledby="subscription-remaining-heading" className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 id="subscription-remaining-heading" className="text-sm font-medium text-foreground">
          Subscription remaining
        </h2>
        <p className="text-xs text-muted-foreground">
          Live limits reported by each signed-in AI account. Unsupported windows are omitted.
        </p>
      </div>

      <div className="border-y border-border">
        <div className="hidden grid-cols-[minmax(12rem,1fr)_minmax(8rem,0.75fr)_minmax(8rem,0.75fr)] border-b border-border bg-muted/20 text-xs text-muted-foreground sm:grid">
          <span className="px-3 py-2">Account</span>
          <span className="px-3 py-2">5h</span>
          <span className="px-3 py-2">Weekly</span>
        </div>
        {providers.map((provider) => {
          const driverKind = isProviderDriverKind(provider.driver) ? provider.driver : null;
          const displayName =
            provider.displayName?.trim() ||
            (driverKind ? getDriverOption(driverKind)?.label : undefined) ||
            String(provider.driver);
          const accountLabel = provider.auth.email?.trim();
          const accountDetail =
            provider.auth.label?.trim() ||
            provider.auth.type?.trim() ||
            String(provider.instanceId);
          return (
            <div
              key={provider.instanceId}
              className="grid gap-x-3 border-b border-border/60 py-2 last:border-b-0 sm:grid-cols-[minmax(12rem,1fr)_minmax(8rem,0.75fr)_minmax(8rem,0.75fr)] sm:py-0"
            >
              <div className="flex min-w-0 items-center gap-2.5 py-2 sm:px-3 sm:py-3">
                {driverKind ? (
                  <ProviderInstanceIcon
                    driverKind={driverKind}
                    displayName={displayName}
                    accentColor={normalizeProviderAccentColor(provider.accentColor)}
                    showBadge={Boolean(provider.accentColor)}
                    className="size-5"
                    iconClassName="size-4 text-foreground/80"
                    indicatorBackground="var(--background)"
                  />
                ) : (
                  <span className="flex size-5 shrink-0 items-center justify-center text-[10px] font-semibold text-muted-foreground">
                    {displayName.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-foreground">{displayName}</div>
                  <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                    {accountLabel ? (
                      <RedactedSensitiveText
                        value={accountLabel}
                        ariaLabel={`Toggle ${displayName} account visibility`}
                        revealTooltip="Click to reveal account"
                        hideTooltip="Click to hide account"
                        className="truncate"
                      />
                    ) : (
                      <span className="truncate">{accountDetail}</span>
                    )}
                  </div>
                </div>
              </div>
              {provider.usage?.session ? (
                <SubscriptionUsageCell kind="session" window={provider.usage.session} />
              ) : (
                <span className="hidden sm:block" aria-hidden />
              )}
              {provider.usage?.weekly ? (
                <SubscriptionUsageCell kind="weekly" window={provider.usage.weekly} />
              ) : (
                <span className="hidden sm:block" aria-hidden />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
