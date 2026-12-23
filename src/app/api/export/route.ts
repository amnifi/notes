import { zipSync } from "fflate";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { markdownExportFiles } from "@/lib/export";

/** Everything you wrote, as plain Markdown files in a .zip. */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const files = await markdownExportFiles(session.user.id);
  const zip = zipSync(files, { level: 6 });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(zip as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="notes-export-${day}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
