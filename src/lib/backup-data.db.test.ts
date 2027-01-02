import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import { strToU8, zipSync } from "fflate";

const url = process.env.TEST_DATABASE_URL;

test("v1 restores and v2 round trips preserve notes, nested docs, pins and categories", {
  skip: !url,
}, async (t) => {
  process.env.DATABASE_URL = url;
  const { db } = await import("@/db");
  const { user, note, doc } = await import("@/db/schema");
  const { buildBackupArchive, readBackupArchive, restoreBackup } = await import(
    "./backup-data"
  );
  const userId = randomUUID();
  await db
    .insert(user)
    .values({ id: userId, name: "Owner", email: `${userId}@example.org` });
  t.after(async () => {
    await db.delete(user).where(eq(user.id, userId));
    await db.$client.end();
  });
  const noteId = randomUUID(),
    folderId = randomUUID(),
    docId = randomUUID();
  const common = {
    organizationId: null,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const page = { ...common, fromNote: null, teamAccess: "none", position: 0 };
  const archive = (version: number) =>
    zipSync({
      "backup.json": strToU8(
        JSON.stringify({
          format: "notes-backup",
          version,
          notes: [
            { ...common, id: noteId, title: "My note", content: "**Note**" },
          ],
          docs: [
            {
              ...page,
              id: folderId,
              title: "Folder",
              content: "",
              parentId: null,
              isFolder: true,
            },
            {
              ...page,
              id: docId,
              title: "Child",
              content: "## Doc",
              parentId: folderId,
            },
          ],
          reminders: [{ id: "old" }],
          occurrences: [],
          categories: [{ id: "c", name: "Work", color: null, position: 0 }],
          itemCategories: [
            { categoryId: "c", noteId, docId: null, reminderId: null },
            { categoryId: "c", noteId: null, docId, reminderId: null },
            { categoryId: "c", noteId: null, docId: null, reminderId: "old" },
          ],
          stars: [
            { kind: "note", itemId: noteId },
            { kind: "doc", itemId: docId },
          ],
        }),
      ),
    });
  assert.throws(() => readBackupArchive(archive(3)), /newer version/);
  const old = readBackupArchive(archive(1));
  assert.equal(old.version, 1);
  assert.equal("reminders" in old, false);
  await restoreBackup(userId, old);
  const check = async () => {
    const data = readBackupArchive((await buildBackupArchive(userId)).body);
    assert.equal(data.version, 2);
    assert.deepEqual(data.notes, old.notes);
    assert.deepEqual(new Set(data.docs), new Set(old.docs));
    assert.deepEqual(new Set(data.stars), new Set(old.stars));
    assert.equal(data.categories.length, 1);
    const [category] = data.categories;
    assert.equal(category.name, "Work");
    assert.deepEqual(
      new Set(data.itemCategories),
      new Set([
        { categoryId: category.id, noteId, docId: null },
        { categoryId: category.id, noteId: null, docId },
      ]),
    );
    return data;
  };
  const current = await check();
  await db
    .update(note)
    .set({ content: "Changed" })
    .where(eq(note.userId, userId));
  await db
    .update(doc)
    .set({ parentId: null, content: "Changed" })
    .where(eq(doc.userId, userId));
  await restoreBackup(userId, current);
  await check();
});
