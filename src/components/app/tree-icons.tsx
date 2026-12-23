import { cn } from "@/lib/utils";

/**
 * Docs tree icons: a solid folder (open while expanded) and a Markdown file,
 * in the neutral `tree-*` tokens.
 */
export function TreeFolderIcon({
  open = false,
  className,
}: {
  open?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={cn("size-4 shrink-0 text-tree-folder", className)}
    >
      {open ? (
        <>
          <path
            fill="currentColor"
            d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.1a1.5 1.5 0 0 1 1.06.44L8.2 3.5H12A1.5 1.5 0 0 1 13.5 5v1.5H5a1.5 1.5 0 0 0-1.38.92L1.5 12.5z"
          />
          <path
            fill="currentColor"
            fillOpacity="0.7"
            d="M3.9 8.1A1 1 0 0 1 4.84 7.5H15a.5.5 0 0 1 .46.7l-1.83 4.2a1 1 0 0 1-.92.6H2.1a.5.5 0 0 1-.46-.7z"
          />
        </>
      ) : (
        <path
          fill="currentColor"
          d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.1a1.5 1.5 0 0 1 1.06.44L8.2 3.5H13A1.5 1.5 0 0 1 14.5 5v6.5A1.5 1.5 0 0 1 13 13H3a1.5 1.5 0 0 1-1.5-1.5z"
        />
      )}
    </svg>
  );
}

export function TreeDocIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-4 shrink-0 text-tree-file", className)}
    >
      <path d="M1.5 11.5v-7l3 3.75 3-3.75v7" />
      <path d="M12 4.5v6.5M9.6 8.7 12 11.1l2.4-2.4" />
    </svg>
  );
}
