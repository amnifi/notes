"use client";

import type { Editor } from "@tiptap/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { editSelection } from "@/app/app/v1/ai-actions";
import { toast } from "@/components/ui/toast";

/**
 * "Tidy up" for a quick thought: a title line, fixed typos, bullets and
 * to-dos. The toast offers to put the original back. `onTidied` sees the
 * new Markdown, e.g. to offer reminders for dated to-dos.
 */
export function useTidy(
  editor: Editor | null,
  onTidied?: (markdown: string) => void,
) {
  const router = useRouter();
  const [tidying, setTidying] = useState(false);

  async function tidy() {
    if (!editor || editor.isEmpty || tidying) return;
    const sent = editor.getMarkdown();
    setTidying(true);
    let result: Awaited<ReturnType<typeof editSelection>>;
    try {
      result = await editSelection({ edit: "tidy", text: sent });
    } catch {
      result = { ok: false, error: "Couldn't reach the server.", setup: false };
    }
    setTidying(false);
    if (!result.ok) {
      toast.failed("Couldn't tidy up", result.error, {
        action: result.setup
          ? {
              label: "AI settings",
              onClick: () => router.push("/app/v1/settings/ai"),
            }
          : undefined,
      });
      return;
    }
    if (editor.isDestroyed || editor.getMarkdown() !== sent) {
      toast.failed(
        "Couldn't tidy up",
        "The note changed while AI was writing.",
      );
      return;
    }
    editor
      .chain()
      .focus()
      .setContent(result.text, { contentType: "markdown", emitUpdate: true })
      .run();
    // Undo puts the original back only while the editor still holds the
    // tidied note: not after more typing, and not after it was saved.
    const tidied = editor.getMarkdown();
    toast.undoable("Note tidied up", {
      onUndo: () => {
        if (editor.isDestroyed || editor.getMarkdown() !== tidied) {
          toast.failed(
            "Couldn't undo",
            "The note has changed since it was tidied up.",
          );
          return;
        }
        editor
          .chain()
          .focus()
          .setContent(sent, { contentType: "markdown", emitUpdate: true })
          .run();
      },
    });
    onTidied?.(tidied);
  }

  return { tidy, tidying };
}
