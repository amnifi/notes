"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createdDocId } from "@/lib/doc-mutations";
import {
  findLinkTargets,
  type LinkTarget,
  listTags,
  resolveTitle,
} from "@/lib/links";
import { sectionOf } from "@/lib/markdown-syntax";
import { getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";

const titleSchema = z.string().max(500);

/** Titles for the `[[` menu. */
export async function linkTargetsAction(query: string): Promise<LinkTarget[]> {
  const user = await getCurrentUser();
  return findLinkTargets(user.id, titleSchema.parse(query));
}

/** The most used tags in the active space, for the Notes library panel. */
export async function topTagsAction(limit = 12) {
  const user = await getCurrentUser();
  const tags = await listTags(user.id, await getActiveSpace());
  return tags.slice(0, Math.min(Math.max(limit, 1), 50));
}

/** Where a `[[title]]` goes; null when nothing has that title. */
export async function resolveLinkAction(
  title: string,
): Promise<LinkTarget | null> {
  const user = await getCurrentUser();
  const found = await resolveTitle(user.id, titleSchema.parse(title));
  return found ? { kind: found.kind, id: found.id, title: found.title } : null;
}

export type EmbedResult =
  | { found: false }
  | (LinkTarget & { found: true; content: string; missingSection: boolean });

/** The Markdown an `![[title#section]]` shows. */
export async function embedAction(
  title: string,
  anchor: string | null,
): Promise<EmbedResult> {
  const user = await getCurrentUser();
  const found = await resolveTitle(user.id, titleSchema.parse(title));
  if (!found) return { found: false };
  const section = sectionOf(
    found.content,
    anchor ? titleSchema.parse(anchor) : null,
  );
  return {
    found: true,
    kind: found.kind,
    id: found.id,
    title: found.title,
    content: section ?? found.content,
    missingSection: section === null,
  };
}

/** A root doc named after an unresolved link; returns its id. */
export async function createLinkedDocAction(title: string) {
  const user = await getCurrentUser();
  const name = titleSchema.parse(title).trim() || "untitled";
  const id = await createdDocId(user.id, await getActiveSpace(), null, {
    title: name,
  });
  refresh();
  return id;
}
