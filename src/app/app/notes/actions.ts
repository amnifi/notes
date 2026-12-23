"use server";

import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { doc, note, star } from "@/db/schema";
import {
  moveNoteToTrash,
  promoteNoteToDoc,
  restoreNoteFromTrash,
} from "@/lib/notes";
import { getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";

export async function createNote() {
  const user = await getCurrentUser();
  const space = await getActiveSpace();
  const [created] = await db
    .insert(note)
    .values({
      userId: user.id,
      organizationId: space?.id ?? null,
      title: "untitled",
    })
    .returning({ id: note.id });
  refresh();
  redirect(`/app/notes/${created.id}`);
}

const updateSchema = z.object({
  id: z.string().min(1),
  title: z.string().max(500).optional(),
  content: z.string().max(1_000_000).optional(),
});

/** Autosave target. Returns false when the note is gone or not the caller's. */
export async function updateNote(input: z.input<typeof updateSchema>) {
  const user = await getCurrentUser();
  const { id, title, content } = updateSchema.parse(input);
  if (title === undefined && content === undefined) return true;

  const updated = await db
    .update(note)
    .set({
      ...(title !== undefined ? { title: title.trim() || "untitled" } : {}),
      ...(content !== undefined ? { content } : {}),
    })
    .where(
      and(eq(note.id, id), eq(note.userId, user.id), isNull(note.deletedAt)),
    )
    .returning({ id: note.id });
  // The sidebar lists note titles, so a rename has to reach it.
  if (title !== undefined && updated.length > 0) refresh();
  return updated.length > 0;
}

/**
 * Removes a note that was opened and left without a word (a stray tap on
 * New note, a shortcut opened by mistake), so the list never fills with
 * "Untitled". Anything with a title or body stays.
 */
export async function discardBlankNote(id: string) {
  const user = await getCurrentUser();
  const noteId = z.string().min(1).parse(id);
  const removed = await db
    .delete(note)
    .where(
      and(
        eq(note.id, noteId),
        eq(note.userId, user.id),
        eq(note.title, "untitled"),
        eq(note.content, ""),
      ),
    )
    .returning({ id: note.id });
  if (removed.length === 0) return;
  await db
    .delete(star)
    .where(and(eq(star.kind, "note"), eq(star.itemId, noteId)));
  refresh();
}

/** Opens a new note with this title (the quick switcher's Shift+Enter). */
export async function createTitledNote(title: string) {
  const user = await getCurrentUser();
  const name = z.string().trim().max(500).parse(title);
  const space = await getActiveSpace();
  const [created] = await db
    .insert(note)
    .values({
      userId: user.id,
      organizationId: space?.id ?? null,
      title: name || "untitled",
    })
    .returning({ id: note.id });
  refresh();
  redirect(`/app/notes/${created.id}`);
}

/** Moves a note to Trash. */
export async function deleteNote(id: string) {
  const user = await getCurrentUser();
  await moveNoteToTrash(user.id, z.string().min(1).parse(id));
  refresh();
  redirect("/app/notes");
}

export async function restoreNote(id: string) {
  const user = await getCurrentUser();
  await restoreNoteFromTrash(user.id, z.string().min(1).parse(id));
  refresh();
}

/** Deletes a trashed note for good. */
export async function purgeNote(id: string) {
  const user = await getCurrentUser();
  const noteId = z.string().min(1).parse(id);
  await db
    .delete(note)
    .where(
      and(
        eq(note.id, noteId),
        eq(note.userId, user.id),
        isNotNull(note.deletedAt),
      ),
    );
  await db
    .delete(star)
    .where(and(eq(star.kind, "note"), eq(star.itemId, noteId)));
  refresh();
}

const captureSchema = z.object({
  /** Picked by the browser, so a capture sent twice (a retry after the
   * connection dropped) lands once. */
  id: z.uuid().optional().catch(undefined),
  text: z.string().max(1_000_000),
  kind: z.enum(["note", "doc"]).catch("note"),
  visibility: z.enum(["private", "team"]).catch("private"),
});

/**
 * Home composer: saves the text as a new note, or as a root doc in the active
 * space, titled from its first line. "team" opens a team doc to its members;
 * notes and Personal docs are always private.
 */
export async function captureNote(formData: FormData) {
  const user = await getCurrentUser();
  const input = captureSchema.parse({
    id: formData.get("id") ?? undefined,
    text: String(formData.get("text") ?? "").slice(0, 1_000_000),
    kind: formData.get("kind"),
    visibility: formData.get("visibility"),
  });
  const text = input.text.trim();
  if (!text) return;
  const first = text
    .split("\n")[0]
    .replace(/^#+\s*/, "")
    .trim();
  const title =
    (first.length > 80 ? `${first.slice(0, 79).trimEnd()}…` : first) ||
    "untitled";

  const space = await getActiveSpace();
  if (input.kind === "note") {
    await db
      .insert(note)
      .values({
        id: input.id,
        userId: user.id,
        organizationId: space?.id ?? null,
        title,
        content: text,
      })
      .onConflictDoNothing({ target: note.id });
    refresh();
    return;
  }

  const [last] = await db
    .select({ position: doc.position })
    .from(doc)
    .where(
      and(
        isNull(doc.parentId),
        isNull(doc.deletedAt),
        space
          ? eq(doc.organizationId, space.id)
          : and(eq(doc.userId, user.id), isNull(doc.organizationId)),
      ),
    )
    .orderBy(desc(doc.position))
    .limit(1);
  await db.insert(doc).values({
    userId: user.id,
    organizationId: space?.id ?? null,
    teamAccess: space && input.visibility === "team" ? "edit" : "none",
    title,
    content: text,
    position: (last?.position ?? -1) + 1,
  });
  refresh();
}

/**
 * Turns a note into a root doc: a move, so the note leaves Notes. Title and
 * body carry over and the doc remembers the note it was made from.
 */
export async function promoteNote(id: string) {
  const user = await getCurrentUser();
  const created = await promoteNoteToDoc(
    user.id,
    z.string().min(1).parse(id),
    await getActiveSpace(),
  );
  refresh();
  redirect(created ? `/app/docs/${created.id}` : "/app/notes");
}
