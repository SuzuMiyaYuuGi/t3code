import type { ComponentProps, ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";

import { cn } from "../../lib/utils";

export function ThreadDetailsSection({
  headingId,
  title,
  actions,
  separated = true,
  showHeading = true,
  expanded,
  onExpandedChange,
  summary,
  children,
  ...props
}: Omit<ComponentProps<"section">, "className" | "style" | "title" | "aria-labelledby"> & {
  headingId: string;
  title: string;
  actions?: ReactNode;
  separated?: boolean;
  showHeading?: boolean;
  /** With `onExpandedChange`, the heading becomes a disclosure and `children` render only while expanded. */
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  /** Shown beside the heading, such as a count. */
  summary?: ReactNode;
}) {
  const collapsible = expanded !== undefined && onExpandedChange !== undefined;
  return (
    <section
      {...props}
      aria-labelledby={showHeading ? headingId : undefined}
      aria-label={showHeading ? undefined : title}
      // A row can still render nothing (a fresh draft quiets Git actions), so an empty section
      // collapses, and a divider only follows a section that has content.
      className={cn(
        "px-2 pt-2 pb-2.5 has-[>div:last-child:empty]:hidden",
        collapsible && !expanded && "pb-2",
        separated && "border-border/65 [section:not(:has(>div:last-child:empty))~&]:border-t",
      )}
    >
      <div
        className={cn(
          "flex min-h-8 min-w-0 items-center justify-between gap-2",
          collapsible ? "px-0.5" : "px-2.5",
          (!collapsible || expanded) && "mb-1",
          !showHeading && "hidden",
        )}
      >
        {collapsible ? (
          // The disclosure pattern: the button sits inside the heading, so it keeps its name.
          <h3 id={headingId} className="flex min-w-0 flex-1">
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => onExpandedChange(!expanded)}
              className="flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-2 text-left text-2xs font-medium text-muted-foreground outline-none select-none hover:text-foreground/80 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
            >
              <span className="min-w-0 truncate">{title}</span>
              {summary ? <span className="shrink-0 tabular-nums">{summary}</span> : null}
              <ChevronDownIcon
                aria-hidden
                className={cn(
                  "ms-auto size-3.5 shrink-0 transition-transform",
                  !expanded && "-rotate-90",
                )}
              />
            </button>
          </h3>
        ) : (
          <h3
            id={headingId}
            className="min-w-0 truncate text-2xs font-medium text-muted-foreground select-none"
          >
            {title}
          </h3>
        )}
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </div>
      {collapsible && !expanded ? null : children}
    </section>
  );
}
