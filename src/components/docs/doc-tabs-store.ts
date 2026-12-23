"use client";

import { useCallback, useSyncExternalStore } from "react";
import { openableTabIds } from "@/app/app/docs/actions";
import { DEVICE_KEYS } from "@/lib/device-data";

/**
 * Docs open as tabs on this device, kept per account (titles are personal,
 * so `forgetSignedInData` clears them). Every doc you open joins the strip
 * beside the one you came from; closing a tab is the only way out.
 */
export type DocTab = { id: string; title: string; folder?: boolean };

/** A safety net, not a limit anyone should meet: the oldest tab that isn't
 * open goes first once the strip passes it. */
const TABS_MAX = 100;
const EMPTY: DocTab[] = [];

const listeners = new Set<() => void>();
/** The account the strip on screen belongs to, so code that trashes a doc
 * can drop its tab without knowing who's signed in. */
let owner: string | undefined;
/** The doc opened last: the next one opens right after its tab. */
let lastOpened: string | undefined;
let cache: { key: string; raw: string | null; tabs: DocTab[] } | null = null;

function keyOf(userId: string) {
  return DEVICE_KEYS.docTabsPrefix + userId;
}

/**
 * Each account's strip as this page last wrote it. It's the source whenever
 * `localStorage` can't be used (blocked, or full on the last write), so tabs
 * keep opening, closing and moving for as long as the page lives.
 */
const memory = new Map<string, DocTab[]>();
/** Keys whose last write didn't reach `localStorage`. */
const unsaved = new Set<string>();

function parse(raw: string | null): DocTab[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? (parsed as DocTab[]).filter(
          (tab) => typeof tab?.id === "string" && typeof tab.title === "string",
        )
      : EMPTY;
  } catch {
    return EMPTY;
  }
}

function read(userId: string | undefined): DocTab[] {
  if (!userId) return EMPTY;
  const key = keyOf(userId);
  if (unsaved.has(key)) return memory.get(key) ?? EMPTY;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? EMPTY;
  }
  // Same text, same array: useSyncExternalStore needs a stable snapshot.
  if (cache?.key === key && cache.raw === raw) return cache.tabs;
  const tabs = parse(raw);
  cache = { key, raw, tabs };
  memory.set(key, tabs);
  return tabs;
}

function write(userId: string, tabs: DocTab[]) {
  const key = keyOf(userId);
  memory.set(key, tabs);
  try {
    window.localStorage.setItem(key, JSON.stringify(tabs));
    unsaved.delete(key);
  } catch {
    // Blocked or full: this page keeps the strip in memory instead.
    unsaved.add(key);
  }
  for (const listener of listeners) listener();
}

/** Forgets the in-memory strips too (sign-out); `forgetSignedInData`
 * clears the saved ones. */
export function forgetDocTabsMemory() {
  memory.clear();
  unsaved.clear();
  cache = null;
  owner = undefined;
  lastOpened = undefined;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another window of the app opening or closing tabs.
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(DEVICE_KEYS.docTabsPrefix)) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useDocTabs(userId: string | undefined): DocTab[] {
  owner = userId;
  return useSyncExternalStore(
    subscribe,
    useCallback(() => read(userId), [userId]),
    () => EMPTY,
  );
}

/** Adds the doc open now (right after the tab you came from) or refreshes
 * its title when it's already there. */
export function openDocTab(userId: string | undefined, tab: DocTab) {
  if (!userId) return;
  owner = userId;
  const after = lastOpened;
  lastOpened = tab.id;
  const tabs = read(userId);
  const at = tabs.findIndex((t) => t.id === tab.id);
  if (at >= 0) {
    const old = tabs[at];
    if (old.title === tab.title && !!old.folder === !!tab.folder) return;
    write(
      userId,
      tabs.map((t, i) => (i === at ? tab : t)),
    );
    return;
  }
  const from = after ? tabs.findIndex((t) => t.id === after) : -1;
  const next =
    from >= 0
      ? [...tabs.slice(0, from + 1), tab, ...tabs.slice(from + 1)]
      : [...tabs, tab];
  while (next.length > TABS_MAX) {
    const drop = next.findIndex((t) => t.id !== tab.id);
    next.splice(drop, 1);
  }
  write(userId, next);
}

/** Closes tabs by id; returns the strip left. */
export function closeDocTabs(userId: string | undefined, ids: string[]) {
  if (!userId) return EMPTY;
  const gone = new Set(ids);
  const tabs = read(userId);
  const next = tabs.filter((t) => !gone.has(t.id));
  if (next.length !== tabs.length) write(userId, next);
  return next;
}

/** Drops the tabs of docs that just went to Trash. */
export function forgetDocTabs(ids: string[]) {
  closeDocTabs(owner, ids);
}

/**
 * Asks the server which tabs still open and drops the rest: sub-docs that
 * went to Trash with a folder, docs trashed from another device or by the
 * assistant, shares taken back. Runs after a trash, once per page load and
 * whenever the window comes back into view.
 */
let pruning: Promise<void> | null = null;
let pruneAgain = false;

export function pruneDocTabs() {
  // A check already under way may have read the server before this call's
  // change (a trash), so ask for one more pass once it ends instead of
  // sharing its answer. Calls made meanwhile share that one extra pass.
  if (pruning) {
    pruneAgain = true;
    return pruning;
  }
  pruning = (async () => {
    do {
      pruneAgain = false;
      await prune();
    } while (pruneAgain);
  })().finally(() => {
    pruning = null;
  });
  return pruning;
}

async function prune() {
  const userId = owner;
  const tabs = read(userId);
  if (!userId || tabs.length === 0) return;
  let live: string[];
  try {
    live = await openableTabIds(tabs.map((tab) => tab.id));
  } catch {
    return; // Offline or signed out: keep the strip as it is.
  }
  const keep = new Set(live);
  closeDocTabs(
    userId,
    tabs.filter((tab) => !keep.has(tab.id)).map((tab) => tab.id),
  );
}

/** Runs a trash action and drops the doc's tab once it went. The action
 * may redirect away (trashing the doc that's open), which rejects with
 * Next's redirect error: that counts as gone too. */
export function trashWithTab<T>(ids: string[], trash: Promise<T>) {
  return trash.then(
    (result) => {
      if (result !== false) {
        forgetDocTabs(Array.isArray(result) ? (result as string[]) : ids);
        // Sub-docs went with it; their ids only the server knows.
        void pruneDocTabs();
      }
      return result;
    },
    (error: unknown) => {
      const digest = (error as { digest?: unknown } | null)?.digest;
      if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT")) {
        forgetDocTabs(ids);
        void pruneDocTabs();
      }
      throw error;
    },
  );
}

/** Moves a tab to `index` (drag to reorder). */
export function moveDocTab(
  userId: string | undefined,
  id: string,
  index: number,
) {
  if (!userId) return;
  const tabs = read(userId);
  const from = tabs.findIndex((t) => t.id === id);
  if (from < 0 || from === index) return;
  const next = [...tabs];
  const [tab] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(index, next.length)), 0, tab);
  write(userId, next);
}
