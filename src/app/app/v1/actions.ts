"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { type SearchResult, searchWithFlags } from "@/app/app/v1/search/data";
import { db } from "@/db";
import { star } from "@/db/schema";
import { setStarred } from "@/lib/docs";
import { getCurrentUser } from "@/lib/session";

const kindSchema = z.enum(["note", "doc"]);

/** Stars or unstars an item the caller can open. Returns the new state. */
export async function toggleStar(kind: "note" | "doc", itemId: string) {
  const user = await getCurrentUser();
  const k = kindSchema.parse(kind);
  const id = z.string().min(1).parse(itemId);
  const [existing] = await db
    .select()
    .from(star)
    .where(and(eq(star.userId, user.id), eq(star.kind, k), eq(star.itemId, id)))
    .limit(1);
  const pinned = await setStarred(user.id, k, id, !existing);
  refresh();
  return pinned;
}

/** Search for the command menu: hits with starred/shared flags and a preview. */
export async function searchAction(query: string): Promise<SearchResult[]> {
  const user = await getCurrentUser();
  return searchWithFlags(user.id, z.string().max(200).parse(query), 12, true);
}
