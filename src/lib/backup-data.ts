import { and, eq, inArray, sql } from "drizzle-orm";
import { strFromU8, strToU8, zipSync } from "fflate";
import { z } from "zod";
import { db } from "@/db";
import {
  type BackupCounts,
  category,
  doc,
  itemCategory,
  member,
  note,
  reminder,
  reminderOccurrence,
  star,
  teamAccessLevels,
} from "@/db/schema";
import { canEdit, getDocAccess, ownsDoc } from "@/lib/doc-access";
import { markdownExportFiles } from "@/lib/export";
import { describeRepeat, type Repeat } from "@/lib/reminder-repeat";
import { readZipEntry, ZipTooLargeError } from "@/lib/zip";

/**
 * What a backup holds and how a restore puts it back. A backup is a .zip:
 * `backup.json` (every field a restore needs) plus the same Markdown files as
 * Export, under `Markdown/`, and the reminders as `Reminders.json`, so a
 * backup also reads without Notes. Restore reads only `backup.json`.
 *
 * Covered: the user's own notes, docs and reminders (with their changed
 * times), including what's in Trash and whether it was there, categories and
 * pins. Not covered: other people's docs, sharing (people, public links) and
 * uploaded files, which stay in storage and keep working from the restored
 * Markdown. Trash is in `backup.json` only, not in the readable files.
 */

const FORMAT = "notes-backup";
const VERSION = 1;
const DATA_FILE = "backup.json";
const REMINDERS_FILE = "Reminders.json";
/** Most a backup's `backup.json` may unpack to. */
const BACKUP_MAX_BYTES = 100 * 1024 * 1024;

const iso = (date: Date | null) => date?.toISOString() ?? null;

/** Everything the user has, as it goes into `backup.json`. */
async function snapshot(userId: string) {
  const [notes, docs, reminders, categories, links, stars] = await Promise.all([
    db.select().from(note).where(eq(note.userId, userId)),
    db
      .select()
      .from(doc)
      .where(and(eq(doc.userId, userId), ownsDoc(userId))),
    db.select().from(reminder).where(eq(reminder.userId, userId)),
    db.select().from(category).where(eq(category.userId, userId)),
    db.select().from(itemCategory).where(eq(itemCategory.userId, userId)),
    db.select().from(star).where(eq(star.userId, userId)),
  ]);
  const occurrences = reminders.length
    ? await db
        .select()
        .from(reminderOccurrence)
        .where(
          inArray(
            reminderOccurrence.reminderId,
            reminders.map((r) => r.id),
          ),
        )
    : [];
  const kept = new Set([
    ...notes.map((n) => n.id),
    ...docs.map((d) => d.id),
    ...reminders.map((r) => r.id),
  ]);
  return {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    userId,
    notes: notes.map((n) => ({
      id: n.id,
      organizationId: n.organizationId,
      title: n.title,
      content: n.content,
      deletedAt: iso(n.deletedAt),
      createdAt: iso(n.createdAt),
      updatedAt: iso(n.updatedAt),
    })),
    docs: docs.map((d) => ({
      id: d.id,
      organizationId: d.organizationId,
      parentId: d.parentId,
      title: d.title,
      content: d.content,
      isFolder: d.isFolder,
      position: d.position,
      fromNote: d.fromNote,
      teamAccess: d.teamAccess,
      deletedAt: iso(d.deletedAt),
      createdAt: iso(d.createdAt),
      updatedAt: iso(d.updatedAt),
    })),
    reminders: reminders.map((r) => ({
      id: r.id,
      organizationId: r.organizationId,
      title: r.title,
      notes: r.notes,
      noteId: r.noteId,
      docId: r.docId,
      avatar: r.avatar,
      avatarColor: r.avatarColor,
      dueAt: iso(r.dueAt),
      remindAt: iso(r.remindAt),
      notifiedAt: iso(r.notifiedAt),
      completedAt: iso(r.completedAt),
      repeat: r.repeat,
      timeZone: r.timeZone,
      repeatUntil: iso(r.repeatUntil),
      repeatCount: r.repeatCount,
      remind: r.remind,
      position: r.position,
      deletedAt: iso(r.deletedAt),
      createdAt: iso(r.createdAt),
    })),
    occurrences: occurrences.map((o) => ({
      reminderId: o.reminderId,
      occursAt: iso(o.occursAt),
      title: o.title,
      notes: o.notes,
      dueAt: iso(o.dueAt),
      remind: o.remind,
      remindAt: iso(o.remindAt),
      notifiedAt: iso(o.notifiedAt),
      completedAt: iso(o.completedAt),
      deletedAt: iso(o.deletedAt),
    })),
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      icon: c.icon,
      position: c.position,
    })),
    itemCategories: links
      .filter((l) => kept.has(l.noteId ?? l.docId ?? l.reminderId ?? ""))
      .map((l) => ({
        categoryId: l.categoryId,
        noteId: l.noteId,
        docId: l.docId,
        reminderId: l.reminderId,
      })),
    stars: stars
      .filter((s) => kept.has(s.itemId))
      .map((s) => ({ kind: s.kind, itemId: s.itemId })),
  };
}

