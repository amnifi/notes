/**
 * Revise (reminders, called revisions in the interface) is hidden while it
 * is on its way out: no nav, Home, Create, ⌘K, Settings, assistant or MCP
 * entry, no notifications, and `/app/reminders` goes Home. The data and the
 * code stay; grep this flag to remove the feature for good.
 */
export const REVISE_ENABLED = false;
