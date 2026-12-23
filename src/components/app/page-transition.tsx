"use client";

import { usePathname } from "next/navigation";
import { ViewTransition } from "react";

/** "/app/notes/abc" → "/app/notes": the section a page belongs to. */
function sectionOf(pathname: string) {
  const depth = pathname.startsWith("/app/v1/") ? 4 : 3;
  return pathname.split("/").slice(0, depth).join("/");
}

/**
 * Moving between sections (Home → Notes → Docs) lets the old page step back
 * and the new one rise into place (`.page` in globals.css). Keyed by section,
 * not path, so switching notes inside Notes keeps the list mounted, and a
 * refresh after a save never animates.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition
      key={sectionOf(usePathname())}
      enter="page"
      exit="page"
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
