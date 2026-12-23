import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { doc, note, star } from "@/db/schema";
import { listSharedWithMe, type SearchHit, searchContent } from "@/lib/docs";

export type SearchResult = SearchHit & {
  starred: boolean;
  /** A doc someone else shared with the user. */
  shared: boolean;
  /** First lines of the body, for the palette's preview pane. */
  preview: string;
};

function firstLines(content: string) {
  return content
    .split("\n")
    .map((line) => line.replace(/^#+\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 6)
    .join("\n")
    .slice(0, 480);
}

/** Search hits flagged with starred / shared-with-me, optionally with a body preview. */
export async function searchWithFlags(
  userId: string,
  query: string,
  limit: number,
  withPreview = false,
): Promise<SearchResult[]> {
  const hits = await searchContent(userId, query, limit);
  if (!hits.length) return [];
  const noteIds = hits.filter((h) => h.kind === "note").map((h) => h.id);
  const docIds = hits.filter((h) => h.kind === "doc").map((h) => h.id);
  const [stars, shared, notes, docs] = await Promise.all([
    db
      .select({ kind: star.kind, itemId: star.itemId })
      .from(star)
      .where(
        and(
          eq(star.userId, userId),
          inArray(
            star.itemId,
            hits.map((h) => h.id),
          ),
        ),
      ),
    docIds.length ? listSharedWithMe(userId) : [],
    withPreview && noteIds.length
      ? db
          .select({ id: note.id, content: note.content })
          .from(note)
          .where(inArray(note.id, noteIds))
      : [],
    withPreview && docIds.length
      ? db
          .select({ id: doc.id, content: doc.content })
          .from(doc)
          .where(inArray(doc.id, docIds))
      : [],
  ]);
  const starredKeys = new Set(stars.map((s) => `${s.kind}:${s.itemId}`));
  const sharedIds = new Set(shared.map((s) => s.id));
  const previews = new Map<string, string>();
  for (const n of notes) previews.set(`note:${n.id}`, firstLines(n.content));
  for (const d of docs) previews.set(`doc:${d.id}`, firstLines(d.content));
  return hits.map((hit) => ({
    ...hit,
    starred: starredKeys.has(`${hit.kind}:${hit.id}`),
    shared: hit.kind === "doc" && sharedIds.has(hit.id),
    preview: previews.get(`${hit.kind}:${hit.id}`) ?? hit.snippet,
  }));
}
