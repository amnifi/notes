/**
 * The last page outside Settings and Admin, so their Back button returns
 * there in one step however many settings tabs were opened in between.
 * Kept in memory only: a reload (or a direct link into Settings) falls back
 * to Notes, and nothing personal is left in the browser.
 */
let lastAppPath: string | null = null;

export function rememberAppPath(path: string) {
  lastAppPath = path;
}

export function lastAppPathOr(fallback: string) {
  return lastAppPath ?? fallback;
}
