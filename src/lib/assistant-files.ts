import type { UIMessage } from "ai";
import { readMetadata } from "@/lib/assistant-picks";
import { FILES_PATH } from "@/lib/avatars";
import { getDocAccess } from "@/lib/doc-access";
import { getNote } from "@/lib/notes";
import { getObject } from "@/lib/storage";
import { IMAGE_TYPES } from "@/lib/uploads";

/** Longest body one attached file hands the model; the rest is cut. */
const FILE_MAX = 30_000;

type Loaded = { title: string; content: string } | null;

async function load(userId: string, kind: "note" | "doc", id: string) {
  if (kind === "doc") {
    const found = await getDocAccess(id, userId);
    return found
      ? { title: found.doc.title, content: found.doc.content }
      : null;
  }
  const found = await getNote(id, userId);
  return found ? { title: found.title, content: found.content } : null;
}

function render(
  kind: string,
  id: string,
  token: string | undefined,
  file: Loaded,
) {
  const named = token ? ` token="${token}"` : "";
  if (!file) {
    return `<attached_file kind="${kind}" id="${id}"${named}>Not found, or the user no longer has access.</attached_file>`;
  }
  const cut = file.content.length > FILE_MAX;
  const body = cut ? file.content.slice(0, FILE_MAX) : file.content;
  return [
    `<attached_file kind="${kind}" id="${id}"${named} title="${(file.title || "Untitled").replaceAll('"', "'")}"${cut ? ` truncated="true"` : ""}>`,
    body || "(empty)",
    "</attached_file>",
  ].join("\n");
}

/**
 * Server-only: the messages as the model should see them, with each note or
 * doc the user attached (`/` in the composer) put in front of their message.
 * Read fresh on every request through the usual access checks, so a file the
 * user lost access to reads as gone. The saved chat keeps only the reference.
 */
export async function withAttachedFiles(
  userId: string,
  messages: UIMessage[],
): Promise<UIMessage[]> {
  const cache = new Map<string, Promise<Loaded>>();
  const read = (kind: "note" | "doc", id: string) => {
    const key = `${kind}:${id}`;
    let found = cache.get(key);
    if (!found) {
      found = load(userId, kind, id);
      cache.set(key, found);
    }
    return found;
  };

  return Promise.all(
    messages.map(async (message) => {
      if (message.role !== "user") return message;
      const files = readMetadata(message.metadata).files ?? [];
      if (files.length === 0) return message;
      const blocks = await Promise.all(
        files.map(async ({ kind, id, token }) =>
          render(kind, id, token, await read(kind, id)),
        ),
      );
      return {
        ...message,
        parts: [
          {
            type: "text" as const,
            text: `The user attached these to their message; a /word in it names the file with that token:\n\n${blocks.join("\n\n")}`,
          },
          ...message.parts,
        ],
      };
    }),
  );
}

/** The storage key of one of the user's own uploaded images, else null. */
function ownImageKey(userId: string, url: string) {
  if (!url.startsWith(FILES_PATH)) return null;
  const key = url.slice(FILES_PATH.length);
  return key.startsWith(`images/${userId}/`) && !key.includes("..")
    ? key
    : null;
}

async function imageData(key: string) {
  const object = await getObject(key);
  if (!object || !IMAGE_TYPES.includes(object.contentType)) return null;
  const bytes = Buffer.from(await new Response(object.body).arrayBuffer());
  return `data:${object.contentType};base64,${bytes.toString("base64")}`;
}

/**
 * Server-only: images the user pasted or picked, handed to the model as
 * their bytes. The chat keeps the stored image's private URL, which the
 * model's provider can't reach; anything but the user's own uploads is
 * left out.
 */
export async function withImages(
  userId: string,
  messages: UIMessage[],
): Promise<UIMessage[]> {
  const cache = new Map<string, Promise<string | null>>();
  return Promise.all(
    messages.map(async (message) => {
      if (!message.parts.some((part) => part.type === "file")) return message;
      const parts = await Promise.all(
        message.parts.map(async (part) => {
          if (part.type !== "file") return part;
          const key = ownImageKey(userId, part.url);
          let data = key ? cache.get(key) : undefined;
          if (key && !data) {
            data = imageData(key).catch(() => null);
            cache.set(key, data);
          }
          const url = await data;
          return url
            ? { ...part, url }
            : {
                type: "text" as const,
                text: "(The user attached an image that is no longer available.)",
              };
        }),
      );
      return { ...message, parts };
    }),
  );
}
