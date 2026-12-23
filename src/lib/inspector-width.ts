/** The docked Assistant inspector's width on desktop, dragged from its left
 * edge and kept per browser (a layout preference, not personal data). */
export const INSPECTOR_WIDTH_STORAGE_KEY = "inspector_width";
export const INSPECTOR_WIDTH_VAR = "--inspector-width";
export const INSPECTOR_WIDTH_DEFAULT = 340;
export const INSPECTOR_WIDTH_MIN = 280;
export const INSPECTOR_WIDTH_MAX = 520;

export function clampInspectorWidth(px: number) {
  return Math.round(
    Math.min(INSPECTOR_WIDTH_MAX, Math.max(INSPECTOR_WIDTH_MIN, px)),
  );
}

/** The saved width, or `null` for the default. */
export function readInspectorWidth(): number | null {
  try {
    const saved = Number.parseInt(
      localStorage.getItem(INSPECTOR_WIDTH_STORAGE_KEY) ?? "",
      10,
    );
    return Number.isFinite(saved) ? clampInspectorWidth(saved) : null;
  } catch {
    return null;
  }
}

/** Saves a width, or forgets it (`null`) to go back to the default. */
export function saveInspectorWidth(px: number | null) {
  try {
    if (px === null) localStorage.removeItem(INSPECTOR_WIDTH_STORAGE_KEY);
    else localStorage.setItem(INSPECTOR_WIDTH_STORAGE_KEY, String(px));
  } catch {
    // Storage blocked: the width lasts for this visit only.
  }
}
