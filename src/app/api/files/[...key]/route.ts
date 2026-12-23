import { getObject } from "@/lib/storage";
import { FILE_TYPES } from "@/lib/uploads";

const PREFIXES = ["avatars/", "images/", "files/"];

const IMAGES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
/** Shown in the page (players, PDF viewer); everything else downloads. */
const INLINE = /^(audio|video)\/|^application\/pdf$/;

const SERVABLE = new Set([...IMAGES, ...Object.values(FILE_TYPES)]);

/**
 * Streams stored avatars, editor images and attachments from the private
 * bucket. Keys
 * carry a random UUID, so links can't be guessed; only these prefixes are
 * reachable.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/files/[...key]">,
) {
  const key = (await params).key.join("/");
  if (!PREFIXES.some((p) => key.startsWith(p)) || key.includes("..")) {
    return new Response("Not found", { status: 404 });
  }

  const object = await getObject(key);
  if (!object || !SERVABLE.has(object.contentType)) {
    return new Response("Not found", { status: 404 });
  }
  const type = object.contentType;
  const inline = IMAGES.has(type) || INLINE.test(type);
  const name = key.split("/").pop() ?? "file";

  return new Response(object.body, {
    headers: {
      "Content-Type": object.contentType,
      ...(object.contentLength
        ? { "Content-Length": String(object.contentLength) }
        : {}),
      ...(object.etag ? { ETag: object.etag } : {}),
      // Each upload gets a new key, so a URL's bytes never change.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name.replace(/"/g, "")}"`,
      // Chrome's PDF viewer won't open in a sandboxed document.
      "Content-Security-Policy":
        type === "application/pdf"
          ? "default-src 'none'; object-src 'self'"
          : "default-src 'none'; sandbox",
    },
  });
}
