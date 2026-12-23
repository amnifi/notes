"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { DEVICE_KEYS } from "@/lib/device-data";

const LAST_PAGE = DEVICE_KEYS.lastPage;
const RESUMED = "resumed";

/** An open note or doc, the pages worth coming back to. A page saved before
 * the move out of v1 still counts; its URL redirects. */
const resumable = /^\/app\/(?:v1\/)?(notes|docs)\/[^/]+$/;

/**
 * Remembers the note or doc open last (desktop), so the next launch can
 * pick up there, like Obsidian reopening its last file.
 */
export function LastPageTracker() {
  const pathname = usePathname();
  // A tab that starts on any page but Home has already "launched": going
  // Home from there later must stay Home. (A client-side visit to Home
  // keeps the first page's empty referrer, so that can't tell.)
  // biome-ignore lint/correctness/useExhaustiveDependencies: first page of the tab only
  useEffect(() => {
    if (pathname === "/app") return;
    try {
      window.sessionStorage.setItem(RESUMED, "1");
    } catch {}
  }, []);
  useEffect(() => {
    if (!resumable.test(pathname) || pathname.endsWith("/new")) return;
    try {
      window.localStorage.setItem(LAST_PAGE, pathname);
    } catch {}
  }, [pathname]);
  return null;
}

/**
 * On the first Home of a desktop launch (a new window or tab), go to the
 * page open last time. Later visits to Home in the same tab stay on Home.
 */
export function ResumeLastPage() {
  const router = useRouter();
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(RESUMED)) return;
      window.sessionStorage.setItem(RESUMED, "1");
      if (!window.matchMedia("(min-width: 48rem)").matches) return;
      // Following a link to Home (from another page) means "go Home".
      if (
        document.referrer &&
        new URL(document.referrer).origin === location.origin
      )
        return;
      const last = window.localStorage.getItem(LAST_PAGE);
      if (last && resumable.test(last)) router.replace(last);
    } catch {}
  }, [router]);
  return null;
}
