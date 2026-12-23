import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { FILES_PATH } from "@/lib/avatars";
import { putObject } from "@/lib/storage";
import { bodyTooLarge, uploadRefused } from "@/lib/upload-guard";
import { FILE_MAX_BYTES, FILE_TYPES, fileExt, fileKey } from "@/lib/uploads";

function error(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

/** Store a PDF, audio, video or document attached in the editor (multipart `file`). */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return error("Not signed in", 401);

  if (bodyTooLarge(request, FILE_MAX_BYTES))
    return error("Files must be 8 MB or smaller", 413);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return error("No file uploaded", 400);
  if (file.size > FILE_MAX_BYTES) {
    return error("Files must be 8 MB or smaller", 413);
  }
  const refused = await uploadRefused(session.user.id, file.size);
  if (refused) return error(refused.message, refused.status);
  const type = FILE_TYPES[fileExt(file.name)];
  if (!type) return error("That kind of file can't be attached", 415);

  const bytes = new Uint8Array(await file.arrayBuffer());
  // A PDF must really be one: it is the only attachment shown inline.
  if (
    type === "application/pdf" &&
    new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-"
  ) {
    return error("That file isn't a valid PDF", 415);
  }

  const key = fileKey(session.user.id, file.name);
  try {
    await putObject(key, bytes, type);
  } catch (cause) {
    console.error("[uploads] file upload failed", cause);
    return error("Could not store the file. Try again later.", 502);
  }

  return NextResponse.json({ url: `${FILES_PATH}${key}` });
}
