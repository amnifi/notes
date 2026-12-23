import { tool } from "ai";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { doc, note } from "@/db/schema";
import { BATCH_MAX, batchIds, eachItem } from "@/lib/assistant-batch";
import { PLAN_TOOL } from "@/lib/assistant-tool-names";
import { canEdit, getDocAccess } from "@/lib/doc-access";
import {
  createdDocId,
  moveDocTo,
  moveTargetsFor,
  restoreDocTree,
  trashDocTree,
} from "@/lib/doc-mutations";
import {
  listDocTree,
  listStarred,
  listTrash,
  searchContent,
  setStarred,
} from "@/lib/docs";
import type { KnownLinks } from "@/lib/known-links";
import { listTagged, listTags } from "@/lib/links";
import {
  getNote,
  insertNote,
  listNotes,
  moveNoteToTrash,
  promoteNoteToDoc,
  restoreNoteFromTrash,
} from "@/lib/notes";
import type { Space } from "@/lib/space";
import { readWebPage, WebPageError } from "@/lib/web-page";
import {
  SEARCH_CATEGORIES,
  SEARCH_TIME_RANGES,
  searchWeb,
  WebSearchError,
  type WebSearchTarget,
} from "@/lib/web-search";

export { CONFIRMED_TOOLS } from "@/lib/assistant-tool-names";

/** Longest body a read tool hands the model; the rest is cut. */
const READ_MAX = 60_000;

const id = z.string().min(1).max(100);

/** Most notes or docs one read call opens. */
const READ_BATCH_MAX = 10;

/** Each body's part of the read budget when several are read at once. */
const readShare = (count: number) => Math.floor(READ_MAX / count);

function clip(content: string, max = READ_MAX) {
  return content.length > max
    ? { content: content.slice(0, max), truncated: true }
    : { content, truncated: false };
}

/**
 * Server-only: the assistant's read tools, scoped to one user and their
 * active space. Every lookup goes through the same access checks as pages.
 */
