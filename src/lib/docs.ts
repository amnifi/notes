import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import { doc, docShare, note, star } from "@/db/schema";
import { getDocAccess, ownsDoc } from "@/lib/doc-access";
import { getNote } from "@/lib/notes";
import type { Space } from "@/lib/space";

export type DocNode = {
  id: string;
  parentId: string | null;
  title: string;
  /** A folder only groups docs; it has no body. */
  folder: boolean;
};

/**
 * Ids of live docs the user can open, as a subquery: docs granted directly
 * (authored, shared, or open to a team they belong to) plus everything nested
 * under them, since access is inherited. `space` narrows it to the Personal
 * space (the user's own trees) or one team; omit it for every space.
 */
export function visibleDocIds(userId: string, space?: Space) {
  const granted =
    space === undefined
      ? sql`(${ownsDoc(userId, "d")}
          OR EXISTS (SELECT 1 FROM doc_share s WHERE s.doc_id = d.id AND s.user_id = ${userId})
          OR (d.team_access <> 'none' AND EXISTS (
            SELECT 1 FROM member m
            WHERE m.organization_id = d.organization_id AND m.user_id = ${userId})))`
      : space
        ? sql`(d.organization_id = ${space.id} AND (${ownsDoc(userId, "d")}
            OR d.team_access <> 'none'
            OR EXISTS (SELECT 1 FROM doc_share s WHERE s.doc_id = d.id AND s.user_id = ${userId})))`
        : sql`(d.organization_id IS NULL AND d.user_id = ${userId})`;
  return sql`(
    WITH RECURSIVE visible AS (
      SELECT d.id FROM doc d WHERE d.deleted_at IS NULL AND ${granted}
      UNION
      SELECT d.id FROM doc d JOIN visible v ON d.parent_id = v.id
      WHERE d.deleted_at IS NULL
    )
    SELECT id FROM visible
  )`;
}

function inSpace(userId: string, space: Space) {
  return sql`${doc.id} IN ${visibleDocIds(userId, space)}`;
}

/**
 * Every doc the user can see in the space, flat and in sibling order; the
 * client builds the tree. A doc whose parent is hidden from the user becomes a root.
 */
export async function listDocTree(
  userId: string,
  space: Space,
): Promise<DocNode[]> {
  return docTree(inSpace(userId, space));
}

/**
 * One team's docs the user can see, for a doc in that team that isn't
 * necessarily the active space. Unlike `listDocTree` with a team space (which
 * trusts that the caller checked membership), team-wide access counts only
 * for members; anyone else sees just the docs shared with them.
 */
export async function listTeamDocTreeFor(
  userId: string,
  organizationId: string,
): Promise<DocNode[]> {
  return docTree(
    and(
      sql`${doc.id} IN ${visibleDocIds(userId)}`,
      eq(doc.organizationId, organizationId),
    ),
  );
}

/** Live docs matching `where`, in sibling order; orphans become roots. */
async function docTree(where: SQL | undefined): Promise<DocNode[]> {
  const rows = await db
    .select({
      id: doc.id,
      parentId: doc.parentId,
      title: doc.title,
      folder: doc.isFolder,
    })
    .from(doc)
    .where(and(where, isNull(doc.deletedAt)))
    .orderBy(asc(doc.position), asc(doc.createdAt));
  const ids = new Set(rows.map((row) => row.id));
  return rows.map((row) =>
    row.parentId && !ids.has(row.parentId) ? { ...row, parentId: null } : row,
  );
}

/** Newest-edited docs in the space, each with its ancestors' titles (root first). */
export async function listRecentDocs(userId: string, space: Space, limit = 4) {
  const [rows, nodes] = await Promise.all([
    db
      .select({ id: doc.id, title: doc.title, updatedAt: doc.updatedAt })
      .from(doc)
      .where(and(inSpace(userId, space), isNull(doc.deletedAt)))
      .orderBy(desc(doc.updatedAt))
      .limit(limit),
    listDocTree(userId, space),
  ]);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return rows.map((row) => {
    const path: string[] = [];
    const seen = new Set([row.id]);
    for (
      let cur = byId.get(row.id)?.parentId;
      cur && !seen.has(cur);
      cur = byId.get(cur)?.parentId
    ) {
      seen.add(cur);
      path.unshift(byId.get(cur)?.title ?? "");
    }
    return { ...row, path };
  });
}

