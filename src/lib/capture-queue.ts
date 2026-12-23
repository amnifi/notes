"use client";

import { useSyncExternalStore } from "react";

/**
 * Quick notes written without a connection. They wait in this browser
 * (`localStorage`, so a reload or a closed tab keeps them) and are sent once
 * it is back online. Each keeps the id it was given here, and the server
 * ignores an id it already has, so a send that got through but lost its
 * reply can safely go again. Each also names the account that wrote it, and
 * only goes out while that account is signed in: a shared device never
 * hands one person's note to the next.
 */
export type QueuedCapture = {
  id: string;
  /** User id of the account that wrote it. */
  owner: string;
  text: string;
  at: string;
  /** Times the server turned it down (not counting lost connections). */
  failures?: number;
};

const KEY = "capture-queue";
/** The account signed in here when last online; set by `CaptureSync`. */
const OWNER_KEY = "capture-owner";
const listeners = new Set<() => void>();
let snapshot: QueuedCapture[] | null = null;
let sending = false;

function read(): QueuedCapture[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(items: QueuedCapture[]) {
  try {
    if (items.length) window.localStorage.setItem(KEY, JSON.stringify(items));
    else window.localStorage.removeItem(KEY);
  } catch {}
  snapshot = items;
  for (const listener of listeners) listener();
}

function owner() {
  try {
    return window.localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

/** Records who is signed in, so notes written offline can be theirs. */
export function setCaptureOwner(userId: string) {
  if (owner() === userId) return;
  try {
    window.localStorage.setItem(OWNER_KEY, userId);
  } catch {}
  snapshot = read();
  for (const listener of listeners) listener();
}

/**
 * Keeps a note for later under the id its first send used, so if that send
 * did land, the retry is ignored. False when it can't be stored (no
 * storage, or no known account).
 */
export function queueCapture(text: string, id: string) {
  const by = owner();
  if (!by) return false;
  const items = read().filter((item) => item.id !== id);
  const next = [
    ...items,
    { id, owner: by, text, at: new Date().toISOString() },
  ];
  write(next);
  return read().some((item) => item.id === id);
}

/** True for a failure that means "no connection", not "the server said no". */
export function isNetworkError(error: unknown) {
  return !navigator.onLine || error instanceof TypeError;
}

/**
 * Sends the waiting notes, oldest first, through `send`. A lost connection
 * stops the run (the rest wait for the next try); a note the server turns
 * down is skipped, kept, and tried again next time, so it never blocks the
 * ones after it. Nothing is ever dropped.
 */
export async function flushCaptures(
  send: (item: QueuedCapture) => Promise<void>,
) {
  const by = owner();
  if (sending || !navigator.onLine || !by) return 0;
  sending = true;
  let sent = 0;
  try {
    for (const item of read().filter((item) => item.owner === by)) {
      try {
        await send(item);
      } catch (error) {
        if (isNetworkError(error)) break;
        write(
          read().map((other) =>
            other.id === item.id
              ? { ...other, failures: (other.failures ?? 0) + 1 }
              : other,
          ),
        );
        continue;
      }
      write(read().filter((other) => other.id !== item.id));
      sent += 1;
    }
  } finally {
    sending = false;
  }
  return sent;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab sending or adding notes.
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) {
      snapshot = read();
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const empty: QueuedCapture[] = [];

/** The signed-in account's notes still waiting to be sent from here. */
export function useQueuedCaptures() {
  const items = useSyncExternalStore(
    subscribe,
    () => {
      snapshot ??= read();
      return snapshot;
    },
    () => empty,
  );
  const by = useSyncExternalStore(subscribe, owner, () => null);
  return items.filter((item) => item.owner === by);
}
