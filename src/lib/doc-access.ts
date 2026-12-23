import { and, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";
import { db } from "@/db";
import { doc, docShare, member } from "@/db/schema";

export type Access = "owner" | "edit" | "view";
type DocRow = typeof doc.$inferSelect;

const rank: Record<Access, number> = { view: 1, edit: 2, owner: 3 };
const MAX_DEPTH = 64;

export function canEdit(access: Access | null): access is "owner" | "edit" {
  return access === "owner" || access === "edit";
}

/** The doc followed by its ancestors, nearest first. Empty if it is gone or trashed. */
export async function docChain(docId: string): Promise<DocRow[]> {
  const chain: DocRow[] = [];
  const seen = new Set<string>();
  for (
    let cur: string | null = docId;
    cur && !seen.has(cur) && chain.length < MAX_DEPTH;
  ) {
    seen.add(cur);
    const [row] = await db
      .select()
      .from(doc)
      .where(and(eq(doc.id, cur), isNull(doc.deletedAt)))
      .limit(1);
    if (!row) return chain.length === 0 ? [] : chain;
    chain.push(row);
    cur = row.parentId;
  }
  return chain;
}

/**
 * Whether the user owns the doc row called `alias`, in SQL: they wrote it
 * and, in a team, still belong to that team. When its author has left, the
 * team's owners and admins take over, so no doc is left without anyone who
 * can manage it.
 */
export function ownsDoc(userId: string, alias = "doc"): SQL {
  const d = sql.raw(`"${alias}"`);
  return sql`(CASE
    WHEN ${d}.organization_id IS NULL THEN ${d}.user_id = ${userId}
    ELSE EXISTS (
      SELECT 1 FROM member me
      WHERE me.organization_id = ${d}.organization_id AND me.user_id = ${userId}
        AND (${d}.user_id = ${userId} OR (
          string_to_array(me.role, ',') && ARRAY['owner', 'admin']
          AND NOT EXISTS (
            SELECT 1 FROM member author
            WHERE author.organization_id = ${d}.organization_id
              AND author.user_id = ${d}.user_id))))
  END)`;
}

/**
 * Drops what was shared by name with someone who left a team, on that
 * team's docs. Their own docs there stay with the team (see `ownsDoc`).
 */
export async function forgetTeamShares(userId: string, organizationId: string) {
  await db
    .delete(docShare)
    .where(
      and(
        eq(docShare.userId, userId),
        inArray(
          docShare.docId,
          db
            .select({ id: doc.id })
            .from(doc)
            .where(eq(doc.organizationId, organizationId)),
        ),
      ),
    );
}

/**
 * What a user may do with a doc. Whoever owns the doc or any ancestor (see
 * `ownsDoc`) is its owner; anyone else gets the best of: a share on the doc or any ancestor,
 * or the team access set on the doc or any ancestor in a team they belong to.
 */
export async function getDocAccess(docId: string, userId: string) {
  const chain = await docChain(docId);
  const target = chain[0];
  if (!target || target.id !== docId) return null;
  const ids = chain.map((row) => row.id);
  const [owned] = await db
    .select({ id: doc.id })
    .from(doc)
    .where(and(inArray(doc.id, ids), ownsDoc(userId)))
    .limit(1);
  if (owned) return { doc: target, chain, access: "owner" as Access };

  const orgIds = [
    ...new Set(
      chain.flatMap((row) => (row.organizationId ? [row.organizationId] : [])),
    ),
  ];
  const [shares, memberships] = await Promise.all([
    db
      .select({ role: docShare.role })
      .from(docShare)
      .where(and(inArray(docShare.docId, ids), eq(docShare.userId, userId))),
    orgIds.length
      ? db
          .select({ organizationId: member.organizationId })
          .from(member)
          .where(
            and(
              eq(member.userId, userId),
              inArray(member.organizationId, orgIds),
            ),
          )
      : Promise.resolve([]),
  ]);

  let best: Access | null = null;
  const consider = (level: Access | null) => {
    if (level && (!best || rank[level] > rank[best])) best = level;
  };
  for (const share of shares) consider(share.role);
  const memberOf = new Set(memberships.map((m) => m.organizationId));
  for (const row of chain) {
    if (row.organizationId && memberOf.has(row.organizationId)) {
      if (row.teamAccess === "edit") consider("edit");
      else if (row.teamAccess === "view") consider("view");
    }
  }
  return best ? { doc: target, chain, access: best as Access } : null;
}

/** Access via a public link: the token must belong to the doc or an ancestor. */
export async function getLinkedDoc(token: string, docId?: string) {
  const [root] = await db
    .select()
    .from(doc)
    .where(and(eq(doc.linkToken, token), isNull(doc.deletedAt)))
    .limit(1);
  if (!root) return null;
  if (!docId || docId === root.id) return { root, doc: root };
  const chain = await docChain(docId);
  if (chain[0]?.id !== docId || !chain.some((row) => row.id === root.id)) {
    return null;
  }
  return { root, doc: chain[0] };
}
