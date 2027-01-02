"use client";

import { useSyncExternalStore } from "react";

let now: Date | null = null;
const listeners = new Set<() => void>();
let timer: number | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Share one minute timer across the greeting and note lists.
  timer ??= window.setInterval(() => {
    now = new Date();
    for (const l of listeners) l();
  }, 60_000);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.clearInterval(timer);
      timer = undefined;
    }
  };
}

/**
 * The browser's current time; null while rendering on the server and
 * hydrating. Days ("today", "tomorrow") depend on the viewer's time zone,
 * which only the browser knows.
 */
export function useNow() {
  return useSyncExternalStore(
    subscribe,
    () => {
      now ??= new Date();
      return now;
    },
    () => null,
  );
}