export function readTools(userId: string, space: Space) {
  return {
    search_workspace: tool({
      description:
        "Search the user's notes and docs by title and body text. Returns matches with a snippet, newest first.",
      inputSchema: z.object({
        query: z.string().min(1).max(200).describe("Words to look for."),
        limit: z.number().int().min(1).max(30).optional(),
      }),
      execute: async ({ query, limit }) => {
        const hits = await searchContent(userId, query, limit ?? 10);
        return hits.map((hit) => ({
          kind: hit.kind,
          id: hit.id,
          title: hit.title,
          snippet: hit.snippet,
          updatedAt: hit.updatedAt.toISOString(),
        }));
      },
    }),

    list_docs: tool({
      description:
        "List every doc and folder in the user's current space as a flat tree: id, title, parentId (null for top-level ones) and folder (true for a folder, which only groups docs and has no body).",
      inputSchema: z.object({}),
      execute: async () => listDocTree(userId, space),
    }),

    move_targets: tool({
      description:
        "Where one or more docs can be moved, like the app's \"Move to…\" picker: for each doc, its current parentId, whether the user may change its parent (only its author can; editors can only reorder among siblings), and every doc in its space it could go inside (never itself or its own sub-docs) as a flat tree of id, title and parentId. Use it before move_doc when the destination is unclear or the doc may not be the user's.",
      inputSchema: z.object({ ids: batchIds(id, READ_BATCH_MAX) }),
      execute: async ({ ids }) =>
        eachItem(
          ids,
          (docId) => docId,
          async (docId) => {
            const [targets, found] = await Promise.all([
              moveTargetsFor(userId, docId),
              getDocAccess(docId, userId),
            ]);
            if (!targets || !found) {
              return { error: "No doc with that id, or you can't edit it." };
            }
            return {
              id: docId,
              title: found.doc.title,
              url: docUrl(docId),
              parentId: targets.parentId,
              canChangeParent: targets.canReparent,
              targets: targets.canReparent ? targets.nodes : [],
            };
          },
        ),
    }),

    list_notes: tool({
      description:
        "List the user's notes in their current space (shown as Notes in the app), most recently edited first.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(100).optional(),
      }),
      execute: async ({ limit }) => {
        const notes = await listNotes(userId, space, limit ?? 30);
        return notes.map((n) => ({
          id: n.id,
          title: n.title,
          updatedAt: n.updatedAt.toISOString(),
        }));
      },
    }),

    read_doc: tool({
      description:
        "Read one or more docs' full Markdown, with each one's path of parent docs and whether the user can edit it. Long bodies are cut to share the read budget.",
      inputSchema: z.object({ ids: batchIds(id, READ_BATCH_MAX) }),
      execute: async ({ ids }) => {
        const share = readShare(ids.length);
        return eachItem(
          ids,
          (docId) => docId,
          async (docId) => {
            const found = await getDocAccess(docId, userId);
            if (!found) return { error: "No doc with that id, or no access." };
            if (found.doc.isFolder) {
              return {
                id: docId,
                title: found.doc.title,
                folder: true,
                url: docUrl(docId),
                note: "This is a folder: it has no body. list_docs shows what's in it.",
              };
            }
            return {
              id: docId,
              title: found.doc.title,
              path: [...found.chain]
                .reverse()
                .slice(0, -1)
                .map((d) => d.title),
              access: found.access,
              updatedAt: found.doc.updatedAt.toISOString(),
              ...clip(found.doc.content, share),
            };
          },
        );
      },
    }),

    read_note: tool({
      description:
        "Read one or more notes' full Markdown. Long bodies are cut to share the read budget.",
      inputSchema: z.object({ ids: batchIds(id, READ_BATCH_MAX) }),
      execute: async ({ ids }) => {
        const share = readShare(ids.length);
        return eachItem(
          ids,
          (noteId) => noteId,
          async (noteId) => {
            const found = await getNote(noteId, userId);
            if (!found) return { error: "No note with that id." };
            return {
              id: noteId,
              title: found.title,
              updatedAt: found.updatedAt.toISOString(),
              ...clip(found.content, share),
            };
          },
        );
      },
    }),

    list_pinned: tool({
      description:
        "List the notes and docs the user pinned (shown under Pinned), newest pin first.",
      inputSchema: z.object({}),
      execute: async () => {
        const items = await listStarred(userId);
        return items.map((item) => ({
          kind: item.kind,
          id: item.id,
          title: item.title,
          updatedAt: item.updatedAt.toISOString(),
        }));
      },
    }),

    list_tags: tool({
      description:
        "List every #tag in the user's notes and docs in their current space (inline or in properties) with how many pages use it, most used first.",
      inputSchema: z.object({}),
      execute: async () => listTags(userId, space),
    }),

    list_tagged: tool({
      description:
        "List the notes and docs in the current space with a #tag, nested tags included (#work finds #work/meetings).",
      inputSchema: z.object({
        tag: z
          .string()
          .trim()
          .min(1)
          .max(200)
          .describe("The tag, with or without #."),
      }),
      execute: async ({ tag }) => {
        const items = await listTagged(userId, space, tag.toLowerCase());
        return items.map((item) => ({
          kind: item.kind,
          id: item.id,
          title: item.title,
        }));
      },
    }),

    list_trash: tool({
      description:
        "List the user's notes and docs in Trash, most recently trashed first. Sub-docs trashed with a doc are counted under it.",
      inputSchema: z.object({}),
      execute: async () => {
        const items = await listTrash(userId);
        return items.map((item) => ({
          kind: item.kind,
          id: item.id,
          title: item.title,
          deletedAt: item.deletedAt.toISOString(),
          subDocs: item.nested,
        }));
      },
    }),
  };
}

const title = z.string().trim().min(1).max(300);
const content = z
  .string()
  .max(500_000)
  .optional()
  .describe("Body in the editor's Markdown (see Editor components).");

/** Shown in the confirmation; the id decides what is trashed. */
const confirmTitle = z
  .string()
  .max(300)
  .describe("Its title, shown to the user when confirming.");

/** Titles for a batch's confirmation, in the same order as its ids. */
const confirmTitles = z
  .array(z.string().max(300))
  .max(BATCH_MAX)
  .describe(
    "Their titles, in the same order as ids, shown to the user when confirming.",
  );

