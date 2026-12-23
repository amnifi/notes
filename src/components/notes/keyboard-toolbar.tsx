"use client";

import { type Editor, useEditorState } from "@tiptap/react";
import {
  CheckSquareIcon,
  ChevronDownIcon,
  ImageIcon,
  ListIcon,
  SparklesIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { offerReminders } from "@/components/reminders/suggest";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { useTidy } from "./use-tidy";

/**
 * Phones only: a short row of what a quick note needs, riding on top of the
 * on-screen keyboard while the note is being typed (like Apple Notes). The
 * visual viewport shrinks when the keyboard opens; the bar follows its
 * bottom edge. Buttons keep the editor's focus, so the keyboard stays up.
 */
export function KeyboardToolbar({
  editor,
  noteId,
  children,
}: {
  editor: Editor;
  /** Reminders suggested after a tidy-up link back to this note. */
  noteId: string;
  /** Extra buttons, e.g. "Remind me". */
  children?: React.ReactNode;
}) {
  const [offset, setOffset] = useState(0);
  const { tidy, tidying } = useTidy(editor, (markdown) =>
    offerReminders(markdown, noteId),
  );
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      focused: editor.isFocused,
      empty: editor.isEmpty,
      taskList: editor.isActive("taskList"),
      bulletList: editor.isActive("bulletList"),
    }),
  });

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () =>
      setOffset(
        Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop),
      );
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
    };
  }, []);

  if (!state?.focused && !tidying) return null;

  return (
    <div
      role="toolbar"
      aria-label="Note tools"
      style={{ bottom: offset }}
      className={cn(
        "fixed inset-x-0 z-40 flex h-12 items-center gap-1 border-t bg-background px-2 md:hidden",
        offset === 0 &&
          "h-[calc(--spacing(12)+env(safe-area-inset-bottom))] pb-safe",
      )}
      // Tapping a button must not blur the editor and drop the keyboard.
      onPointerDown={(event) => event.preventDefault()}
    >
      <ToolButton
        label="Checklist"
        pressed={state?.taskList}
        onClick={() => editor.chain().focus().toggleTaskList().run()}
      >
        <CheckSquareIcon />
      </ToolButton>
      <ToolButton
        label="Bulleted list"
        pressed={state?.bulletList}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <ListIcon />
      </ToolButton>
      <ToolButton
        label="Insert image"
        onClick={() => editor.chain().focus().pickImage().run()}
      >
        <ImageIcon />
      </ToolButton>
      {children}
      <button
        type="button"
        onClick={tidy}
        disabled={state?.empty || tidying}
        className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-primary outline-none active:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-50 [&_svg]:size-4"
      >
        {tidying ? <Spinner /> : <SparklesIcon />}
        {tidying ? "Tidying…" : "Tidy up"}
      </button>
      <ToolButton
        label="Hide keyboard"
        className="ml-auto"
        onClick={() => editor.commands.blur()}
      >
        <ChevronDownIcon />
      </ToolButton>
    </div>
  );
}

export function ToolButton({
  label,
  pressed,
  className,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  className?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none active:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 [&_svg]:size-5",
        pressed && "bg-primary/12 text-primary",
        className,
      )}
    >
      {children}
    </button>
  );
}
