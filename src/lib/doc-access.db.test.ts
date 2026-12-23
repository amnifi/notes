import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { and, eq, inArray } from "drizzle-orm";

/** Needs a migrated, throwaway database in `TEST_DATABASE_URL`. */
const url = process.env.TEST_DATABASE_URL;

test("a team's docs after their author leaves", { skip: !url }, async (t) => {
  process.env.DATABASE_URL = url;
  const { db } = await import("@/db");
  after(() => (db.$client as unknown as { end(): Promise<void> }).end());
  const { doc, docShare, member, organization, user } = await import(
    "@/db/schema"
  );
  const { forgetTeamShares, getDocAccess } = await import("@/lib/doc-access");
  const { restoreDocTree, trashDocTree } = await import("@/lib/doc-mutations");
  const { listTrash, listDocTree, searchContent } = await import("@/lib/docs");
  const { markdownExportFiles } = await import("@/lib/export");
  const { buildBackupArchive, readBackupArchive, restoreBackup } = await import(
    "@/lib/backup-data"
  );

  const id = () => randomUUID();
  const [boss, author, mate, org] = [id(), id(), id(), id()];
  await db.insert(user).values(
    [boss, author, mate].map((u) => ({
      id: u,
      name: u,
      email: `${u}@example.com`,
      emailVerified: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    })),
  );
  await db.insert(organization).values({
    id: org,
    name: "Team",
    slug: org,
    createdAt: new Date(),
  });
  await db.insert(member).values(
    [
      [boss, "owner"],
      [author, "member"],
      [mate, "member"],
    ].map(([userId, role]) => ({
      id: id(),
      userId,
      role,
      organizationId: org,
      createdAt: new Date(),
    })),
  );
  const [open, closed, nested, binned, personal, shared] = Array.from(
    { length: 6 },
    id,
  );
  const base = { organizationId: org, userId: author, content: "findme" };
  await db.insert(doc).values([
    { ...base, id: open, title: "Open", teamAccess: "edit" },
    { ...base, id: closed, title: "Closed", teamAccess: "none" },
    { ...base, id: binned, title: "Binned", deletedAt: new Date() },
    { ...base, id: personal, title: "Mine", organizationId: null },
    { ...base, id: shared, title: "Shared", userId: mate, teamAccess: "none" },
  ]);
  await db.insert(doc).values({
    ...base,
    id: nested,
    title: "Later",
    userId: mate,
    parentId: open,
  });
  await db
    .insert(docShare)
    .values({ docId: shared, userId: author, role: "edit" });

  const access = async (docId: string, who: string) =>
    (await getDocAccess(docId, who))?.access ?? null;

  await t.test("while a member, the author owns what they wrote", async () => {
    assert.equal(await access(open, author), "owner");
    assert.equal(await access(nested, author), "owner");
    assert.equal(await access(closed, boss), null);
    assert.equal(await access(shared, author), "edit");
  });
  const backup = readBackupArchive((await buildBackupArchive(author)).body);

  await db
    .delete(member)
    .where(and(eq(member.userId, author), eq(member.organizationId, org)));
  await forgetTeamShares(author, org);

  await t.test("the author has no way in any more", async () => {
    for (const docId of [open, closed, nested, shared]) {
      assert.equal(await access(docId, author), null);
    }
    assert.equal(await trashDocTree(author, open), null);
    assert.equal(await restoreDocTree(author, binned), null);
    assert.deepEqual(await listTrash(author), []);
    const hits = await searchContent(author, "findme");
    assert.deepEqual(
      hits.map((hit) => hit.id),
      [personal],
    );
    assert.deepEqual(Object.keys(await markdownExportFiles(author)).length, 1);
  });

  await t.test("their Personal docs are still theirs", async () => {
    assert.equal(await access(personal, author), "owner");
  });

  await t.test("the team's owner takes over; members don't", async () => {
    assert.equal(await access(closed, boss), "owner");
    assert.equal(await access(open, boss), "owner");
    assert.equal(await access(closed, mate), null);
    assert.equal(await access(open, mate), "edit");
    const tree = await listDocTree(boss, { id: org, name: "Team" });
    assert.ok(tree.some((node) => node.id === closed));
    assert.ok((await listTrash(boss)).some((item) => item.id === binned));
  });

  await t.test("a doc whose author is still there stays theirs", async () => {
    assert.equal(await access(shared, boss), null);
  });

  await t.test("an old backup makes copies, not a way back", async () => {
    await restoreBackup(author, backup);
    const rows = await db
      .select({ id: doc.id, organizationId: doc.organizationId })
      .from(doc)
      .where(inArray(doc.id, [open, closed, binned]));
    assert.equal(rows.length, 3);
    assert.ok(rows.every((row) => row.organizationId === org));
    assert.equal(await access(open, author), null);
  });
});