const BODY_EDIT_ACTIONS = [
  "append",
  "prepend",
  "replace_text",
  "replace_all",
] as const;

const bodyEdit = z.object({
  id,
  title: confirmTitle,
  action: z
    .enum(BODY_EDIT_ACTIONS)
    .describe(
      "append adds to the end, prepend to the top (after any properties), replace_text swaps one exact passage, replace_all rewrites the whole body (pass lastLine).",
    ),
  markdown: z
    .string()
    .max(500_000)
    .describe(
      "The new content in the editor's Markdown; empty with replace_text deletes the passage.",
    ),
  find: z
    .string()
    .min(1)
    .max(100_000)
    .optional()
    .describe(
      "For replace_text: the exact text to replace, copied from read_doc or read_note. It must appear once.",
    ),
  lastLine: z
    .string()
    .max(10_000)
    .optional()
    .describe(
      "For replace_all: the current body's last non-empty line, copied exactly from read_doc or read_note. A read that came back truncated doesn't show it: read that one on its own first.",
    ),
});

type BodyEdit = z.infer<typeof bodyEdit>;

/** Properties block at the top of a body, kept first by prepend. */
const PROPERTIES = /^---\n[\s\S]*?\n---\n?/;

/** The body's last non-empty line, trimmed; "" for an empty body. */
function lastLineOf(body: string) {
  const lines = body.trimEnd().split("\n");
  return (lines[lines.length - 1] ?? "").trim();
}

/** The body after an edit, or why it can't be applied. */
function editedBody(
  body: string,
  { action, markdown, find, lastLine }: BodyEdit,
): { content: string } | { error: string } {
  const join = (a: string, b: string) =>
    a.trim() && b.trim() ? `${a.trimEnd()}\n\n${b.trimStart()}` : a + b;
  switch (action) {
    case "append":
      return { content: join(body, markdown) };
    case "prepend": {
      const head = body.match(PROPERTIES)?.[0] ?? "";
      const rest = join(markdown, body.slice(head.length));
      return { content: head ? `${head.trimEnd()}\n${rest}` : rest };
    }
    case "replace_all":
      // The read tools cut long bodies, so a rewrite could drop the rest.
      if (body.length > READ_MAX) {
        return {
          error:
            "It's too long to rewrite in one go; change it with replace_text instead.",
        };
      }
      // A batch read cuts each body shorter still. Asking for the last line
      // proves the rewrite was based on all of it, even when it runs after
      // the user confirms, in a later request.
      if (lastLineOf(body) && (lastLine ?? "").trim() !== lastLineOf(body)) {
        return {
          error:
            "lastLine doesn't match the end of the current body, so the rewrite could drop text you didn't see. Read it on its own (one id), then pass its exact last line.",
        };
      }
      return { content: markdown };
    case "replace_text": {
      if (!find) return { error: "replace_text needs find." };
      const at = body.indexOf(find);
      if (at < 0) {
        return {
          error:
            "That text isn't in the body; read it again and copy it exactly.",
        };
      }
      if (body.indexOf(find, at + 1) >= 0) {
        return {
          error: "That text appears more than once; include more of it.",
        };
      }
      return {
        content: body.slice(0, at) + markdown + body.slice(at + find.length),
      };
    }
  }
}

/** Most notes or docs one create call adds. */
const CREATE_MAX = 20;
/** Creates have no id yet, so each is told apart by its place. */
const itemKey = (_item: unknown, index: number) => `item ${index + 1}`;

const docUrl = (docId: string) => `/app/docs/${docId}`;
const noteUrl = (noteId: string) => `/app/notes/${noteId}`;

/**
 * Server-only: the assistant's tools that create, rename, move, edit, pin,
 * promote, trash and restore notes and docs, with the same rules as the
 * app's own actions. `openId` is the note or doc in the editor: it changes
 * through the editor tools instead, so a save from the page can't undo it.
 */