type Snapshot = Awaited<ReturnType<typeof snapshot>>;

/**
 * The reminders in plain words for people (and other apps): repeat rules
 * spelled out, categories and linked pages by name, times as ISO with the
 * offset. Changed times of a series are listed under it.
 */
function readableReminders(data: Snapshot) {
  const categoryName = new Map(data.categories.map((c) => [c.id, c.name]));
  const noteTitle = new Map(data.notes.map((n) => [n.id, n.title]));
  const docTitle = new Map(data.docs.map((d) => [d.id, d.title]));
  return data.reminders
    .filter((r) => r.deletedAt === null)
    .map((r) => ({
      title: r.title,
      notes: r.notes || null,
      due: r.dueAt,
      remindAt: r.remindAt,
      completed: r.completedAt,
      repeat: r.repeat ? describeRepeat(r.repeat) : null,
      repeatUntil: r.repeatUntil,
      repeatCount: r.repeatCount,
      timeZone: r.timeZone,
      categories: data.itemCategories
        .filter((l) => l.reminderId === r.id)
        .flatMap((l) => categoryName.get(l.categoryId) ?? []),
      note: r.noteId ? (noteTitle.get(r.noteId) ?? null) : null,
      doc: r.docId ? (docTitle.get(r.docId) ?? null) : null,
      changedTimes: data.occurrences
        .filter((o) => o.reminderId === r.id)
        .map((o) => ({
          occursAt: o.occursAt,
          movedTo: o.dueAt,
          title: o.title,
          completed: o.completedAt,
          deleted: o.deletedAt !== null,
        })),
    }));
}

/** What's out of Trash, for the counts shown in Settings. */
const live = (items: { deletedAt: string | null }[]) =>
  items.filter((item) => item.deletedAt === null).length;

export type BackupArchive = {
  name: string;
  body: Uint8Array;
  counts: BackupCounts;
};

/** The user's backup as a .zip, named for the moment it was taken (UTC). */
export async function buildBackupArchive(
  userId: string,
): Promise<BackupArchive> {
  const [data, markdown] = await Promise.all([
    snapshot(userId),
    markdownExportFiles(userId),
  ]);
  const files: Record<string, Uint8Array> = {
    [DATA_FILE]: strToU8(JSON.stringify(data)),
    [REMINDERS_FILE]: strToU8(JSON.stringify(readableReminders(data), null, 2)),
  };
  for (const [path, content] of Object.entries(markdown)) {
    files[`Markdown/${path}`] = content;
  }
  const stamp = data.createdAt.slice(0, 16).replace("T", "-").replace(":", "");
  return {
    name: `notes-backup-${stamp}.zip`,
    body: zipSync(files, { level: 6 }),
    counts: {
      notes: live(data.notes),
      docs: live(data.docs),
      reminders: live(data.reminders),
      categories: data.categories.length,
    },
  };
}

// What a restore accepts: the file may have been edited, so every field is
// checked before it reaches the database.
const id = z.string().min(1).max(200);
const date = z.iso.datetime({ offset: true }).nullable();
const when = (value: string | null) => (value ? new Date(value) : null);
/** In Trash since then; missing in backups made before Trash was included. */
const trashedAt = date.default(null);

