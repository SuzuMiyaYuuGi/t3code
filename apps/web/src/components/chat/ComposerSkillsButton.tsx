import type { ServerProviderSkill } from "@t3tools/contracts";
import { formatProviderSkillDisplayName } from "@t3tools/shared/inlineSkills";
import { T, useGT } from "gt-react";
import { BoxIcon } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";

import { cn } from "~/lib/utils";
import { searchProviderSkills } from "../../providerSkillSearch";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";

const GRID_COLUMNS = 2;

/** Arrow keys move through a two-column grid; the result stays inside the list. */
export function moveSkillGridIndex(index: number, key: string, count: number): number {
  if (count === 0) return -1;
  const step =
    key === "ArrowRight"
      ? 1
      : key === "ArrowLeft"
        ? -1
        : key === "ArrowDown"
          ? GRID_COLUMNS
          : key === "ArrowUp"
            ? -GRID_COLUMNS
            : 0;
  if (index < 0) return 0;
  const next = index + step;
  return next < 0 || next >= count ? index : next;
}

/**
 * Lists the skills the `$` menu offers in a searchable two-column grid. Choosing one hands it to
 * the composer, which inserts it the way the `$` menu does.
 */
export function ComposerSkillsButton(props: {
  readonly skills: ReadonlyArray<ServerProviderSkill>;
  readonly loading: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSelectSkill: (skill: ServerProviderSkill) => void;
}) {
  const gt = useGT();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const pickedRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const skills = open ? searchProviderSkills(props.skills, query) : [];
  const active = Math.min(activeIndex, skills.length - 1);

  const changeOpen = (next: boolean) => {
    if (next) {
      pickedRef.current = false;
      setQuery("");
      setActiveIndex(0);
    }
    setOpen(next);
    props.onOpenChange(next);
  };
  const pick = (skill: ServerProviderSkill) => {
    pickedRef.current = true;
    changeOpen(false);
    props.onSelectSkill(skill);
  };
  const moveTo = (index: number) => {
    setActiveIndex(index);
    listRef.current
      ?.querySelector(`[data-skill-index="${index}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };
  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      const skill = skills[active];
      if (skill) pick(skill);
      return;
    }
    // Left and right stay with the text cursor while there is text to move through.
    if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && query !== "") return;
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    moveTo(moveSkillGridIndex(active, event.key, skills.length));
  };

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onPointerDown={(event) => event.preventDefault()}
                  aria-label={gt`Browse skills`}
                />
              }
            />
          }
        >
          <BoxIcon />
        </TooltipTrigger>
        <TooltipPopup>
          <T>Browse skills</T>
        </TooltipPopup>
      </Tooltip>
      <PopoverPopup
        side="top"
        align="start"
        padding="compact"
        className="w-[min(36rem,calc(100vw-2rem))]"
        // A chosen skill moves focus to the editor; Escape returns it to this button.
        finalFocus={() => !pickedRef.current}
      >
        <div className="flex flex-col gap-2">
          <Input
            type="search"
            size="sm"
            autoFocus
            value={query}
            onValueChange={(value) => {
              setQuery(value);
              setActiveIndex(0);
            }}
            onKeyDown={onSearchKeyDown}
            placeholder={gt`Search skills`}
            aria-label={gt`Search skills`}
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={skills[active] ? `${listId}-${active}` : undefined}
          />
          {skills.length === 0 ? (
            <p className="px-1 py-6 text-center text-sm text-muted-foreground">
              {props.loading ? (
                <T>Searching workspace skills...</T>
              ) : props.skills.length === 0 ? (
                <T>No skills are available for this provider.</T>
              ) : (
                <T>No skills match your search.</T>
              )}
            </p>
          ) : (
            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label={gt`Skills`}
              className="grid max-h-[min(22rem,50vh)] grid-cols-2 gap-1 overflow-y-auto"
            >
              {skills.map((skill, index) => {
                const description = skill.shortDescription?.trim() || skill.description?.trim();
                return (
                  <div
                    key={skill.name}
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={index === active}
                    data-skill-index={index}
                    onPointerDown={(event) => event.preventDefault()}
                    onPointerMove={() => index !== active && setActiveIndex(index)}
                    onClick={() => pick(skill)}
                    className={cn(
                      "flex min-w-0 cursor-pointer flex-col gap-0.5 rounded-md px-2.5 py-2",
                      index === active && "bg-accent text-accent-foreground",
                    )}
                  >
                    <span className="truncate text-sm font-medium">
                      {formatProviderSkillDisplayName(skill)}
                    </span>
                    <span className="line-clamp-2 text-xs text-muted-foreground">
                      {description || gt`No description is available for this skill.`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