/** Direct children of a doc (or the roots when `parentId` is null), visible to the user. */
export async function listChildren(
  userId: string,
  space: Space,
  parentId: string | null,
) {
  const nodes = await listDocTree(userId, space);
  return nodes.filter((node) => node.parentId === parentId);
}

/** Children of a doc, for the "Sub-docs" block (access already checked on the parent). */
export async function listSubDocs(parentId: string) {
  return db
    .select({
      id: doc.id,
      title: doc.title,
      updatedAt: doc.updatedAt,
      folder: doc.isFolder,
    })
    .from(doc)
    .where(and(eq(doc.parentId, parentId), isNull(doc.deletedAt)))
    .orderBy(asc(doc.position), asc(doc.createdAt));
}

export async function getDoc(id: string, userId: string) {
  return getDocAccess(id, userId);
}

/**
 * Which of `ids` the user can still open: not in Trash (nor inside a
 * trashed folder) and still shared with them. For the doc tabs, whose list
 * lives in the browser and can outlast a doc trashed with its parent or
 * from elsewhere.
 */
export async function openableDocIds(userId: string, ids: string[]) {
  const unique = [...new Set(ids)];
  const found = await Promise.all(unique.map((id) => getDocAccess(id, userId)));
  return unique.filter((_, i) => found[i]);
}

/** Docs others shared with the user directly, newest first. */
export async function listSharedWithMe(userId: string) {
  return db
    .select({
      id: doc.id,
      title: doc.title,
      updatedAt: doc.updatedAt,
      role: docShare.role,
    })
    .from(docShare)
    .innerJoin(doc, eq(doc.id, docShare.docId))
    .where(
      and(
        eq(docShare.userId, userId),
        ne(doc.userId, userId),
        isNull(doc.deletedAt),
      ),
    )
    .orderBy(desc(doc.updatedAt));
}

/**
 * Pins (stars) or unpins a note or doc for the user. Pinning needs access to
 * the item; returns whether it ends up pinned.
 */
export async function setStarred(
  userId: string,
  kind: "note" | "doc",
  itemId: string,
  on: boolean,
) {
  const key = and(
    eq(star.userId, userId),
    eq(star.kind, kind),
    eq(star.itemId, itemId),
  );
  if (!on) {
    await db.delete(star).where(key);
    return false;
  }
  const allowed =
    kind === "note"
      ? Boolean(await getNote(itemId, userId))
      : Boolean(await getDocAccess(itemId, userId));
  if (!allowed) return false;
  await db.insert(star).values({ userId, kind, itemId }).onConflictDoNothing();
  return true;
}

export async function listStarred(userId: string) {
  const stars = await db
    .select({ kind: star.kind, itemId: star.itemId, createdAt: star.createdAt })
    .from(star)
    .where(eq(star.userId, userId))
    .orderBy(desc(star.createdAt));
  const noteIds = stars.filter((s) => s.kind === "note").map((s) => s.itemId);
  const docIds = stars.filter((s) => s.kind === "doc").map((s) => s.itemId);
  const [notes, docs] = await Promise.all([
    noteIds.length
      ? db
          .select({ id: note.id, title: note.title, updatedAt: note.updatedAt })
          .from(note)
          .where(
            and(
              inArray(note.id, noteIds),
              eq(note.userId, userId),
              isNull(note.deletedAt),
            ),
          )
      : [],
    docIds.length
      ? db
          .select({ id: doc.id, title: doc.title, updatedAt: doc.updatedAt })
          .from(doc)
          .where(and(inArray(doc.id, docIds), isNull(doc.deletedAt)))
      : [],
  ]);
  const byKey = new Map<
    string,
    {
      kind: "note" | "doc";
      id: string;
      title: string;
      updatedAt: Date;
      /** Ancestor titles of a doc, root first. */
      path?: string[];
    }
  >();
  for (const n of notes) byKey.set(`note:${n.id}`, { kind: "note", ...n });
  for (const d of docs) byKey.set(`doc:${d.id}`, { kind: "doc", ...d });
  // Docs lose their star when access is gone; re-check each one.
  const out = [];
  for (const s of stars) {
    const item = byKey.get(`${s.kind}:${s.itemId}`);
    if (!item) continue;
    if (item.kind === "doc") {
      const found = await getDocAccess(item.id, userId);
      if (!found) continue;
      out.push({
        ...item,
        path: found.chain
          .slice(1)
          .reverse()
          .map((row) => row.title),
      });
      continue;
    }
    out.push(item);
  }
  return out;
}

