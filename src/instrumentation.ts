import { PHASE_PRODUCTION_BUILD } from "next/constants";

/**
 * Runs once per server start. The app server is long-running (a container,
 * or `next dev`), so it also sends due reminders; a build never does.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return;
  // Revise is hidden: no notifications that open a page that isn't there.
  const { REVISE_ENABLED } = await import("@/lib/features");
  if (!REVISE_ENABLED) return;
  const { startReminderScheduler } = await import("@/lib/reminder-scheduler");
  startReminderScheduler();
}