export function writeTools(
  userId: string,
  space: Space,
  openId: string | null,
) {
  const isOpen = (itemId: string, instead = "use set_title to rename it") =>
    itemId === openId
      ? { error: `That one is open in the editor; ${instead}.` }
      : null;

  return {
    create_doc: tool({
      description:
        "Create one or more docs or folders, each at the top of the current space or under a parent doc or folder, with an optional body (docs only). Returns each one's id and link.",
      inputSchema: z.object({
        docs: z
          .array(
            z.object({
              title,
              markdown: content,
              parentId: id
                .optional()
                .describe("Doc or folder to nest it under."),
              folder: z
                .boolean()
                .optional()
                .describe(
                  "Make a folder: it only groups docs and folders and has no body.",
                ),
            }),
          )
          .min(1)
          .max(CREATE_MAX),
      }),
      execute: async ({ docs }) =>
        eachItem(
          docs,
          itemKey,
          async ({ title, markdown, parentId, folder }) => {
            const created = await createdDocId(
              userId,
              space,
              parentId ?? null,
              {
                title,
                content: folder ? "" : (markdown ?? ""),
                isFolder: folder ?? false,
              },
            );
            if (!created) {
              return { error: "The user can't add docs under that parent." };
            }
            return { id: created, title, url: docUrl(created) };
          },
        ),
    }),

    create_note: tool({
      description:
        "Create one or more notes (shown in Notes) in the user's current space, each with an optional body. Returns each one's id and link.",
      inputSchema: z.object({
        notes: z
          .array(z.object({ title, markdown: content }))
          .min(1)
          .max(CREATE_MAX),
      }),
      execute: async ({ notes }) =>
        eachItem(notes, itemKey, async ({ title, markdown }) => {
          const created = await insertNote(userId, space, {
            title,
            content: markdown,
          });
          return { id: created, title, url: noteUrl(created) };
        }),
    }),

    rename_doc: tool({
      description: "Rename a doc that isn't the open one.",
      inputSchema: z.object({ id, title }),
      execute: async ({ id: docId, title }) => {
        const open = isOpen(docId);
        if (open) return open;
        const found = await getDocAccess(docId, userId);
        if (!found || !canEdit(found.access)) {
          return { error: "No doc with that id that the user can edit." };
        }
        await db.update(doc).set({ title }).where(eq(doc.id, docId));
        return { id: docId, title, url: docUrl(docId) };
      },
    }),

    rename_note: tool({
      description: "Rename a note that isn't the open one.",
      inputSchema: z.object({ id, title }),
      execute: async ({ id: noteId, title }) => {
        const open = isOpen(noteId);
        if (open) return open;
        const updated = await db
          .update(note)
          .set({ title })
          .where(
            and(
              eq(note.id, noteId),
              eq(note.userId, userId),
              isNull(note.deletedAt),
            ),
          )
          .returning({ id: note.id });
        if (!updated.length) return { error: "No note with that id." };
        return { id: noteId, title, url: noteUrl(noteId) };
      },
    }),

    move_doc: tool({
      description:
        "Move one or more docs in the tree: inside another doc (as its last sub-docs), before or after another doc (to reorder among siblings), or to the top level. Several keep the order given. Their sub-docs move with them. Docs stay in their space; a doc can't go inside its own sub-docs, and only its author can change its parent (editors can only reorder). Returns each doc's new parentId and parentTitle (null for top level).",
      inputSchema: z.object({
        ids: batchIds(id),
        placement: z.enum(["inside", "before", "after", "root"]),
        targetId: id
          .optional()
          .describe("The doc they go inside, before or after; omit for root."),
      }),
      execute: async ({ ids, placement, targetId }) => {
        // "after" chains, so A then B lands as target, A, B.
        let anchor = targetId ?? null;
        return eachItem(
          ids,
          (docId) => docId,
          async (docId) => {
            const moved = await moveDocTo(userId, docId, anchor, placement);
            if (!moved.ok) return { error: moved.error };
            if (placement === "after") anchor = docId;
            const [found, parent] = await Promise.all([
              getDocAccess(docId, userId),
              moved.parentId ? getDocAccess(moved.parentId, userId) : null,
            ]);
            return {
              id: docId,
              title: found?.doc.title ?? "",
              url: docUrl(docId),
              parentId: moved.parentId,
              parentTitle: parent?.doc.title ?? null,
            };
          },
        );
      },
    }),

    trash_doc: tool({
      description:
        "Move one or more docs, with all their sub-docs, to Trash (restorable from Trash). Only a doc's owner can. The user is asked to confirm once for the whole batch.",
      inputSchema: z.object({ ids: batchIds(id), titles: confirmTitles }),
      execute: async ({ ids }) =>
        eachItem(
          ids,
          (docId) => docId,
          async (docId) => {
            const trashed = await trashDocTree(userId, docId);
            if (!trashed)
              return { error: "Only the doc's owner can trash it." };
            return {
              id: docId,
              title: trashed.title,
              parentUrl: trashed.parentId
                ? docUrl(trashed.parentId)
                : "/app/docs",
            };
          },
        ),
    }),

    trash_note: tool({
      description:
        "Move one or more notes to Trash (restorable from Trash). The user is asked to confirm once for the whole batch.",
      inputSchema: z.object({ ids: batchIds(id), titles: confirmTitles }),
      execute: async ({ ids }) =>
        eachItem(
          ids,
          (noteId) => noteId,
          async (noteId) => {
            const trashed = await moveNoteToTrash(userId, noteId);
            if (trashed === null) return { error: "No note with that id." };
            return { id: noteId, title: trashed, parentUrl: "/app/notes" };
          },
        ),
    }),

    restore_doc: tool({
      description:
        "Restore one or more docs from Trash, with the sub-docs trashed along with them. A doc whose parent is still in Trash comes back at the top level. Only a doc's owner can.",
      inputSchema: z.object({ ids: batchIds(id) }),
      execute: async ({ ids }) =>
        eachItem(
          ids,
          (docId) => docId,
          async (docId) => {
            const restored = await restoreDocTree(userId, docId);
            if (!restored) {
              return { error: "No doc in the user's Trash with that id." };
            }
            return { id: docId, title: restored.title, url: docUrl(docId) };
          },
        ),
    }),

    restore_note: tool({
      description: "Restore one or more notes from Trash to Notes.",
      inputSchema: z.object({ ids: batchIds(id) }),
      execute: async ({ ids }) =>
        eachItem(
          ids,
          (noteId) => noteId,
          async (noteId) => {
            const restored = await restoreNoteFromTrash(userId, noteId);
            if (restored === null) {
              return { error: "No note in Trash with that id." };
            }
            return { id: noteId, title: restored, url: noteUrl(noteId) };
          },
        ),
    }),

    set_pinned: tool({
      description:
        "Pin or unpin one or more notes and docs (pinned pages are listed under Pinned in the sidebar).",
      inputSchema: z.object({
        items: z
          .array(z.object({ kind: z.enum(["note", "doc"]), id }))
          .min(1)
          .max(BATCH_MAX),
        pinned: z.boolean(),
      }),
      execute: async ({ items, pinned }) =>
        eachItem(
          items,
          ({ kind, id: itemId }) => `${kind}:${itemId}`,
          async ({ kind, id: itemId }) => {
            const now = await setStarred(userId, kind, itemId, pinned);
            if (pinned && !now) return { error: `No ${kind} with that id.` };
            const found =
              kind === "note"
                ? await getNote(itemId, userId)
                : (await getDocAccess(itemId, userId))?.doc;
            return {
              id: itemId,
              kind,
              title: found?.title ?? "",
              pinned: now,
              url: kind === "note" ? noteUrl(itemId) : docUrl(itemId),
            };
          },
        ),
    }),

    promote_note: tool({
      description:
        'Turn one or more notes into docs at the top of the current space ("Add to Docs"). It\'s a move: each note leaves Notes, keeping its title and body. Returns the new docs.',
      inputSchema: z.object({ ids: batchIds(id) }),
      execute: async ({ ids }) =>
        eachItem(
          ids,
          (noteId) => noteId,
          async (noteId) => {
            const open = isOpen(
              noteId,
              "ask the user to choose Add to Docs in its menu",
            );
            if (open) return open;
            const created = await promoteNoteToDoc(userId, noteId, space);
            if (!created) return { error: "No note with that id." };
            return {
              id: created.id,
              noteId,
              title: created.title,
              url: docUrl(created.id),
            };
          },
        ),
    }),

    edit_doc: tool({
      description:
        "Change the body of a doc that isn't the open one: append, prepend, replace one exact passage, or rewrite it all. Read it first. replace_all asks the user to confirm.",
      inputSchema: bodyEdit,
      execute: async (input) => {
        const open = isOpen(input.id, "use the edit tools instead");
        if (open) return open;
        const found = await getDocAccess(input.id, userId);
        if (!found || !canEdit(found.access)) {
          return { error: "No doc with that id that the user can edit." };
        }
        if (found.doc.isFolder) {
          return { error: "That's a folder; it has no body to edit." };
        }
        const next = editedBody(found.doc.content, input);
        if ("error" in next) return next;
        await db
          .update(doc)
          .set({ content: next.content })
          .where(eq(doc.id, input.id));
        return {
          id: input.id,
          title: found.doc.title,
          action: input.action,
          url: docUrl(input.id),
        };
      },
    }),

    edit_note: tool({
      description:
        "Change the body of a note that isn't the open one: append, prepend, replace one exact passage, or rewrite it all. Read it first. replace_all asks the user to confirm.",
      inputSchema: bodyEdit,
      execute: async (input) => {
        const open = isOpen(input.id, "use the edit tools instead");
        if (open) return open;
        const found = await getNote(input.id, userId);
        if (!found) return { error: "No note with that id." };
        const next = editedBody(found.content, input);
        if ("error" in next) return next;
        await db
          .update(note)
          .set({ content: next.content })
          .where(and(eq(note.id, input.id), eq(note.userId, userId)));
        return {
          id: input.id,
          title: found.title,
          action: input.action,
          url: noteUrl(input.id),
        };
      },
    }),
  };
}

