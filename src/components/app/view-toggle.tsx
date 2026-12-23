"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { LayoutGridIcon, ListIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

export type ViewMode = "list" | "grid";

const listeners = new Set<() => void>();
const storageKey = (key: string) => `view:${key}`;

function readView(key: string, fallback: ViewMode): ViewMode {
  try {
    const value = localStorage.getItem(storageKey(key));
    return value === "list" || value === "grid" ? value : fallback;
  } catch {
    return fallback;
  }
}

function writeView(key: string, view: ViewMode) {
  try {
    localStorage.setItem(storageKey(key), view);
  } catch {
    // Private mode or blocked storage: the choice lasts until reload.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** List or cards for one section, remembered per section on this device. */
export function useViewMode(key: string, fallback: ViewMode = "list") {
  const view = useSyncExternalStore(
    subscribe,
    () => readView(key, fallback),
    () => fallback,
  );
  return [view, (next: ViewMode) => writeView(key, next)] as const;
}

/**
 * A section's items as a list or a card grid. Children style themselves
 * with `group-data-[view=grid]/view:*`, so one markup serves both and
 * switching never remounts rows (focus and menus stay put).
 */
export function AdaptiveView({
  storageKey: key,
  defaultView = "list",
  label,
  children,
  className,
}: {
  storageKey: string;
  defaultView?: ViewMode;
  /** Text beside the switch, e.g. "12 docs". */
  label?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const [view, setView] = useViewMode(key, defaultView);
  return (
    <div
      data-view={view}
      className={cn("group/view flex flex-col gap-3", className)}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-muted-foreground">{label}</p>
        <ViewSwitch view={view} onChange={setView} />
      </div>
      {children}
    </div>
  );
}

const options = [
  { value: "list", label: "List", icon: ListIcon },
  { value: "grid", label: "Cards", icon: LayoutGridIcon },
] as const;

/** Two-way switch between list and cards, with a sliding thumb. */
export function ViewSwitch({
  view,
  onChange,
}: {
  view: ViewMode;
  onChange: (view: ViewMode) => void;
}) {
  return (
    <RadioGroup
      value={view}
      onValueChange={(next) => onChange(next as ViewMode)}
      aria-label="Show as"
      className="relative flex h-10 shrink-0 items-center rounded-full border bg-background p-0.5 md:h-9"
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-0.5 left-0.5 h-[calc(100%-4px)] w-10 rounded-full bg-primary transition-transform duration-(--motion-base) ease-spring",
          view === "grid" && "translate-x-10",
        )}
      />
      {options.map((option) => {
        const active = view === option.value;
        return (
          <Radio.Root
            key={option.value}
            value={option.value}
            nativeButton
            render={<button type="button" />}
            aria-label={option.label}
            title={option.label}
            className={cn(
              "relative grid h-full w-10 place-items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/40 [&_svg]:size-4",
              active
                ? "text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <option.icon aria-hidden="true" className="relative" />
          </Radio.Root>
        );
      })}
    </RadioGroup>
  );
}
