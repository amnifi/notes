"use client";

import { DEVICE_KEYS } from "@/lib/device-data";

/** Notes and docs opened from the palette, newest first, on this device,
 * kept per account so someone else signing in here never sees them. */
const RECENT_PREFIX = DEVICE_KEYS.recentPrefix;
const RECENT_MAX = 6;
export type Recent = { kind: "note" | "doc"; id: string; title: string };

export function readRecent(userId: string | undefined): Recent[] {
  if (!userId) return [];
  try {
    const raw = window.localStorage.getItem(RECENT_PREFIX + userId);
    const list = raw ? (JSON.parse(raw) as Recent[]) : [];
    return Array.isArray(list) ? list.slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export function rememberRecent(userId: string | undefined, item: Recent) {
  if (!userId) return;
  try {
    const next = [
      item,
      ...readRecent(userId).filter(
        (r) => !(r.kind === item.kind && r.id === item.id),
      ),
    ].slice(0, RECENT_MAX);
    window.localStorage.setItem(RECENT_PREFIX + userId, JSON.stringify(next));
  } catch {}
}
