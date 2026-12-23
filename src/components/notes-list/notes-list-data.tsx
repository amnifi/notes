import { cache } from "react";
import { categoriesOf } from "@/lib/categories";
import { listStarred } from "@/lib/docs";
import { listNoteRows } from "@/lib/notes";
import { getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";
import { type NoteListItem, NotesList } from "./notes-list";

/**
 * The signed-in user's notes in the active space as list items, newest first. Cached per
 * request, so the list pane and the card board share one query.
 */
export const loadNoteItems = cache(async (): Promise<NoteListItem[]> => {
  const [user, space] = await Promise.all([getCurrentUser(), getActiveSpace()]);
  const [rows, starred] = await Promise.all([
    listNoteRows(user.id, space, 200),
    listStarred(user.id),
  ]);
  const pinned = new Set(starred.map((s) => `${s.kind}:${s.id}`));
  const categories = await categoriesOf(
    user.id,
    "note",
    rows.map((n) => n.id),
  );
  return rows.map(
    (n): NoteListItem => ({
      kind: "note",
      id: n.id,
      title: n.title,
      preview: n.preview,
      updatedAt: n.updatedAt.toISOString(),
      starred: pinned.has(`note:${n.id}`),
      categories: categories.get(n.id) ?? [],
    }),
  );
});

export async function NotesListData() {
  return <NotesList notes={await loadNoteItems()} />;
}
