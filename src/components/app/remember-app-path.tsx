"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { isSettingsArea } from "@/components/app/nav-config";
import { rememberAppPath } from "@/lib/last-app-path";

/**
 * Remembers the page you're on, query included (a search keeps its terms),
 * so Settings' Back button returns there. Reads the search params, so the
 * layout renders it inside `<Suspense>`.
 */
export function RememberAppPath() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    if (!isSettingsArea(pathname)) {
      rememberAppPath(search ? `${pathname}?${search}` : pathname);
    }
  }, [pathname, search]);
  return null;
}
