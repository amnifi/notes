"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import { noteExtensions } from "@/components/notes/extensions";
import { Skeleton } from "@/components/ui/skeleton";

/** Read-only render of a doc's Markdown for people opening a public link. */
export function PublicDoc({
  title,
  content,
}: {
  title: string;
  content: string;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    // Links and embeds resolve per signed-in user, so they stay inert here.
    extensions: noteExtensions({ editable: false }),
    content,
    contentType: "markdown",
    editorProps: {
      attributes: { class: "note-content", "aria-label": "Doc body" },
    },
  });
  return (
    <article className="flex flex-col gap-6">
      <h1 className="border-b pb-6 text-3xl font-extrabold tracking-tight text-balance wrap-anywhere sm:text-4xl">
        {title}
      </h1>
      {editor ? (
        <EditorContent editor={editor} />
      ) : (
        // The editor mounts after hydration; hold the space until then.
        <div aria-hidden="true" className="flex flex-col gap-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      )}
    </article>
  );
}
