/**
 * Content that makes the browser fetch something from another site as soon
 * as it's shown. The assistant reads pages other people wrote, and a hidden
 * instruction there could have it put what it knows of the user into such an
 * address, which sends it off without a click. So its replies load nothing
 * from outside, and what it writes into a page waits for the user's OK when
 * it would. Shared by the browser and the server.
 */

/** A file this app serves itself. */
export function isAppFile(src: unknown): src is string {
  return (
    typeof src === "string" &&
    /^\/api\/files\/[\w./%-]+$/.test(src) &&
    !src.includes("..")
  );
}

/**
 * Whether a Mermaid diagram could load something: image nodes, HTML labels
 * with media, styles with `url()`, or settings that bring their own styles.
 * A backslash other than a line break is refused too, since it can spell
 * any of these out of sight.
 */
export function diagramLoadsOutside(chart: string): boolean {
  return /%%\s*\{|\bimg\s*["']?\s*:|<\s*(?:img|image|picture|source|svg|video|audio|iframe|object|embed|link|style)\b|url\s*\(|@import|\bconfig\s*["']?\s*:|\\(?!n)/i.test(
    chart,
  );
}

const MEDIA_TAG =
  /<\s*(?:img|image|picture|source|svg|video|audio|iframe|object|embed|link|style)\b|\b(?:style|background|poster|srcset)\s*=/i;
/** `![alt](address)`, with or without `<...>` around the address. */
const IMAGE = /!\[[^\]]*\]\(\s*<?([^\s)>]*)/g;
/** `![alt][label]`: the address is somewhere else, so it counts as outside. */
const IMAGE_BY_LABEL = /!\[[^\]]*\]\s*\[/;
const MERMAID = /(?:```|~~~)\s*mermaid([\s\S]*?)(?:```|~~~|$)/gi;

/** Whether Markdown for the editor would load something from outside. */
export function markdownLoadsOutside(markdown: string): boolean {
  if (MEDIA_TAG.test(markdown) || IMAGE_BY_LABEL.test(markdown)) return true;
  for (const [, src] of markdown.matchAll(IMAGE)) {
    if (!isAppFile(src)) return true;
  }
  for (const [, chart] of markdown.matchAll(MERMAID)) {
    if (diagramLoadsOutside(chart)) return true;
  }
  return false;
}

/** The same for a tool call's input, wherever in it the text sits. */
export function inputLoadsOutside(input: unknown): boolean {
  if (typeof input === "string") return markdownLoadsOutside(input);
  if (Array.isArray(input)) return input.some(inputLoadsOutside);
  if (input && typeof input === "object") {
    return Object.values(input).some(inputLoadsOutside);
  }
  return false;
}
