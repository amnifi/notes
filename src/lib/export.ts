import { and, eq, inArray, isNull } from "drizzle-orm";
import { strToU8 } from "fflate";
import { db } from "@/db";
import { doc, note, organization } from "@/db/schema";
import { ownsDoc } from "@/lib/doc-access";

/** Safe as a file or folder name on Windows, macOS and Linux. */
function fileName(title: string) {
  const name = title
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, "-")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 120);
  return !name || name === "untitled" ? "Untitled" : name;
}

/** Hands out unique paths: a second "Ideas.md" in a folder becomes "Ideas 2.md". */
function uniquePaths() {
  const taken = new Set<string>();
  return (folder: string, name: string) => {
    let path = `${folder}/${name}`;
    for (let n = 2; taken.has(path.toLowerCase()); n++) {
      path = `${folder}/${name} ${n}`;
    }
    taken.add(path.toLowerCase());
    return path;
  };
}

/**
 * Everything a user wrote, as plain Markdown files keyed by path: notes in
 * `Notes/`, their docs in `Docs/` (or a folder per team) laid out like the
 * tree, Obsidian-style: `Parent.md` beside a `Parent/` folder of its
 * sub-docs. Bodies are the stored Markdown, properties included. The export
 * download and every Drive backup carry these.
 */
export async function markdownExportFiles(userId: string) {
  const [notes, docs] = await Promise.all([
    db
      .select({ title: note.title, content: note.content })
      .from(note)
      .where(and(eq(note.userId, userId), isNull(note.deletedAt))),
    db
      .select({
        id: doc.id,
        parentId: doc.parentId,
        organizationId: doc.organizationId,
        title: doc.title,
        content: doc.content,
        isFolder: doc.isFolder,
        position: doc.position,
      })
      .from(doc)
      .where(
        and(eq(doc.userId, userId), ownsDoc(userId), isNull(doc.deletedAt)),
      ),
  ]);
  const orgIds = [
    ...new Set(
      docs.flatMap((d) => (d.organizationId ? [d.organizationId] : [])),
    ),
  ];
  const orgs = orgIds.length
    ? await db
        .select({ id: organization.id, name: organization.name })
        .from(organization)
        .where(inArray(organization.id, orgIds))
    : [];
  const orgName = new Map(orgs.map((o) => [o.id, fileName(o.name)]));

  const files: Record<string, Uint8Array> = {};
  const place = uniquePaths();
  for (const n of notes) {
    files[`${place("Notes", fileName(n.title))}.md`] = strToU8(n.content);
  }

  // Sub-docs under a parent you didn't write go to the top of their space.
  const byId = new Map(docs.map((d) => [d.id, d]));
  const children = new Map<string | null, typeof docs>();
  for (const d of docs) {
    const parent = d.parentId && byId.has(d.parentId) ? d.parentId : null;
    children.set(parent, [...(children.get(parent) ?? []), d]);
  }
  function write(
    parentId: string | null,
    folderOf: (d: (typeof docs)[number]) => string,
  ) {
    const kids = (children.get(parentId) ?? []).sort(
      (a, b) => a.position - b.position,
    );
    for (const d of kids) {
      const path = place(folderOf(d), fileName(d.title));
      // A folder is only a directory in the export; it has no page.
      if (!d.isFolder) files[`${path}.md`] = strToU8(d.content);
      write(d.id, () => path);
    }
  }
  write(null, (d) =>
    d.organizationId ? (orgName.get(d.organizationId) ?? "Team") : "Docs",
  );

  return files;
}