const backupSchema = z.object({
  format: z.literal(FORMAT),
  version: z.literal(VERSION),
  notes: z.array(
    z.object({
      id,
      organizationId: id.nullable(),
      title: z.string(),
      content: z.string(),
      deletedAt: trashedAt,
      createdAt: date,
    }),
  ),
  docs: z.array(
    z.object({
      id,
      organizationId: id.nullable(),
      parentId: id.nullable(),
      title: z.string(),
      content: z.string(),
      // Backups from before folders have no flag.
      isFolder: z.boolean().default(false),
      position: z.number().int(),
      fromNote: z.string().nullable(),
      teamAccess: z.enum(teamAccessLevels),
      deletedAt: trashedAt,
      createdAt: date,
    }),
  ),
  reminders: z.array(
    z.object({
      id,
      organizationId: id.nullable(),
      title: z.string(),
      notes: z.string(),
      noteId: id.nullable(),
      docId: id.nullable(),
      avatar: z.string().nullable(),
      avatarColor: z.string().nullable(),
      dueAt: date,
      remindAt: date,
      notifiedAt: date,
      completedAt: date,
      repeat: z.unknown().nullable(),
      timeZone: z.string().nullable(),
      repeatUntil: date,
      repeatCount: z.number().int().nullable(),
      remind: z.boolean(),
      position: z.number().int(),
      deletedAt: trashedAt,
      createdAt: date,
    }),
  ),
  occurrences: z.array(
    z.object({
      reminderId: id,
      occursAt: z.iso.datetime({ offset: true }),
      title: z.string().nullable(),
      notes: z.string().nullable(),
      dueAt: date,
      remind: z.boolean().nullable(),
      remindAt: date,
      notifiedAt: date,
      completedAt: date,
      deletedAt: date,
    }),
  ),
  categories: z.array(
    z.object({
      id,
      name: z.string().min(1).max(200),
      color: z.string().nullable(),
      // Backups from before category icons have none.
      icon: z.string().nullable().optional(),
      position: z.number().int(),
    }),
  ),
  itemCategories: z.array(
    z.object({
      categoryId: id,
      noteId: id.nullable(),
      docId: id.nullable(),
      reminderId: id.nullable(),
    }),
  ),
  stars: z.array(z.object({ kind: z.enum(["note", "doc"]), itemId: id })),
});

/** Reads a backup .zip; throws a readable error when it isn't one. */
export function readBackupArchive(body: Uint8Array) {
  let raw: Uint8Array | null;
  try {
    raw = readZipEntry(body, DATA_FILE, BACKUP_MAX_BYTES);
  } catch (error) {
    if (error instanceof ZipTooLargeError) {
      throw new Error("That backup is too large to restore.");
    }
    throw new Error("That file isn't a Notes backup.");
  }
  if (!raw) throw new Error("That file isn't a Notes backup.");
  const parsed = backupSchema.safeParse(JSON.parse(strFromU8(raw)));
  if (!parsed.success) {
    throw new Error("The backup file is damaged or from a newer version.");
  }
  return parsed.data;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const CHUNK = 200;
function chunks<T>(rows: T[]) {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK)
    out.push(rows.slice(i, i + CHUNK));
  return out;
}

/**
 * Who owns each id that's already taken in `table`. An id in the backup that
 * someone else now owns can't be reused, so that item gets a new one.
 */
async function owners(
  tx: Tx,
  table: typeof note | typeof doc | typeof reminder,
  ids: string[],
) {
  const found = new Map<string, string>();
  for (const part of chunks(ids)) {
    const rows = await tx
      .select({ id: table.id, userId: table.userId })
      .from(table)
      .where(inArray(table.id, part));
    for (const row of rows) found.set(row.id, row.userId);
  }
  return found;
}

/**
 * The same for docs. One the user wrote in a team they have since left
 * belongs to that team now, so it counts as someone else's: the restore makes
 * a copy instead of taking the team's doc with it.
 */
async function docOwners(tx: Tx, userId: string, ids: string[]) {
  const found = await owners(tx, doc, ids);
  for (const part of chunks([...found.keys()])) {
    const own = await tx
      .select({ id: doc.id })
      .from(doc)
      .where(and(inArray(doc.id, part), ownsDoc(userId)));
    const kept = new Set(own.map((row) => row.id));
    for (const docId of part) {
      if (found.get(docId) === userId && !kept.has(docId)) {
        found.set(docId, "");
      }
    }
  }
  return found;
}

