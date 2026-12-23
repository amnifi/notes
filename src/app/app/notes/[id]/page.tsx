import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Backlinks, BacklinksLink } from "@/components/notes/backlinks";
import { EditorSkeleton, NoteEditor } from "@/components/notes/note-editor";
import { Skeleton } from "@/components/ui/skeleton";
import { categoriesOf } from "@/lib/categories";
import { isStarred } from "@/lib/docs";
import { getNote } from "@/lib/notes";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Note" };

// The app chrome reads the pathname, which a `[id]` URL only has at request
// time; render on the server per request instead of prerendering a shell.
export const instant = false;

export default function NotePage({ params }: PageProps<"/app/notes/[id]">) {
  return (
    <Suspense fallback={<NoteSkeleton />}>
      <NoteLoader params={params} />
    </Suspense>
  );
}

async function NoteLoader({
  params,
}: {
  params: PageProps<"/app/notes/[id]">["params"];
}) {
  const [{ id }, user] = await Promise.all([params, getCurrentUser()]);
  const note = await getNote(id, user.id);
  if (!note) notFound();
  const [starred, categories] = await Promise.all([
    isStarred(user.id, "note", note.id),
    categoriesOf(user.id, "note", [note.id]),
  ]);
  return (
    <NoteEditor
      // A fresh editor per note, so autosave state never leaks across notes.
      key={note.id}
      note={{ id: note.id, title: note.title, content: note.content }}
      updatedAt={note.updatedAt.toISOString()}
      starred={starred}
      categories={categories.get(note.id) ?? []}
      backlinks={
        <Suspense key="backlinks" fallback={null}>
          <Backlinks userId={user.id} title={note.title} selfId={note.id} />
        </Suspense>
      }
      backlinksRail={
        <Suspense key="backlinks-rail" fallback={null}>
          <BacklinksLink userId={user.id} title={note.title} selfId={note.id} />
        </Suspense>
      }
    />
  );
}

function NoteSkeleton() {
  return (
    <div className="flex w-full flex-1 flex-col" aria-hidden="true">
      <div className="flex h-14 items-center gap-2 border-b px-4 sm:px-5 md:h-16">
        <Skeleton className="size-10 rounded-full md:hidden" />
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="ml-auto h-7 w-20 rounded-full" />
        <Skeleton className="size-8 rounded-full" />
      </div>
      <div className="mx-auto flex w-full max-w-190 flex-col gap-4 px-4 pt-8 sm:px-6 sm:pt-10 lg:px-12">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-2/3 sm:h-11" />
        <EditorSkeleton />
      </div>
    </div>
  );
}
