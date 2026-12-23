import { cn } from "@/lib/utils";

/** The Amnifi Notes mark: a lowercase "n" in ivory with a gold dot,
 * on an ink tile. Drawn on the Amnifi 120 grid at 66% of a 32 tile; same
 * shape as `app/icon.svg`. Size it with `size-*`. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn("size-8 shrink-0", className)}
    >
      <rect width="32" height="32" rx="8" className="fill-mark" />
      <g transform="translate(5.44 5.44) scale(0.176)">
        <path
          d="M30 110V66a26 26 0 0 1 52 0v44"
          fill="none"
          strokeWidth="16"
          strokeLinecap="round"
          className="stroke-mark-glyph"
        />
        <circle cx="102" cy="24" r="11" className="fill-mark-dot" />
      </g>
    </svg>
  );
}

/** The lockup: the mark, then "amnifi" (regular, muted) and "notes" (bold) in
 * Bricolage Grotesque, the Amnifi wordmark face. */
export function Logo({
  className,
  tagline,
}: {
  className?: string;
  /** Second line under the wordmark, as the sidebar header shows. */
  tagline?: string;
}) {
  return (
    <span
      className={cn(
        "group/logo inline-flex min-w-0 items-center gap-2.5 select-none",
        className,
      )}
    >
      <LogoMark />
      <span className="min-w-0 leading-tight">
        <span
          translate="no"
          className="block truncate font-brand text-xl leading-none tracking-[-0.035em]"
        >
          <span className="font-normal text-muted-foreground">amnifi</span>{" "}
          <span className="font-bold text-foreground">notes</span>
        </span>
        {tagline ? (
          <span className="mt-1 block truncate text-xs font-semibold text-muted-foreground">
            {tagline}
          </span>
        ) : null}
      </span>
    </span>
  );
}