function idMapFor(userId: string, ids: string[], taken: Map<string, string>) {
  return new Map(
    ids.map((old) => {
      const owner = taken.get(old);
      return [
        old,
        owner === undefined || owner === userId ? old : crypto.randomUUID(),
      ];
    }),
  );
}

/** Which of `ids` are notes the user wrote: notes are private to them. */
async function ownNotes(tx: Tx, userId: string, ids: string[]) {
  const found = new Set<string>();
  for (const part of chunks([...new Set(ids)])) {
    const rows = await tx
      .select({ id: note.id })
      .from(note)
      .where(and(inArray(note.id, part), eq(note.userId, userId)));
    for (const row of rows) found.add(row.id);
  }
  return found;
}

/**
 * Which of `ids` are docs the user can open, so a reminder never links to
 * (and shows the title of) a page they can't see.
 */
async function openableDocs(tx: Tx, userId: string, ids: string[]) {
  const unique = [...new Set(ids)];
  const found = new Set<string>();
  for (const part of chunks(unique)) {
    const rows = await tx
      .select({ id: doc.id })
      .from(doc)
      .where(and(inArray(doc.id, part), ownsDoc(userId)));
    for (const row of rows) found.add(row.id);
  }
  for (const docId of unique) {
    if (!found.has(docId) && (await getDocAccess(docId, userId))) {
      found.add(docId);
    }
  }
  return found;
}

const excluded = (column: string) => sql.raw(`excluded."${column}"`);

/**
 * Puts a backup back for `userId`. Every item in it comes back as it was then,
 * in or out of Trash as it was; anything made since stays, and nothing is
 * deleted (a series' changed times are replaced by the backup's).
 * Items in a team the user has left go to Personal. One transaction: it all
 * lands, or nothing does.
 */