export async function isStarred(
  userId: string,
  kind: "note" | "doc",
  itemId: string,
) {
  const [row] = await db
    .select({ one: sql`1` })
    .from(star)
    .where(
      and(
        eq(star.userId, userId),
        eq(star.kind, kind),
        eq(star.itemId, itemId),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export type Trashed = {
  kind: "note" | "doc";
  id: string;
  title: string;
  deletedAt: Date;
  /** Sub-docs trashed along with a doc. */
  nested: number;
};

/** The user's trashed notes and docs; sub-docs show under the doc they left with. */
export async function listTrash(userId: string): Promise<Trashed[]> {
  const [notes, docs] = await Promise.all([
    db
      .select({ id: note.id, title: note.title, deletedAt: note.deletedAt })
      .from(note)
      .where(and(eq(note.userId, userId), isNotNull(note.deletedAt))),
    db
      .select({
        id: doc.id,
        parentId: doc.parentId,
        title: doc.title,
        deletedAt: doc.deletedAt,
      })
      .from(doc)
      .where(and(ownsDoc(userId), isNotNull(doc.deletedAt))),
  ]);
  const trashedIds = new Set(docs.map((d) => d.id));
  const nested = new Map<string, number>();
  for (const d of docs) {
    // Walk up to the topmost trashed ancestor and count under it.
    let top = d;
    const seen = new Set<string>();
    for (
      let cur: typeof d | undefined = d;
      cur?.parentId && trashedIds.has(cur.parentId) && !seen.has(cur.id);
    ) {
      seen.add(cur.id);
      cur = docs.find((x) => x.id === cur?.parentId);
      if (cur) top = cur;
    }
    if (top !== d) nested.set(top.id, (nested.get(top.id) ?? 0) + 1);
  }
  const roots = docs.filter((d) => !d.parentId || !trashedIds.has(d.parentId));
  return [
    ...notes.map((n) => ({
      kind: "note" as const,
      id: n.id,
      title: n.title,
      deletedAt: n.deletedAt as Date,
      nested: 0,
    })),
    ...roots.map((d) => ({
      kind: "doc" as const,
      id: d.id,
      title: d.title,
      deletedAt: d.deletedAt as Date,
      nested: nested.get(d.id) ?? 0,
    })),
  ].sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime());
}

export type SearchHit = {
  kind: "note" | "doc";
  id: string;
  title: string;
  snippet: string;
  updatedAt: Date;
  /** Doc lives in a team space the user belongs to. */
  team: boolean;
};

function snippet(content: string, query: string) {
  const flat = content.replace(/\s+/g, " ");
  const at = flat.toLowerCase().indexOf(query.toLowerCase());
  if (at < 0) return flat.slice(0, 120);
  const start = Math.max(0, at - 40);
  return `${start > 0 ? "…" : ""}${flat.slice(start, start + 140)}`;
}

/** Notes and docs matching the query by title or body, newest first. */
export async function searchContent(
  userId: string,
  query: string,
  limit = 20,
): Promise<SearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const [notes, docs] = await Promise.all([
    db
      .select()
      .from(note)
      .where(
        and(
          eq(note.userId, userId),
          isNull(note.deletedAt),
          or(ilike(note.title, pattern), ilike(note.content, pattern)),
        ),
      )
      .orderBy(desc(note.updatedAt))
      .limit(limit),
    db
      .select()
      .from(doc)
      .where(
        and(
          sql`${doc.id} IN ${visibleDocIds(userId)}`,
          or(ilike(doc.title, pattern), ilike(doc.content, pattern)),
        ),
      )
      .orderBy(desc(doc.updatedAt))
      .limit(limit),
  ]);
  return [
    ...notes.map((n) => ({
      kind: "note" as const,
      id: n.id,
      title: n.title,
      snippet: snippet(n.content, q),
      updatedAt: n.updatedAt,
      team: false,
    })),
    ...docs.map((d) => ({
      kind: "doc" as const,
      id: d.id,
      title: d.title,
      snippet: snippet(d.content, q),
      updatedAt: d.updatedAt,
      team: Boolean(d.organizationId),
    })),
  ]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, limit);
}

/** Titles from the root down to (and including) the doc. */
export function docPath(
  chain: { id: string; title: string }[],
): { id: string; title: string }[] {
  return [...chain].reverse();
}
