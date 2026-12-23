// Obsidian syntax shared by the editor (browser) and the server.

import { parse } from "yaml";

/**
 * Obsidian's `#tag`: letters, digits, `_`, `-` and `/` for nesting, with at
 * least one non-digit, after the start of a line or a space.
 */
export const TAG_PATTERN =
  /(^|[\s(])#([\p{L}\p{N}_/-]*[\p{L}_/-][\p{L}\p{N}_/-]*)/gu;

/** A block id, ` ^abc-1`, at the very end of a paragraph or list item. */
export const BLOCK_ID_PATTERN = /(?:^|\s)\^([A-Za-z0-9-]+)$/;

/** `tags:` from front matter: a YAML list (flow or block) or one string. */
function frontmatterTags(yaml: string) {
  if (!/^tags\s*:/m.test(yaml)) return [];
  let data: unknown;
  try {
    data = parse(yaml);
  } catch {
    return [];
  }
  const raw =
    data && typeof data === "object" ? (data as { tags?: unknown }).tags : null;
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(/[,\s]+/)
      : [];
  return list
    .filter((tag) => typeof tag === "string" || typeof tag === "number")
    .map((tag) => String(tag).trim().replace(/^#/, "").toLowerCase())
    .filter(Boolean);
}

/** Every distinct tag in a Markdown body, lower-cased, inline and front matter. */
export function tagsIn(markdown: string) {
  const tags = new Set<string>();
  // Code can't hold tags.
  const prose = markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`\n]*`/g, "")
    .replace(/%%[\s\S]*?%%/g, "");
  const front = /^---[ \t]*\n([\s\S]*?)\n?---[ \t]*(?:\n|$)/.exec(prose);
  for (const tag of frontmatterTags(front?.[1] ?? "")) tags.add(tag);
  const body = front ? prose.slice(front[0].length) : prose;
  for (const match of body.matchAll(TAG_PATTERN)) {
    tags.add(match[2].toLowerCase());
  }
  return [...tags];
}

/** Markdown with code taken out, where links and tags can't live. */
function prose(markdown: string) {
  return markdown.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
}

/** Lower-cased titles every `[[link]]` and `![[embed]]` in the body points at. */
export function linkTargetsIn(markdown: string) {
  const targets = new Set<string>();
  for (const match of prose(markdown).matchAll(/\[\[([^\]|#\n]+)/g)) {
    targets.add(match[1].trim().toLowerCase());
  }
  return targets;
}

/**
 * The part of a doc an embed or link points at: `Heading` takes that section
 * down to the next heading as big, `^id` the paragraph ending in that id.
 */
export function sectionOf(markdown: string, anchor: string | null) {
  if (!anchor) return markdown;
  const lines = markdown.split("\n");
  if (anchor.startsWith("^")) {
    const id = anchor.slice(1);
    const at = lines.findIndex((line) =>
      new RegExp(`(?:^|\\s)\\^${id.replace(/[^\w-]/g, "")}\\s*$`).test(line),
    );
    if (at < 0) return null;
    let start = at;
    while (start > 0 && lines[start - 1].trim() !== "") start--;
    return lines
      .slice(start, at + 1)
      .join("\n")
      .replace(/\s\^[\w-]+\s*$/, "");
  }
  const want = anchor.trim().toLowerCase();
  let fence = false;
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*```/.test(lines[i])) fence = !fence;
    if (fence) continue;
    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(lines[i]);
    if (!heading) continue;
    if (start >= 0 && heading[1].length <= level) {
      return lines.slice(start, i).join("\n").trimEnd();
    }
    if (start < 0 && heading[2].toLowerCase() === want) {
      start = i;
      level = heading[1].length;
    }
  }
  return start >= 0 ? lines.slice(start).join("\n").trimEnd() : null;
}