export async function restoreBackup(
  userId: string,
  data: z.infer<typeof backupSchema>,
): Promise<BackupCounts> {
  return db.transaction(async (tx) => {
    const memberships = await tx
      .select({ organizationId: member.organizationId })
      .from(member)
      .where(eq(member.userId, userId));
    const teams = new Set(memberships.map((m) => m.organizationId));
    const space = (orgId: string | null) =>
      orgId && teams.has(orgId) ? orgId : null;

    // Notes.
    const noteIds = idMapFor(
      userId,
      data.notes.map((n) => n.id),
      await owners(
        tx,
        note,
        data.notes.map((n) => n.id),
      ),
    );
    for (const part of chunks(data.notes)) {
      await tx
        .insert(note)
        .values(
          part.map((n) => ({
            id: noteIds.get(n.id) as string,
            userId,
            organizationId: space(n.organizationId),
            title: n.title,
            content: n.content,
            deletedAt: when(n.deletedAt),
            createdAt: when(n.createdAt) ?? undefined,
          })),
        )
        .onConflictDoUpdate({
          target: note.id,
          set: {
            organizationId: excluded("organization_id"),
            title: excluded("title"),
            content: excluded("content"),
            deletedAt: excluded("deleted_at"),
            updatedAt: new Date(),
          },
          setWhere: eq(note.userId, userId),
        });
    }

    // Docs: rows first without parents, then the tree on top.
    const docIds = idMapFor(
      userId,
      data.docs.map((d) => d.id),
      await docOwners(
        tx,
        userId,
        data.docs.map((d) => d.id),
      ),
    );
    for (const part of chunks(data.docs)) {
      await tx
        .insert(doc)
        .values(
          part.map((d) => {
            const organizationId = space(d.organizationId);
            return {
              id: docIds.get(d.id) as string,
              userId,
              organizationId,
              parentId: null,
              title: d.title,
              content: d.content,
              isFolder: d.isFolder,
              position: d.position,
              fromNote: d.fromNote,
              teamAccess: organizationId ? d.teamAccess : ("none" as const),
              deletedAt: when(d.deletedAt),
              createdAt: when(d.createdAt) ?? undefined,
            };
          }),
        )
        .onConflictDoUpdate({
          target: doc.id,
          // The public link isn't touched: a restore never turns one on.
          set: {
            organizationId: excluded("organization_id"),
            parentId: null,
            title: excluded("title"),
            content: excluded("content"),
            isFolder: excluded("is_folder"),
            position: excluded("position"),
            fromNote: excluded("from_note_title"),
            teamAccess: excluded("team_access"),
            deletedAt: excluded("deleted_at"),
            updatedAt: new Date(),
          },
          setWhere: eq(doc.userId, userId),
        });
    }
    await restoreDocTree(tx, userId, data.docs, docIds);

    // Reminders, linked to the restored (or still existing) note or doc.
    const reminderIds = idMapFor(
      userId,
      data.reminders.map((r) => r.id),
      await owners(
        tx,
        reminder,
        data.reminders.map((r) => r.id),
      ),
    );
    const linkedNotes = await ownNotes(
      tx,
      userId,
      data.reminders.flatMap((r) =>
        r.noteId ? [noteIds.get(r.noteId) ?? r.noteId] : [],
      ),
    );
    const linkedDocs = await openableDocs(
      tx,
      userId,
      data.reminders.flatMap((r) =>
        r.docId ? [docIds.get(r.docId) ?? r.docId] : [],
      ),
    );
    const link = (
      value: string | null,
      ids: Map<string, string>,
      found: Set<string>,
    ) => {
      const mapped = value ? (ids.get(value) ?? value) : null;
      return mapped && found.has(mapped) ? mapped : null;
    };
    for (const part of chunks(data.reminders)) {
      await tx
        .insert(reminder)
        .values(
          part.map((r) => ({
            id: reminderIds.get(r.id) as string,
            userId,
            organizationId: space(r.organizationId),
            title: r.title,
            notes: r.notes,
            noteId: link(r.noteId, noteIds, linkedNotes),
            docId: link(r.docId, docIds, linkedDocs),
            avatar: r.avatar,
            avatarColor: r.avatarColor,
            dueAt: when(r.dueAt),
            remindAt: when(r.remindAt),
            notifiedAt: when(r.notifiedAt),
            completedAt: when(r.completedAt),
            repeat: (r.repeat ?? null) as Repeat | null,
            timeZone: r.timeZone,
            repeatUntil: when(r.repeatUntil),
            repeatCount: r.repeatCount,
            remind: r.remind,
            position: r.position,
            deletedAt: when(r.deletedAt),
            createdAt: when(r.createdAt) ?? undefined,
          })),
        )
        .onConflictDoUpdate({
          target: reminder.id,
          set: Object.fromEntries([
            ...[
              "organization_id",
              "title",
              "notes",
              "note_id",
              "doc_id",
              "avatar",
              "avatar_color",
              "due_at",
              "remind_at",
              "notified_at",
              "completed_at",
              "repeat",
              "time_zone",
              "repeat_until",
              "repeat_count",
              "remind",
              "position",
              "deleted_at",
            ].map((column) => [camel(column), excluded(column)]),
            ["updatedAt", new Date()],
          ]),
          setWhere: eq(reminder.userId, userId),
        });
    }
    // A series' changed times are replaced by the backup's, so changes made
    // since (a time moved or checked off later) don't outlive the restore.
    const restoredReminders = [...reminderIds.values()];
    for (const part of chunks(restoredReminders)) {
      await tx
        .delete(reminderOccurrence)
        .where(
          and(
            inArray(reminderOccurrence.reminderId, part),
            eq(reminderOccurrence.userId, userId),
          ),
        );
    }
    const occurrences = data.occurrences.filter((o) =>
      reminderIds.has(o.reminderId),
    );
    for (const part of chunks(occurrences)) {
      await tx
        .insert(reminderOccurrence)
        .values(
          part.map((o) => ({
            reminderId: reminderIds.get(o.reminderId) as string,
            userId,
            occursAt: new Date(o.occursAt),
            title: o.title,
            notes: o.notes,
            dueAt: when(o.dueAt),
            remind: o.remind,
            remindAt: when(o.remindAt),
            notifiedAt: when(o.notifiedAt),
            completedAt: when(o.completedAt),
            deletedAt: when(o.deletedAt),
          })),
        )
        .onConflictDoUpdate({
          target: [reminderOccurrence.reminderId, reminderOccurrence.occursAt],
          set: Object.fromEntries(
            [
              "title",
              "notes",
              "due_at",
              "remind",
              "remind_at",
              "notified_at",
              "completed_at",
              "deleted_at",
            ].map((column) => [camel(column), excluded(column)]),
          ),
        });
    }

    // Categories match by name (ignoring case); missing ones come back.
    const current = await tx
      .select({ id: category.id, name: category.name })
      .from(category)
      .where(eq(category.userId, userId));
    const byName = new Map(current.map((c) => [c.name.toLowerCase(), c.id]));
    const categoryIds = new Map<string, string>();
    for (const c of data.categories) {
      let target = byName.get(c.name.toLowerCase());
      if (!target) {
        target = crypto.randomUUID();
        await tx.insert(category).values({
          id: target,
          userId,
          name: c.name,
          color: c.color,
          icon: c.icon ?? null,
          position: c.position,
        });
        byName.set(c.name.toLowerCase(), target);
      }
      categoryIds.set(c.id, target);
    }
    const links = data.itemCategories.flatMap((l) => {
      const categoryId = categoryIds.get(l.categoryId);
      const noteId = l.noteId ? noteIds.get(l.noteId) : null;
      const docId = l.docId ? docIds.get(l.docId) : null;
      const reminderId = l.reminderId ? reminderIds.get(l.reminderId) : null;
      if (!categoryId || !(noteId || docId || reminderId)) return [];
      return [
        {
          userId,
          categoryId,
          noteId: noteId ?? null,
          docId: docId ?? null,
          reminderId: reminderId ?? null,
        },
      ];
    });
    for (const part of chunks(links)) {
      await tx.insert(itemCategory).values(part).onConflictDoNothing();
    }

    const pins = data.stars.flatMap((s) => {
      const itemId = (s.kind === "note" ? noteIds : docIds).get(s.itemId);
      return itemId ? [{ userId, kind: s.kind, itemId }] : [];
    });
    for (const part of chunks(pins)) {
      await tx.insert(star).values(part).onConflictDoNothing();
    }

    return {
      notes: live(data.notes),
      docs: live(data.docs),
      reminders: live(data.reminders),
      categories: data.categories.length,
    };
  });
}