/**
 * Server-only: search through the user's own SearXNG and read the pages it
 * finds. Offered only when the user turned web search on for the chat.
 * Results are added to `links`, whose pages read without asking first.
 */
export function webTools(target: WebSearchTarget, links?: KnownLinks) {
  return {
    web_search: tool({
      description:
        "Search the web. Returns results with title, url, snippet and date. Use for anything current or not in the user's notes.",
      inputSchema: z.object({
        query: z.string().min(1).max(300),
        categories: z.array(z.enum(SEARCH_CATEGORIES)).max(4).optional(),
        timeRange: z.enum(SEARCH_TIME_RANGES).optional(),
      }),
      execute: async ({ query, categories, timeRange }) => {
        try {
          const answer = await searchWeb(target, {
            query,
            categories,
            timeRange,
          });
          for (const { url } of answer.results) links?.add(url);
          return answer;
        } catch (error) {
          if (error instanceof WebSearchError) return { error: error.message };
          throw error;
        }
      },
    }),

    read_page: tool({
      description:
        "Read a public web page as plain text, e.g. a search result worth more than its snippet.",
      inputSchema: z.object({ url: z.string().url().max(2000) }),
      execute: async ({ url }) => {
        try {
          return await readWebPage(url);
        } catch (error) {
          if (error instanceof WebPageError) return { error: error.message };
          throw error;
        }
      },
    }),
  };
}

/**
 * The assistant's checklist for a request of several steps. Nothing runs on
 * the server: the panel draws the latest call as the plan.
 */
export function planTools() {
  return {
    [PLAN_TOOL]: tool({
      description:
        "Show the user a checklist for a request with three or more steps. Call it first with every step pending, then again each time a step starts or finishes, sending the whole list. Skip it for simple requests.",
      inputSchema: z.object({
        title: z.string().min(1).max(80).describe("What the plan is for."),
        steps: z
          .array(
            z.object({
              text: z.string().min(1).max(160),
              status: z.enum(["pending", "in_progress", "done"]),
            }),
          )
          .min(1)
          .max(12),
      }),
      execute: async ({ steps }) => ({
        done: steps.filter((step) => step.status === "done").length,
        total: steps.length,
      }),
    }),
  };
}
