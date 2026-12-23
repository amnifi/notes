"use client";

import type { Editor, JSONContent } from "@tiptap/react";
import {
  ArrowLeftIcon,
  ArrowUpIcon,
  CheckIcon,
  ListPlusIcon,
  RotateCcwIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { editSelection } from "@/app/app/v1/ai-actions";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import { AI_EDITS, type AiEdit } from "@/lib/ai-edits";
import { cn } from "@/lib/utils";

/** The selection as it was when the AI menu opened. */
type Selected = {
  from: number;
  to: number;
  /** Plain text, to tell whether the range still holds what was sent. */
  plain: string;
  markdown: string;
  /** Inside one paragraph or heading, so the answer goes back in inline. */
  inline: boolean;
};

type Request = { edit: AiEdit; instruction?: string };

type Phase =
  | { name: "pick" }
  | { name: "loading"; request: Request }
  | { name: "result"; request: Request; text: string }
  | { name: "error"; request: Request; error: string; setup: boolean };

const PRESETS = (Object.keys(AI_EDITS) as AiEdit[]).filter(
  (edit) => edit !== "custom" && edit !== "tidy",
);

function readSelection(editor: Editor): Selected {
  const { state } = editor;
  const { from, to, $from, $to } = state.selection;
  const plain = state.doc.textBetween(from, to, "\n");
  const markdown = editor.markdown
    ? editor.markdown
        .serialize({
          type: "doc",
          content: state.doc.slice(from, to).content.toJSON() ?? [],
        })
        .trim()
    : plain;
  return {
    from,
    to,
    plain,
    markdown,
    inline: $from.sameParent($to) && $from.parent.isTextblock,
  };
}

/** Markdown from the model as editor content: blocks, or inline nodes. */
function toContent(
  editor: Editor,
  markdown: string,
  inline: boolean,
): JSONContent[] | string {
  if (!editor.markdown) return markdown;
  const blocks = editor.markdown.parse(markdown).content ?? [];
  if (inline && blocks.length === 1 && blocks[0].type === "paragraph") {
    return blocks[0].content ?? [];
  }
  return blocks;
}

/**
 * The format menu's AI view: pick an edit for the selection, preview the
 * answer, then replace the selection with it or insert it below.
 */
export function AiMenu(props: {
  editor: Editor;
  onClose: () => void;
  /** In the phone drawer: full width, taller answer. */
  inDrawer?: boolean;
}) {
  // One live region that stays mounted, so progress and the answer are heard.
  const [status, setStatus] = useState("");
  return (
    <>
      <AiMenuView {...props} announce={setStatus} />
      <output className="sr-only">{status}</output>
    </>
  );
}

function AiMenuView({
  editor,
  onClose,
  inDrawer = false,
  announce,
}: {
  editor: Editor;
  onClose: () => void;
  inDrawer?: boolean;
  announce: (text: string) => void;
}) {
  const finePointer = useFinePointer();
  const width = inDrawer ? "w-full" : "w-72";
  const [selected] = useState(() => readSelection(editor));
  const [phase, setPhase] = useState<Phase>({ name: "pick" });
  const [instruction, setInstruction] = useState("");
  // A newer request, or closing, makes an answer still on its way stale.
  const requestId = useRef(0);

  // Moving the selection elsewhere closes the menu.
  useEffect(() => {
    const onSelection = () => {
      const { from, to } = editor.state.selection;
      if (from !== selected.from || to !== selected.to) onClose();
    };
    editor.on("selectionUpdate", onSelection);
    return () => {
      editor.off("selectionUpdate", onSelection);
      requestId.current++;
    };
  }, [editor, selected, onClose]);

  async function run(request: Request) {
    const id = ++requestId.current;
    setPhase({ name: "loading", request });
    announce("AI is writing.");
    let result: Awaited<ReturnType<typeof editSelection>>;
    try {
      result = await editSelection({ ...request, text: selected.markdown });
    } catch {
      result = { ok: false, error: "Couldn't reach the server.", setup: false };
    }
    if (id !== requestId.current) return;
    announce(
      result.ok
        ? "AI answer ready. Replace the text or insert it below."
        : "AI couldn't finish.",
    );
    setPhase(
      result.ok
        ? { name: "result", request, text: result.text }
        : { name: "error", request, error: result.error, setup: result.setup },
    );
  }

  /** Whether the range still holds what was sent; if not, says so. */
  function unchanged() {
    const { from, to, plain } = selected;
    const size = editor.state.doc.content.size;
    if (to <= size && editor.state.doc.textBetween(from, to, "\n") === plain) {
      return true;
    }
    toast.error("The text changed while AI was writing. Try again.");
    onClose();
    return false;
  }

  function replace(text: string) {
    if (!unchanged()) return;
    editor
      .chain()
      .focus()
      .insertContentAt(
        { from: selected.from, to: selected.to },
        toContent(editor, text, selected.inline),
      )
      .run();
    onClose();
  }

  function insertBelow(text: string) {
    if (!unchanged()) return;
    const $to = editor.state.doc.resolve(selected.to);
    const after = $to.depth > 0 ? $to.after(1) : selected.to;
    editor
      .chain()
      .focus()
      .insertContentAt(after, toContent(editor, text, false))
      .run();
    onClose();
  }

  function back() {
    requestId.current++;
    announce("");
    setPhase({ name: "pick" });
  }

  if (phase.name === "pick") {
    return (
      <div className={cn("flex flex-col gap-1", width)}>
        <form
          className="flex items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            const text = instruction.trim();
            if (text) run({ edit: "custom", instruction: text });
          }}
        >
          <SparklesIcon
            aria-hidden="true"
            className="ml-2 size-4 shrink-0 fill-primary/20 text-primary"
          />
          <input
            // biome-ignore lint/a11y/noAutofocus: opened on purpose from the AI button.
            autoFocus={finePointer}
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                onClose();
                editor.commands.focus();
              }
            }}
            maxLength={500}
            name="ai-instruction"
            autoComplete="off"
            placeholder="Ask AI to edit…"
            aria-label="How should AI change the text?"
            className="h-10 min-w-0 flex-1 rounded-full bg-transparent px-2 text-base outline-none sm:h-8 sm:text-sm"
          />
          <IconButton
            icon={ArrowUpIcon}
            label="Send"
            type="submit"
            disabled={!instruction.trim()}
          />
        </form>
        <span aria-hidden="true" className="mx-1 h-px bg-border" />
        <ul aria-label="AI edits" className="flex flex-col">
          {PRESETS.map((edit) => (
            <li key={edit}>
              <button
                type="button"
                onClick={() => run({ edit })}
                className="flex h-10 w-full items-center rounded-lg px-2 text-left text-sm text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted sm:h-8"
              >
                {AI_EDITS[edit].label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (phase.name === "loading") {
    return (
      <div className={cn("flex items-center gap-2 px-2", width)}>
        <Spinner className="text-primary" />
        <span className="flex-1 text-sm text-muted-foreground">
          AI is writing…
        </span>
        <IconButton icon={XIcon} label="Cancel" onClick={back} />
      </div>
    );
  }

  if (phase.name === "error") {
    return (
      <div className={cn("flex flex-col gap-2 p-1", width)}>
        <p role="alert" className="px-1 text-sm text-destructive">
          {phase.error}
        </p>
        <div className="flex items-center justify-end gap-1">
          {phase.setup ? (
            <Link
              href="/app/v1/settings/ai"
              className="mr-auto flex h-10 items-center rounded-full px-3 text-sm font-bold text-primary outline-none hover:bg-primary/10 sm:h-8"
            >
              Open AI settings
            </Link>
          ) : (
            <IconButton
              icon={RotateCcwIcon}
              label="Try again"
              onClick={() => run(phase.request)}
            />
          )}
          <IconButton icon={ArrowLeftIcon} label="Back" onClick={back} />
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-1",
        inDrawer ? "w-full" : "w-72 sm:w-80",
      )}
    >
      <div
        className={cn(
          "overflow-y-auto overscroll-contain border-l-2 border-primary bg-background px-3 py-2 text-sm whitespace-pre-wrap text-foreground",
          inDrawer ? "max-h-[50dvh]" : "max-h-60",
        )}
      >
        {phase.text}
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => replace(phase.text)}
          className="flex h-10 items-center gap-1.5 rounded-full bg-primary px-3.5 text-sm font-bold text-primary-foreground outline-none transition-colors hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/40 sm:h-8"
        >
          <CheckIcon className="size-4" />
          Replace
        </button>
        <button
          type="button"
          onClick={() => insertBelow(phase.text)}
          className="flex h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-bold text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 sm:h-8"
        >
          <ListPlusIcon className="size-4" />
          Insert below
        </button>
        <IconButton
          icon={RotateCcwIcon}
          label="Try again"
          onClick={() => run(phase.request)}
        />
        <span className="flex-1" />
        <IconButton icon={ArrowLeftIcon} label="Back" onClick={back} />
        <IconButton
          icon={XIcon}
          label="Discard"
          onClick={() => {
            onClose();
            editor.commands.focus();
          }}
        />
      </div>
    </div>
  );
}

function IconButton({
  icon: Icon,
  label,
  type = "button",
  disabled = false,
  onClick,
}: {
  icon: typeof XIcon;
  label: string;
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 sm:size-8"
    >
      <Icon className="size-4" />
    </button>
  );
}
