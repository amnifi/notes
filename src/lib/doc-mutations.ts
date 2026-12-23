import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { doc } from "@/db/schema";
import { canEdit, getDocAccess, ownsDoc } from "@/lib/doc-access";
import { type DocNode, listDocTree, listTeamDocTreeFor } from "@/lib/docs";
import type { Space } from "@/lib/space";

/**
 * Server-only doc changes shared by the docs actions and the assistant, so
 * both follow the same access rules. Callers refresh the page themselves.
 */

/** Ids of everything nested under a doc, at any depth. */
export async function descendantIds(id: string): Promise<string[]> {
  const result = await db.execute<{ id: string }>(sql`
    WITH RECURSIVE tree AS (
      SELECT id FROM doc WHERE parent_id = ${id}
      UNION ALL
      SELECT d.id FROM doc d JOIN tree ON d.parent_id = tree.id
    )
    SELECT id FROM tree
  `);
  return result.rows.map((row) => row.id);
}

/** Live siblings under `parentId` in the same space as `like`, in order. */
export async function siblings(
  like: { organizationId: string | null; userId: string },
  parentId: string | null,
) {
  return db
    .select({ id: doc.id })
    .from(doc)
    .where(
      and(
        isNull(doc.deletedAt),
        parentId ? eq(doc.parentId, parentId) : isNull(doc.parentId),
        like.organizationId
          ? eq(doc.organizationId, like.organizationId)
          : and(isNull(doc.organizationId), eq(doc.userId, like.userId)),
      ),
    )
    .orderBy(asc(doc.position), asc(doc.createdAt));
}

/**
 * Creates a doc under `parentId`, or at the top of `space` when null, and
 * returns its id; null when the caller can't edit the parent.
 */
export async function createdDocId(
  userId: string,
  space: Space,
  parentId: string | null,
  fields: { title?: string; content?: string; isFolder?: boolean } = {},
): Promise<string | null> {
  let organizationId: string | null;
  if (parentId) {
    const parent = await getDocAccess(parentId, userId);
    if (!parent || !canEdit(parent.access)) return null;
    organizationId = parent.doc.organizationId;
  } else {
    organizationId = space?.id ?? null;
  }
  const last = (await siblings({ organizationId, userId }, parentId)).length;
  const [created] = await db
    .insert(doc)
    .values({
      userId,
      organizationId,
      parentId,
      position: last,
      // New root docs in a team start open to the team; sharing can narrow
      // that. Sub-docs inherit from their parent instead of widening it.
      teamAccess: organizationId && !parentId ? "edit" : "none",
      ...fields,
    })
    .returning({ id: doc.id });
  return created.id;
}

export type MovePlacement = "before" | "after" | "inside" | "root";

/** A finished move (with the doc's parent now), or why it was refused. */
export type MoveResult =
  { ok: true; parentId: string | null } | { ok: false; error: string };

const refuse = (error: string): MoveResult => ({ ok: false, error });

/**
 * Reorders or reparents a doc. `target` is the doc it goes before, after or
 * inside (ignored for "root"). Stays inside the doc's space; refuses cycles.
 * Errors are written for the user, so the app and the assistant can show them.
 */
export async function moveDocTo(
  userId: string,
  docId: string,
  target: string | null,
  placement: MovePlacement,
): Promise<MoveResult> {
  const moving = await getDocAccess(docId, userId);
  if (!moving || !canEdit(moving.access)) {
    return refuse("No doc with that id, or you can't edit it.");
  }
  // A new parent changes who inherits access (shares, team, public link), so
  // only the owner may reparent; editors can still reorder among siblings.
  const cannotReparentTo = (next: string | null) =>
    next !== moving.doc.parentId && moving.access !== "owner";

  let newParent: string | null = null;
  let index: number | null = null; // null = append
  const ownerOnly = refuse(
    "Only the doc's author can move it under a different parent. You can still reorder it among its siblings.",
  );
  if (placement === "root" && cannotReparentTo(null)) return ownerOnly;
  if (placement !== "root") {
    if (!target) return refuse("Pick the doc it goes before, after or inside.");
    const dest = await getDocAccess(target, userId);
    if (!dest || dest.doc.organizationId !== moving.doc.organizationId) {
      return refuse(
        "That target doc doesn't exist, you can't open it, or it's in a different space.",
      );
    }
    if (placement === "inside") {
      if (!canEdit(dest.access)) {
        return refuse("You can't edit the doc you're moving it into.");
      }
      if (cannotReparentTo(dest.doc.id)) return ownerOnly;
      newParent = dest.doc.id;
    } else {
      newParent = dest.doc.parentId;
      if (cannotReparentTo(newParent)) return ownerOnly;
      if (newParent) {
        const parent = await getDocAccess(newParent, userId);
        if (!parent || !canEdit(parent.access)) {
          return refuse("You can't edit the doc it would go under.");
        }
      }
      const list = await siblings(dest.doc, newParent);
      const at = list.findIndex((row) => row.id === dest.doc.id);
      const adjusted = list.slice(0, at).filter((r) => r.id !== docId).length;
      index = placement === "before" ? adjusted : adjusted + 1;
    }
  }

  if (
    newParent &&
    (newParent === docId || (await descendantIds(docId)).includes(newParent))
  ) {
    return refuse("A doc can't go inside itself or its own sub-docs.");
  }

  const list = (await siblings(moving.doc, newParent)).filter(
    (row) => row.id !== docId,
  );
  list.splice(index ?? list.length, 0, { id: docId });
  await db.transaction(async (tx) => {
    await tx.update(doc).set({ parentId: newParent }).where(eq(doc.id, docId));
    for (const [position, row] of list.entries()) {
      await tx.update(doc).set({ position }).where(eq(doc.id, row.id));
    }
  });
  return { ok: true, parentId: newParent };
}

