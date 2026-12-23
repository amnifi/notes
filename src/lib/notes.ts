import { and, count, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { doc, note, star } from "@/db/schema";
import { moveNoteCategoriesToDoc } from "@/lib/categories";
import type { Space } from "@/lib/space";

export type NoteSummary = { id: string; title: string; updatedAt: Date };

/**
 * The user's notes in `space`: lists, counts and new notes follow the space
 * you're in. Opening, search, Pinned and Trash reach every space, like docs.
 */
export function notesIn(userId: string, space: Space) {
  return and(
    eq(note.userId, userId),
    space ? eq(note.organizationId, space.id) : isNull(note.organizationId),
  );
}

export async function listNotes(userId: string, space: Space, limit = 50) {
  return db
    .select({ id: note.id, title: note.title, updatedAt: note.updatedAt })
    .from(note)
    .where(and(notesIn(userId, space), isNull(note.deletedAt)))
    .orderBy(desc(note.updatedAt))
    .limit(limit);
}

/** Plain text of a note's first body line, for a list row under its title. */
export function previewOf(markdown: string, title = "") {
  const lines = markdown
    // Properties block at the top.
    .replace(/^---\n[\s\S]*?\n---\n?/, "")
    .split("\n")
    .map((line) =>
      line
        .replace(
          /^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+\.\s+)/,
          "",
        )
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(
          /\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g,
          (_m, target, alias) => alias ?? target,
        )
        .replace(/[*_`~]/g, "")
        .trim(),
    )
    .filter((line) => line && line !== "```");
  // A capture titled from its first line repeats it as the body's first line.
  const first = lines[0] === title.trim() ? lines[1] : lines[0];
  return (first ?? "").slice(0, 140);
}

/** Notes for a list: title, last edit and a one-line preview of the body. */
export async function listNoteRows(userId: string, space: Space, limit = 200) {
  const rows = await db
    .select({
      id: note.id,
      title: note.title,
      updatedAt: note.updatedAt,
      head: sql<string>`left(${note.content}, 600)`,
    })
    .from(note)
    .where(and(notesIn(userId, space), isNull(note.deletedAt)))
    .orderBy(desc(note.updatedAt))
    .limit(limit);
  return rows.map(({ head, ...row }) => ({
    ...row,
    preview: previewOf(head, row.title),
  }));
}

/** Ids of the caller's starred notes. */
export async function listStarredNoteIds(userId: string) {
  const rows = await db
    .select({ id: star.itemId })
    .from(star)
    .where(and(eq(star.userId, userId), eq(star.kind, "note")));
  return rows.map((r) => r.id);
}

export async function countNotes(userId: string, space: Space) {
  const [row] = await db
    .select({ value: count() })
    .from(note)
    .where(and(notesIn(userId, space), isNull(note.deletedAt)));
  return row?.value ?? 0;
}

/** Scoped to the owner, so another user's id reads as missing. */
export async function getNote(id: string, userId: string) {
  const [row] = await db
    .select()
    .from(note)
    .where(
      and(eq(note.id, id), eq(note.userId, userId), isNull(note.deletedAt)),
    )
    .limit(1);
  return row ?? null;
}

/** Adds a note for the user in `space`; returns its id. */
export async function insertNote(
  userId: string,
  space: Space,
  input: { title: string; content?: string },
) {
  const [created] = await db
    .insert(note)
    .values({
      userId,
      organizationId: space?.id ?? null,
      title: input.title,
      content: input.content ?? "",
    })
    .returning({ id: note.id });
  return created.id;
}

/** Moves the user's note to Trash. Returns its title, or null. */
export async function moveNoteToTrash(userId: string, id: string) {
  const [trashed] = await db
    .update(note)
    .set({ deletedAt: new Date() })
    .where(
      and(eq(note.id, id), eq(note.userId, userId), isNull(note.deletedAt)),
    )
    .returning({ title: note.title });
  return trashed?.title ?? null;
}

/** Brings the user's note back from Trash. Returns its title, or null. */
export async function restoreNoteFromTrash(userId: string, id: string) {
  const [restored] = await db
    .update(note)
    .set({ deletedAt: null })
    .where(
      and(eq(note.id, id), eq(note.userId, userId), isNotNull(note.deletedAt)),
    )
    .returning({ title: note.title });
  return restored?.title ?? null;
}

/**
 * Turns a note into a root doc in `space`: a move, so the note leaves Notes.
 * Title and body carry over and the doc remembers the note it was made from.
 * Returns the new doc's id, or null when there's no such note.
 */
export async function promoteNoteToDoc(
  userId: string,
  noteId: string,
  space: Space,
) {
  return db.transaction(async (tx) => {
    const [source] = await tx
      .select()
      .from(note)
      .where(
        and(
          eq(note.id, noteId),
          eq(note.userId, userId),
          isNull(note.deletedAt),
        ),
      )
      .limit(1);
    if (!source) return null;
    const [last] = await tx
      .select({ position: doc.position })
      .from(doc)
      .where(
        and(
          isNull(doc.parentId),
          isNull(doc.deletedAt),
          space
            ? eq(doc.organizationId, space.id)
            : and(eq(doc.userId, userId), isNull(doc.organizationId)),
        ),
      )
      .orderBy(desc(doc.position))
      .limit(1);
    const [created] = await tx
      .insert(doc)
      .values({
        userId,
        organizationId: space?.id ?? null,
        teamAccess: space ? ("edit" as const) : ("none" as const),
        title: source.title,
        content: source.content,
        position: (last?.position ?? -1) + 1,
        fromNote: source.title,
      })
      .returning({ id: doc.id });
    await moveNoteCategoriesToDoc(tx, source.id, created.id);
    await tx.delete(note).where(eq(note.id, source.id));
    return { id: created.id, title: source.title };
  });
}
