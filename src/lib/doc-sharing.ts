import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  doc,
  docShare,
  member,
  organization,
  type TeamAccess,
  teamAccessLevels,
  user as userTable,
} from "@/db/schema";
import { getDocAccess } from "@/lib/doc-access";
import { descendantIds, siblings } from "@/lib/doc-mutations";
import { queuePush } from "@/lib/push";

/**
 * Server-only: who can open a doc and changing it (people, the team, the
 * public link), plus copying a Personal doc into a team. Shared by the share
 * dialog's actions and the assistant, so the rules stay the same. Only the
 * author of a doc (or of a parent doc) manages its access.
 */

export type ShareState = {
  title: string;
  /** A folder: the dialog talks about what's in it, not sub-docs. */
  folder: boolean;
  subDocs: number;
  canManage: boolean;
  owner: { name: string; email: string };
  team: { id: string; name: string } | null;
  teamAccess: TeamAccess;
  /** Teams the user could copy a Personal doc into. */
  teams: { id: string; name: string }[];
  linkToken: string | null;
  people: {
    userId: string;
    name: string;
    email: string;
    role: "view" | "edit";
  }[];
  inherited: {
    userId: string;
    name: string;
    email: string;
    role: "view" | "edit";
    from: string;
  }[];
};

export async function docShareState(
  userId: string,
  docId: string,
): Promise<ShareState | null> {
  const found = await getDocAccess(docId, userId);
  if (!found) return null;
  const { doc: row, chain } = found;
  const ids = chain.map((c) => c.id);
  const [shares, owners, orgRows, teams, subDocs] = await Promise.all([
    db
      .select({
        docId: docShare.docId,
        userId: docShare.userId,
        role: docShare.role,
        name: userTable.name,
        email: userTable.email,
      })
      .from(docShare)
      .innerJoin(userTable, eq(userTable.id, docShare.userId))
      .where(inArray(docShare.docId, ids)),
    db
      .select({ name: userTable.name, email: userTable.email })
      .from(userTable)
      .where(eq(userTable.id, row.userId))
      .limit(1),
    row.organizationId
      ? db
          .select({ id: organization.id, name: organization.name })
          .from(organization)
          .where(eq(organization.id, row.organizationId))
          .limit(1)
      : Promise.resolve([]),
    db
      .select({ id: organization.id, name: organization.name })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .where(eq(member.userId, userId)),
    descendantIds(row.id),
  ]);
  const titles = new Map(chain.map((c) => [c.id, c.title]));
  return {
    title: row.title,
    folder: row.isFolder,
    subDocs: subDocs.length,
    canManage: found.access === "owner",
    owner: owners[0] ?? { name: "Unknown", email: "" },
    team: orgRows[0] ?? null,
    teamAccess: row.teamAccess,
    teams,
    linkToken: row.linkToken,
    people: shares
      .filter((s) => s.docId === row.id)
      .map(({ docId: _d, ...rest }) => rest),
    inherited: shares
      .filter((s) => s.docId !== row.id)
      .map(({ docId, ...rest }) => ({
        ...rest,
        from: titles.get(docId) ?? "a parent doc",
      })),
  };
}

async function ownedDoc(userId: string, docId: string) {
  const found = await getDocAccess(docId, userId);
  return found && found.access === "owner" ? found : null;
}

const emailSchema = z.string().trim().email();

/** Gives someone with an account view or edit access, and tells them. */
export async function shareDoc(
  userId: string,
  docId: string,
  email: string,
  role: "view" | "edit",
): Promise<{ error?: string }> {
  const owned = await ownedDoc(userId, docId);
  if (!owned) return { error: "Only the author can change who has access." };
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return { error: "Enter a valid email address." };
  const [target] = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(sql`lower(${userTable.email}) = ${parsed.data.toLowerCase()}`)
    .limit(1);
  if (!target) {
    return {
      error: "No account uses that email yet. Ask them to sign up first.",
    };
  }
  if (target.id === userId) return { error: "You already own this doc." };
  await db
    .insert(docShare)
    .values({
      docId: owned.doc.id,
      userId: target.id,
      role: z.enum(["view", "edit"]).parse(role),
    })
    .onConflictDoUpdate({
      target: [docShare.docId, docShare.userId],
      set: { role },
    });
  const [me] = await db
    .select({ name: userTable.name })
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  queuePush(target.id, {
    title: "Doc shared with you",
    body: `${me?.name ?? "Someone"} gave you ${role === "edit" ? "edit" : "view"} access to “${owned.doc.title}”.`,
    url: `/app/docs/${owned.doc.id}`,
    tag: `share-${owned.doc.id}`,
  });
  return {};
}

/** Takes away a person's share on the doc itself (not one from a parent). */
export async function unshareDoc(
  userId: string,
  docId: string,
  targetUserId: string,
) {
  const owned = await ownedDoc(userId, docId);
  if (!owned) return false;
  await db
    .delete(docShare)
    .where(
      and(eq(docShare.docId, owned.doc.id), eq(docShare.userId, targetUserId)),
    );
  return true;
}

/** What members of the doc's team may do with it; false outside a team. */
export async function setDocTeamAccess(
  userId: string,
  docId: string,
  access: TeamAccess,
) {
  const owned = await ownedDoc(userId, docId);
  if (!owned?.doc.organizationId) return false;
  await db
    .update(doc)
    .set({ teamAccess: z.enum(teamAccessLevels).parse(access) })
    .where(eq(doc.id, owned.doc.id));
  return true;
}

/** Turns the public read-only link on (returns its token) or off. */
export async function setDocLink(
  userId: string,
  docId: string,
  enabled: boolean,
) {
  const owned = await ownedDoc(userId, docId);
  if (!owned) return { token: null, error: "Only the author can do that." };
  const token = enabled
    ? (owned.doc.linkToken ??
      `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll("-", ""))
    : null;
  await db
    .update(doc)
    .set({ linkToken: token })
    .where(eq(doc.id, owned.doc.id));
  return { token };
}

/** Copies a Personal doc and its sub-docs into a team, as a new top-level doc there. */
export async function copyDocToTeam(
  userId: string,
  docId: string,
  organizationId: string,
): Promise<{ id: string; title: string } | { error: string }> {
  const found = await getDocAccess(docId, userId);
  if (found?.access !== "owner" || found.doc.organizationId) {
    return { error: "Only your own Personal docs can be copied to a team." };
  }
  const [membership] = await db
    .select({ id: member.id })
    .from(member)
    .where(
      and(eq(member.userId, userId), eq(member.organizationId, organizationId)),
    )
    .limit(1);
  if (!membership) return { error: "You are not a member of that team." };

  const ids = [found.doc.id, ...(await descendantIds(found.doc.id))];
  const rows = await db
    .select()
    .from(doc)
    .where(and(inArray(doc.id, ids), isNull(doc.deletedAt)));
  const copies = new Map(rows.map((row) => [row.id, crypto.randomUUID()]));
  const rootCount = (await siblings({ organizationId, userId }, null)).length;
  await db.insert(doc).values(
    rows.map((row) => ({
      id: copies.get(row.id) as string,
      userId,
      organizationId,
      parentId:
        row.id === found.doc.id
          ? null
          : (copies.get(row.parentId ?? "") ?? null),
      title: row.title,
      content: row.content,
      isFolder: row.isFolder,
      position: row.id === found.doc.id ? rootCount : row.position,
      // Open to the team at the top; sub-docs inherit it.
      teamAccess:
        row.id === found.doc.id ? ("edit" as const) : ("none" as const),
    })),
  );
  return { id: copies.get(found.doc.id) as string, title: found.doc.title };
}
