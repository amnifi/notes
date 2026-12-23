import { and, desc, eq, ilike, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { doc, note } from "@/db/schema";
import { visibleDocIds } from "@/lib/docs";
import { linkTargetsIn, tagsIn } from "@/lib/markdown-syntax";
import { notesIn } from "@/lib/notes";
import type { Space } from "@/lib/space";

export type LinkTarget = { kind: "note" | "doc"; id: string; title: string };

function like(text: string) {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

function visible(userId: string) {
  return sql`${doc.id} IN ${visibleDocIds(userId)}`;
}

/** Docs and notes whose title matches, for the `[[` menu; newest first. */
export async function findLinkTargets(
  userId: string,
  query: string,
  limit = 8,
): Promise<LinkTarget[]> {
  const q = query.trim();
  const [docs, notes] = await Promise.all([
    db
      .select({ id: doc.id, title: doc.title })
      .from(doc)
      .where(and(visible(userId), q ? ilike(doc.title, like(q)) : undefined))
      .orderBy(desc(doc.updatedAt))
      .limit(limit),
    db
      .select({ id: note.id, title: note.title })
      .from(note)
      .where(
        and(
          eq(note.userId, userId),
          isNull(note.deletedAt),
          q ? ilike(note.title, like(q)) : undefined,
        ),
      )
      .orderBy(desc(note.updatedAt))
      .limit(Math.ceil(limit / 2)),
  ]);
  const hits = [
    ...docs.map((d) => ({ kind: "doc" as const, ...d })),
    ...notes.map((n) => ({ kind: "note" as const, ...n })),
  ];
  // Exact and prefix matches first.
  const rank = (title: string) => {
    const t = title.toLowerCase();
    const want = q.toLowerCase();
    return t === want ? 0 : t.startsWith(want) ? 1 : 2;
  };
  return hits.sort((a, b) => rank(a.title) - rank(b.title)).slice(0, limit);
}

/** The doc (or else note) a `[[title]]` names, matched without case. */
export async function resolveTitle(userId: string, title: string) {
  const t = title.trim();
  if (!t) return null;
  const [found] = await db
    .select({ id: doc.id, title: doc.title, content: doc.content })
    .from(doc)
    .where(and(visible(userId), sql`lower(${doc.title}) = lower(${t})`))
    .orderBy(desc(doc.updatedAt))
    .limit(1);
  if (found) return { kind: "doc" as const, ...found };
  const [own] = await db
    .select({ id: note.id, title: note.title, content: note.content })
    .from(note)
    .where(
      and(
        eq(note.userId, userId),
        isNull(note.deletedAt),
        sql`lower(${note.title}) = lower(${t})`,
      ),
    )
    .orderBy(desc(note.updatedAt))
    .limit(1);
  return own ? { kind: "note" as const, ...own } : null;
}

/** Docs and notes the user can open that link or embed `title`. */
export async function listBacklinks(
  userId: string,
  title: string,
  selfId: string,
): Promise<(LinkTarget & { snippet: string })[]> {
  const t = title.trim().toLowerCase();
  if (!t || t === "untitled") return [];
  const pattern = like(`[[${t}`);
  const [docs, notes] = await Promise.all([
    db
      .select({ id: doc.id, title: doc.title, content: doc.content })
      .from(doc)
      .where(
        and(visible(userId), ne(doc.id, selfId), ilike(doc.content, pattern)),
      )
      .orderBy(desc(doc.updatedAt))
      .limit(50),
    db
      .select({ id: note.id, title: note.title, content: note.content })
      .from(note)
      .where(
        and(
          eq(note.userId, userId),
          isNull(note.deletedAt),
          ilike(note.content, pattern),
        ),
      )
      .orderBy(desc(note.updatedAt))
      .limit(20),
  ]);
  return (
    [
      ...docs.map((d) => ({ kind: "doc" as const, ...d })),
      ...notes.map((n) => ({ kind: "note" as const, ...n })),
    ]
      // `[[title` also matches `[[title longer]]`; keep exact targets.
      .filter((row) => linkTargetsIn(row.content).has(t))
      .map(({ content, ...row }) => {
        const at = content.toLowerCase().indexOf(`[[${t}`);
        const start = content.lastIndexOf("\n", at) + 1;
        const end = content.indexOf("\n", at);
        const line = content.slice(start, end < 0 ? undefined : end).trim();
        return { ...row, snippet: line.slice(0, 160) };
      })
  );
}

/** Cheap filter before parsing: an inline `#` or a `tags:` property. */
function mayHaveTags(column: typeof doc.content | typeof note.content) {
  return or(ilike(column, "%#%"), ilike(column, "%tags:%"));
}

/** Docs the user can see in `space` (Personal when null). */
function visibleIn(userId: string, space: Space) {
  return sql`${doc.id} IN ${visibleDocIds(userId, space)}`;
}

/**
 * Every tag in the user's notes and visible docs in `space`, with how often
 * it's used. Tags follow the space, like the note and doc lists.
 */
export async function listTags(userId: string, space: Space) {
  const [docs, notes] = await Promise.all([
    db
      .select({ content: doc.content })
      .from(doc)
      .where(and(visibleIn(userId, space), mayHaveTags(doc.content)))
      .limit(2000),
    db
      .select({ content: note.content })
      .from(note)
      .where(
        and(
          notesIn(userId, space),
          isNull(note.deletedAt),
          mayHaveTags(note.content),
        ),
      )
      .limit(2000),
  ]);
  const counts = new Map<string, number>();
  for (const row of [...docs, ...notes]) {
    for (const tag of tagsIn(row.content)) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/**
 * Docs and notes in `space` carrying `tag` (or a nested tag under it, like
 * `tag/sub`).
 */
export async function listTagged(userId: string, space: Space, tag: string) {
  const want = tag.trim().replace(/^#/, "").toLowerCase();
  if (!want) return [];
  const pattern = like(want);
  const [docs, notes] = await Promise.all([
    db
      .select({
        id: doc.id,
        title: doc.title,
        content: doc.content,
        updatedAt: doc.updatedAt,
      })
      .from(doc)
      .where(and(visibleIn(userId, space), ilike(doc.content, pattern)))
      .orderBy(desc(doc.updatedAt))
      .limit(200),
    db
      .select({
        id: note.id,
        title: note.title,
        content: note.content,
        updatedAt: note.updatedAt,
      })
      .from(note)
      .where(
        and(
          notesIn(userId, space),
          isNull(note.deletedAt),
          ilike(note.content, pattern),
        ),
      )
      .orderBy(desc(note.updatedAt))
      .limit(200),
  ]);
  const matches = (content: string) =>
    tagsIn(content).some((t) => t === want || t.startsWith(`${want}/`));
  return [
    ...docs.map((d) => ({ kind: "doc" as const, ...d })),
    ...notes.map((n) => ({ kind: "note" as const, ...n })),
  ]
    .filter((row) => matches(row.content))
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .map(({ content: _content, ...row }) => row);
}
