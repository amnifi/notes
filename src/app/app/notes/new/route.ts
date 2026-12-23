import { type NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { note } from "@/db/schema";
import { getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";

/**
 * One URL that opens a fresh note: the app icon's "New note" shortcut, the
 * phone's share sheet (`share_target` in the manifest sends `title`, `text`
 * and `url`) and anything else that wants a blank page to type in. Only ever
 * opened by a navigation the user made, never linked with prefetching.
 */
export async function GET(request: NextRequest) {
  // The shortcut and share sheet are the browser's own navigations ("none");
  // another site linking here must not plant notes in this account.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "none" && site !== "same-origin") {
    return NextResponse.redirect(new URL("/app/notes", request.url));
  }
  const [user, space] = await Promise.all([getCurrentUser(), getActiveSpace()]);
  const params = request.nextUrl.searchParams;
  const sharedTitle = params.get("title")?.trim().slice(0, 500) ?? "";
  // Android puts a shared page's address in `text`; others use `url`.
  const body = [params.get("text")?.trim(), params.get("url")?.trim()]
    .filter((part, i, all) => part && all.indexOf(part) === i)
    .join("\n\n")
    .slice(0, 1_000_000);
  const [created] = await db
    .insert(note)
    .values({
      userId: user.id,
      organizationId: space?.id ?? null,
      title: sharedTitle || "untitled",
      content: body,
    })
    .returning({ id: note.id });
  return NextResponse.redirect(
    new URL(`/app/notes/${created.id}`, request.url),
  );
}