function camel(column: string) {
  return column.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());
}

/**
 * Puts each restored doc back under its parent: one from the backup, or one
 * still there in the same space. A parent that would make a loop (the tree
 * changed since) is dropped, leaving the doc at the top.
 */
async function restoreDocTree(
  tx: Tx,
  userId: string,
  docs: z.infer<typeof backupSchema>["docs"],
  ids: Map<string, string>,
) {
  const outside = await tx
    .select({ id: doc.id, organizationId: doc.organizationId })
    .from(doc)
    .where(
      inArray(doc.id, [
        ...new Set(
          docs.flatMap((d) =>
            d.parentId ? [ids.get(d.parentId) ?? d.parentId] : [],
          ),
        ),
      ]),
    );
  const spaceOf = new Map(outside.map((d) => [d.id, d.organizationId]));
  const restored = await tx
    .select({ id: doc.id, organizationId: doc.organizationId })
    .from(doc)
    .where(inArray(doc.id, [...ids.values()]));
  const ownSpace = new Map(restored.map((d) => [d.id, d.organizationId]));

  // A doc outside the backup has to be one the user can add to.
  const own = new Set(ids.values());
  for (const parent of [...spaceOf.keys()]) {
    if (own.has(parent)) continue;
    const found = await getDocAccess(parent, userId);
    if (!found || !canEdit(found.access)) spaceOf.delete(parent);
  }

  for (const d of docs) {
    if (!d.parentId) continue;
    const self = ids.get(d.id) as string;
    const parent = ids.get(d.parentId) ?? d.parentId;
    if (!spaceOf.has(parent) || spaceOf.get(parent) !== ownSpace.get(self)) {
      continue;
    }
    await tx.update(doc).set({ parentId: parent }).where(eq(doc.id, self));
  }

  const restoredIds = [...ids.values()];
  if (!restoredIds.length) return;
  const looped = await tx.execute<{ id: string }>(sql`
    with recursive up(start, id, depth) as (
      select d.id, d.parent_id, 1 from doc d
      where d.id in (${sql.join(
        restoredIds.map((value) => sql`${value}`),
        sql`, `,
      )})
        and d.parent_id is not null
      union all
      select up.start, d.parent_id, up.depth + 1 from up
      join doc d on d.id = up.id
      where d.parent_id is not null and up.id <> up.start and up.depth < 500
    )
    select distinct start as id from up where id = start
  `);
  const loop = looped.rows.map((row) => row.id);
  if (loop.length) {
    await tx.update(doc).set({ parentId: null }).where(inArray(doc.id, loop));
  }
}
