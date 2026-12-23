import type { LucideIcon } from "lucide-react";
import { hueClass, type NavHue } from "@/components/app/nav-config";
import { cn } from "@/lib/utils";

/** Title block that opens every app page (airy): eyebrow, a big bold h1,
 * lede, right-side actions. With `icon`, the section's glyph sits bare
 * beside the title in its section colour (`hue`). */
export function PageHeader({
  eyebrow,
  icon: Icon,
  hue = "primary",
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: React.ReactNode;
  icon?: LucideIcon;
  hue?: NavHue;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex animate-rise flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        hueClass[hue],
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        {eyebrow}
        <h1 className="flex items-center gap-2.5 text-[1.75rem]/tight font-bold tracking-tight">
          {Icon ? (
            <Icon
              aria-hidden="true"
              strokeWidth={2.2}
              className="size-6.5 shrink-0 text-hue"
            />
          ) : null}
          <span className="min-w-0">{title}</span>
        </h1>
        {description ? (
          <p className="max-w-xl text-[0.9375rem]/relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
