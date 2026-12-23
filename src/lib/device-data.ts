import { queueCapture } from "@/lib/capture-queue";

/**
 * What this browser keeps about the signed-in account, by `localStorage`
 * key. Preferences (theme, date format, view modes, panel width, assistant
 * model and inspector width, `inspector_width`) are not personal and stay.
 */
export const DEVICE_KEYS = {
  /** Unsent Quick note text (Markdown) left from before the Create sheet
   * added reminders instead. `queueCaptureDraft` sends it on as a note. */
  captureDraft: "capture-draft",
  /** The note or doc open last, reopened on the next desktop launch. */
  lastPage: "last-page",
  /** The assistant chat open last. */
  lastChat: "assistant-chat",
  /** Docs open as tabs, one strip per account (`doc-tabs-store.ts`). */
  docTabsPrefix: "doc-tabs:",
  /** Notes and docs opened from ⌘K, one list per account. */
  recentPrefix: "palette-recent:",
  /** Picks, revealed answers and timers of an open assistant quiz, one
   * entry per question card. */
  quizPrefix: "assistant-quiz:",
  /** The ⌘K list from before it was kept per account. */
  legacyRecent: "palette-recent",
} as const;

/**
 * Called when nobody is signed in any more (sign-out, or the login page
 * showing after a session ended): forgets everything personal so the next
 * person on this browser starts clean. An unsent Quick note isn't thrown
 * away: it joins the offline queue, which belongs to the account that wrote
 * it and is only sent once that account is back.
 */
export function forgetSignedInData() {
  try {
    const store = window.localStorage;
    queueCaptureDraft();
    // Gone even when it couldn't be queued: the next person mustn't see it.
    store.removeItem(DEVICE_KEYS.captureDraft);
    store.removeItem(DEVICE_KEYS.lastPage);
    store.removeItem(DEVICE_KEYS.lastChat);
    store.removeItem(DEVICE_KEYS.legacyRecent);
    for (const key of Object.keys(store)) {
      if (
        key.startsWith(DEVICE_KEYS.recentPrefix) ||
        key.startsWith(DEVICE_KEYS.docTabsPrefix) ||
        key.startsWith(DEVICE_KEYS.quizPrefix)
      ) {
        store.removeItem(key);
      }
    }
  } catch {
    // Storage blocked: there is nothing kept to forget.
  }
}

/**
 * Moves an unsent Quick note into the offline queue, which saves it as a
 * note for its account. The composer is gone, so this runs on every app
 * load (and on sign-out); the draft stays put if it can't be queued yet.
 */
export function queueCaptureDraft() {
  try {
    const store = window.localStorage;
    const draft = store.getItem(DEVICE_KEYS.captureDraft)?.trim();
    if (draft && !queueCapture(draft, crypto.randomUUID())) return;
    store.removeItem(DEVICE_KEYS.captureDraft);
  } catch {
    // Storage blocked: no draft to move.
  }
}