/**
 * Moves several docs to one place, keeping their order: "after" chains, so
 * A then B lands as target, A, B. Returns what moved and why the rest didn't.
 */
export async function moveDocsTo(
  userId: string,
  ids: string[],
  target: string | null,
  placement: MovePlacement,
) {
  let anchor = target;
  const moved: string[] = [];
  const failed: { id: string; error: string }[] = [];
  for (const id of ids) {
    const result = await moveDocTo(userId, id, anchor, placement);
    if (!result.ok) {
      failed.push({ id, error: result.error });
      continue;
    }
    moved.push(id);
    if (placement === "after") anchor = id;
  }
  return { moved, failed };
}

/**
 * Puts docs into a new folder made where the first of them sits, like VS
 * Code's "New Folder with Selection". Returns the folder's id and what moved,
 * or null when the user can't add a folder there.
 */
export async function groupDocsInFolder(
  userId: string,
  ids: string[],
  title = "New folder",
) {
  const first = await getDocAccess(ids[0], userId);
  if (!first || !canEdit(first.access)) return null;
  // Only the space's id matters for a top-level folder.
  const { organizationId } = first.doc;
  const folderId = await createdDocId(
    userId,
    organizationId ? { id: organizationId, name: "" } : null,
    first.doc.parentId,
    { title, isFolder: true },
  );
  if (!folderId) return null;
  await moveDocTo(userId, folderId, first.doc.id, "before");
  return { folderId, ...(await moveDocsTo(userId, ids, folderId, "inside")) };
}

/**
 * Where "Move to…" can put a doc: the docs in its space it could go inside
 * (never itself or its own sub-docs), its current parent, and whether the
 * user may change its parent at all (only the owner can). Null without edit
 * access.
 */
export async function moveTargetsFor(
  userId: string,
  docId: string,
): Promise<{
  parentId: string | null;
  canReparent: boolean;
  nodes: DocNode[];
} | null> {
  const found = await getDocAccess(docId, userId);
  if (!found || !canEdit(found.access)) return null;
  const { organizationId, parentId } = found.doc;
  const skip = new Set([docId, ...(await descendantIds(docId))]);
  // The doc's team may not be the active space, and its editor may not be a
  // member (only shared in), so list the team membership-aware.
  const tree = organizationId
    ? await listTeamDocTreeFor(userId, organizationId)
    : await listDocTree(userId, null);
  return {
    parentId,
    canReparent: found.access === "owner",
    nodes: tree.filter((node) => !skip.has(node.id)),
  };
}

/**
 * Moves a doc and everything under it to Trash. Only the author can.
 * Returns the trashed doc, or null when it can't be trashed.
 */
export async function trashDocTree(userId: string, docId: string) {
  const found = await getDocAccess(docId, userId);
  if (found?.access !== "owner") return null;
  const ids = [docId, ...(await descendantIds(docId))];
  await db
    .update(doc)
    .set({ deletedAt: new Date() })
    .where(and(inArray(doc.id, ids), isNull(doc.deletedAt)));
  return found.doc;
}

/**
 * Restores a trashed doc and the sub-docs that left with it. Only the author
 * can. A parent still in Trash can't hold it, so it surfaces at the top
 * level. Returns the restored doc, or null when there's nothing to restore.
 */
export async function restoreDocTree(userId: string, docId: string) {
  const [row] = await db
    .select()
    .from(doc)
    .where(and(eq(doc.id, docId), ownsDoc(userId)))
    .limit(1);
  if (!row?.deletedAt) return null;
  const ids = [docId, ...(await descendantIds(docId))];
  await db
    .update(doc)
    .set({ deletedAt: null })
    .where(and(inArray(doc.id, ids), eq(doc.deletedAt, row.deletedAt)));
  if (row.parentId) {
    const [parent] = await db
      .select({ deletedAt: doc.deletedAt })
      .from(doc)
      .where(eq(doc.id, row.parentId))
      .limit(1);
    if (!parent || parent.deletedAt) {
      await db.update(doc).set({ parentId: null }).where(eq(doc.id, docId));
      return { ...row, parentId: null };
    }
  }
  return row;
}
