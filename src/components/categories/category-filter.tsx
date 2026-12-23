"use client";

import { ChevronDownIcon, TagIcon } from "lucide-react";
import { useCallback, useEffect, useMemo } from "react";
import {
  clearPanelValue,
  setPanelValue,
  useSharedState,
} from "@/components/app/panel-store";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Category } from "@/lib/category";
import { cn } from "@/lib/utils";
import { CategoryDot } from "./category-picker";
import { useResolvedCategories } from "./category-store";

const ALL = "";

type Categorised = { categories?: Category[] };

/** Every category used by these items, once each, in first-seen order. */
function categoriesIn(items: Categorised[]) {
  const seen = new Map<string, Category>();
  for (const item of items) {
    for (const c of item.categories ?? []) {
      if (!seen.has(c.id)) seen.set(c.id, c);
    }
  }
  return [...seen.values()];
}

/**
 * A list's category filter: the categories its items use, the one picked,
 * and a test for each item. A pick that no item uses any more (deleted, or
 * its last item left it) counts as none, so the list never sticks empty
 * behind a hidden filter. With a `scope` ("notes") the pick is
 * shared with the library panel, which lists the options as well.
 */
export function useCategoryFilter(items: Categorised[], scope?: string) {
  const [picked, setPicked] = useSharedState<string | null>(
    scope && `${scope}:category`,
    null,
  );
  const used = useMemo(() => categoriesIn(items), [items]);
  const options = useResolvedCategories(used);
  const value = options.some((c) => c.id === picked) ? picked : null;
  useEffect(() => {
    if (!scope) return;
    const key = `${scope}:categories`;
    setPanelValue(
      key,
      options.map(({ id, name, color }) => ({ id, name, color })),
    );
    return () => clearPanelValue(key);
  }, [scope, options]);
  const matches = useCallback(
    (item: Categorised) =>
      !value || (item.categories ?? []).some((c) => c.id === value),
    [value],
  );
  return { options, value, onChange: setPicked, matches };
}

/**
 * Narrows a list to one category. Hidden while nothing in the list has a
 * category.
 */
export function CategoryFilter({
  options,
  value,
  onChange,
  className,
}: {
  /** From `useCategoryFilter`. */
  options: Category[];
  value: string | null;
  onChange: (next: string | null) => void;
  className?: string;
}) {
  if (!options.length) return null;
  const current = options.find((c) => c.id === value) ?? null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={
              current ? `Category: ${current.name}` : "Filter by category"
            }
            className={cn(
              "flex h-10 min-w-0 shrink-0 items-center gap-1.5 rounded-full border bg-background px-3 text-xs font-bold text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 data-popup-open:bg-muted md:h-9",
              current &&
                "border-primary/30 bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary",
              className,
            )}
          />
        }
      >
        {current ? (
          <CategoryDot color={current.color} />
        ) : (
          <TagIcon aria-hidden="true" className="size-3.5" />
        )}
        <span className="max-w-28 truncate">
          {current ? current.name : "All"}
        </span>
        <ChevronDownIcon aria-hidden="true" className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 rounded-[9px] p-1.5">
        <DropdownMenuRadioGroup
          value={current?.id ?? ALL}
          onValueChange={(next) => onChange(next === ALL ? null : next)}
        >
          <DropdownMenuRadioItem value={ALL}>
            All categories
          </DropdownMenuRadioItem>
          {options.map((c) => (
            <DropdownMenuRadioItem key={c.id} value={c.id}>
              <CategoryDot color={c.color} />
              <span className="truncate">{c.name}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
