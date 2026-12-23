"use server";

import { and, eq, inArray } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { doc, star, type TeamAccess } from "@/db/schema";
import { canEdit, getDocAccess, ownsDoc } from "@/lib/doc-access";
import {
  createdDocId,
  descendantIds,
  groupDocsInFolder,
  type MovePlacement,
  moveDocsTo,
  moveDocTo,
  moveTargetsFor,
  restoreDocTree,
  trashDocTree,
} from "@/lib/doc-mutations";
import {
  copyDocToTeam as copyDocToTeamFor,
  docShareState,
  type ShareState,
  setDocLink,
  setDocTeamAccess,
  shareDoc,
  unshareDoc,
} from "@/lib/doc-sharing";
import { openableDocIds } from "@/lib/docs";
import { getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";

const idSchema = z.string().min(1);
/** A selection in the tree; the tree never holds more than this. */
const idsSchema = z.array(idSchema).min(1).max(500);

/** The open doc tabs still worth showing (see `openableDocIds`). */
export async function openableTabIds(ids: string[]) {
  const user = await getCurrentUser();
  return openableDocIds(user.id, z.array(idSchema).max(100).parse(ids));
}

/** Creates an untitled doc under `parentId` (a root doc in the active space when omitted) and opens it. */
export async function createDoc(parentId?: string | null) {
  const user = await getCurrentUser();
  const id = await createdDocId(
    user.id,
    await getActiveSpace(),
    parentId ? idSchema.parse(parentId) : null,
  );
  refresh();
  redirect(id ? `/app/docs/${id}` : "/app/docs");
}

/**
 * Creates a folder under `parentId` (at the top of the active space when
 * null) without opening it, so the tree can name it in place. Returns its id,
 * or null when the caller can't add under that parent.
 */
export async function createFolder(parentId?: string | null) {
  const user = await getCurrentUser();
  const id = await createdDocId(
    user.id,
    await getActiveSpace(),
    parentId ? idSchema.parse(parentId) : null,
    { title: "New folder", isFolder: true },
  );
  if (id) refresh();
  return id;
}

/** Form-action wrapper for `createFolder`: `<form action={addFolder.bind(null, parentId)}>`. */
export async function addFolder(parentId: string | null) {
  await createFolder(parentId);
}

/** Form-action wrapper so `<form action={createRootDoc}>` works before hydration. */
export async function createRootDoc() {
  await createDoc(null);
}

const updateSchema = z.object({
  id: idSchema,
  title: z.string().max(500).optional(),
  content: z.string().max(1_000_000).optional(),
});

/** Autosave target. Returns false when the doc is gone or the caller can't edit it. */
export async function updateDoc(input: z.input<typeof updateSchema>) {
  const user = await getCurrentUser();
  const { id, title, content } = updateSchema.parse(input);
  if (title === undefined && content === undefined) return true;
  const found = await getDocAccess(id, user.id);
  if (!found || !canEdit(found.access)) return false;

  await db
    .update(doc)
    .set({
      ...(title !== undefined ? { title: title.trim() || "untitled" } : {}),
      ...(content !== undefined ? { content } : {}),
    })
    .where(eq(doc.id, id));
  // The sidebar tree lists doc titles, so a rename has to reach it.
  if (title !== undefined) refresh();
  return true;
}

/**
 * Moves a doc and everything under it to Trash. Only the author can. Opens
 * the parent afterwards unless `stay`, for callers not showing the doc.
 */
export async function trashDoc(id: string, stay = false) {
  const user = await getCurrentUser();
  const found = await trashDocTree(user.id, idSchema.parse(id));
  if (!found) return false;
  refresh();
  if (stay) return true;
  redirect(found.parentId ? `/app/docs/${found.parentId}` : "/app/docs");
}

/** Restores a trashed doc and the sub-docs that left with it. */
export async function restoreDoc(id: string) {
  const user = await getCurrentUser();
  const restored = await restoreDocTree(user.id, idSchema.parse(id));
  if (!restored) return false;
  refresh();
  return true;
}

/** Deletes a trashed doc and its sub-docs for good. */
export async function purgeDoc(id: string) {
  const user = await getCurrentUser();
  const docId = idSchema.parse(id);
  const ids = [docId, ...(await descendantIds(docId))];
  const [row] = await db
    .select({ deletedAt: doc.deletedAt })
    .from(doc)
    .where(and(eq(doc.id, docId), ownsDoc(user.id)))
    .limit(1);
  if (!row?.deletedAt) return false;
  await db.delete(doc).where(and(eq(doc.id, docId), ownsDoc(user.id)));
  await db
    .delete(star)
    .where(and(eq(star.kind, "doc"), inArray(star.itemId, ids)));
  refresh();
  return true;
}

export type { MovePlacement } from "@/lib/doc-mutations";

/**
 * Reorders or reparents a doc. `target` is the row it is dropped on (ignored
 * for "root"). Stays inside the doc's space; refuses cycles. Returns why it
 * was refused, for the toast.
 */
export async function moveDoc(
  id: string,
  target: string | null,
  placement: MovePlacement,
) {
  const user = await getCurrentUser();
  const moved = await moveDocTo(
    user.id,
    idSchema.parse(id),
    target ? idSchema.parse(target) : null,
    placement,
  );
  if (moved.ok) refresh();
  return moved;
}

/**
 * Moves several docs (a tree selection) to one place, keeping their order.
 * Returns how many moved and why the others didn't, for the toast.
 */
export async function moveDocs(
  ids: string[],
  target: string | null,
  placement: MovePlacement,
) {
  const user = await getCurrentUser();
  const result = await moveDocsTo(
    user.id,
    idsSchema.parse(ids),
    target ? idSchema.parse(target) : null,
    placement,
  );
  if (result.moved.length) refresh();
  return {
    moved: result.moved.length,
    errors: [...new Set(result.failed.map((f) => f.error))],
  };
}

/** Moves several docs to Trash; returns the ids that went (only the author's). */
export async function trashDocs(ids: string[]) {
  const user = await getCurrentUser();
  const trashed: string[] = [];
  for (const id of idsSchema.parse(ids)) {
    if (await trashDocTree(user.id, id)) trashed.push(id);
  }
  if (trashed.length) refresh();
  return trashed;
}

/** Restores several trashed docs, e.g. to undo `trashDocs`. */
export async function restoreDocs(ids: string[]) {
  const user = await getCurrentUser();
  let restored = 0;
  for (const id of idsSchema.parse(ids)) {
    if (await restoreDocTree(user.id, id)) restored++;
  }
  if (restored) refresh();
  return restored;
}

/**
 * Makes a folder where the first doc sits and moves the docs into it. Returns
 * the folder's id (to name it in place) and how many didn't move, or null.
 */
export async function groupInFolder(ids: string[]) {
  const user = await getCurrentUser();
  const grouped = await groupDocsInFolder(user.id, idsSchema.parse(ids));
  if (!grouped) return null;
  refresh();
  return { id: grouped.folderId, failed: grouped.failed.length };
}

/** The docs a doc can be moved inside, for the "Move to…" picker. */
export async function docMoveTargets(id: string) {
  const user = await getCurrentUser();
  return moveTargetsFor(user.id, idSchema.parse(id));
}

/** Copies a Personal doc and its sub-docs into a team, as a new top-level doc there. */
export async function copyDocToTeam(id: string, organizationId: string) {
  const user = await getCurrentUser();
  const copied = await copyDocToTeamFor(
    user.id,
    idSchema.parse(id),
    idSchema.parse(organizationId),
  );
  if ("error" in copied) return copied;
  refresh();
  return { id: copied.id };
}

// --- Sharing -----------------------------------------------------------

export type { ShareState } from "@/lib/doc-sharing";

export async function getShareState(id: string): Promise<ShareState | null> {
  const user = await getCurrentUser();
  return docShareState(user.id, idSchema.parse(id));
}

export async function addShare(
  id: string,
  email: string,
  role: "view" | "edit",
): Promise<{ error?: string }> {
  const user = await getCurrentUser();
  const result = await shareDoc(user.id, idSchema.parse(id), email, role);
  if (!result.error) refresh();
  return result;
}

export async function removeShare(id: string, userId: string) {
  const user = await getCurrentUser();
  const removed = await unshareDoc(
    user.id,
    idSchema.parse(id),
    idSchema.parse(userId),
  );
  if (removed) refresh();
  return removed;
}

export async function setTeamAccess(id: string, access: TeamAccess) {
  const user = await getCurrentUser();
  const changed = await setDocTeamAccess(user.id, idSchema.parse(id), access);
  if (changed) refresh();
  return changed;
}

/** Turns the public read-only link on (returns its token) or off. */
export async function setLinkEnabled(id: string, enabled: boolean) {
  const user = await getCurrentUser();
  return setDocLink(user.id, idSchema.parse(id), enabled);
}
