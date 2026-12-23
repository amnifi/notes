/** A code fence's info string, e.g. `ts title="regions.ts"`. */
export type FenceInfo = {
  /** The first word: what goes to the highlighter and the picker. */
  language: string;
  /** Everything after it, kept as written so Markdown round-trips. */
  meta: string;
  /** Only ever what the fence names; a block without one has none. */
  filename: string | null;
};

const FILENAME =
  /(?:^|\s)(?:title|filename|file)=(?:"([^"]+)"|'([^']+)'|(\S+))/;

export function parseFence(info: string | null | undefined): FenceInfo {
  const text = (info ?? "").trim();
  const [first = ""] = text.split(/\s/, 1);
  const language = first.includes("=") ? "" : first;
  const meta = text.slice(language.length).trim();
  const found = FILENAME.exec(meta);
  return {
    language,
    meta,
    filename: found ? (found[1] ?? found[2] ?? found[3]) : null,
  };
}

/** The `language` attribute after picking `language`, keeping the rest. */
export function withLanguage(
  info: string | null | undefined,
  language: string,
) {
  const { meta } = parseFence(info);
  if (!meta) return language || null;
  // A filename needs a first word in front of it.
  return `${language || "text"} ${meta}`;
}

/** The gutter's width in `rem`: the widest number and a little air. */
export function gutterWidth(lines: number) {
  return Math.max(String(lines).length, 2) * 0.5 + 1.5;
}
