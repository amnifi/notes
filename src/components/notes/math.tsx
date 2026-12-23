"use client";

import { BlockMath, InlineMath } from "@tiptap/extension-mathematics";
import { type Editor, Extension } from "@tiptap/react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useFinePointer } from "@/hooks/use-fine-pointer";

export type MathEdit = {
  kind: "inline" | "block";
  /** Where the node sits; null inserts a new one at the cursor. */
  pos: number | null;
  latex: string;
};

declare module "@tiptap/core" {
  interface Storage {
    mathEditing: { onEdit?: (edit: MathEdit) => void };
  }
}

const katexOptions = { throwOnError: false, strict: false } as const;

/**
 * Obsidian's rule for `$inline$`: no space just inside either `$`, and no
 * digit right after the closing one, so "$5 and $6" stays text.
 */
const ObsidianInlineMath = InlineMath.extend({
  markdownTokenizer: {
    name: "inlineMath",
    level: "inline",
    start: (src: string) => src.indexOf("$"),
    tokenize: (src: string) => {
      const match = /^\$(?!\s)([^$\n]+?)(?<!\s)\$(?![\d$])/.exec(src);
      if (!match) return undefined;
      return { type: "inlineMath", raw: match[0], latex: match[1] };
    },
  },
});

/** KaTeX math, `$inline$` and `$$block$$`; clicking one opens the editor. */
export const MathEditing = Extension.create<{
  onEdit?: (edit: MathEdit) => void;
}>({
  name: "mathEditing",

  addOptions() {
    return { onEdit: undefined };
  },

  addStorage() {
    return { onEdit: this.options.onEdit };
  },

  addExtensions() {
    const onEdit = this.options.onEdit;
    return [
      BlockMath.configure({
        katexOptions: { ...katexOptions, displayMode: true },
        onClick: (node, pos) =>
          onEdit?.({ kind: "block", pos, latex: node.attrs.latex }),
      }),
      ObsidianInlineMath.configure({
        katexOptions,
        onClick: (node, pos) =>
          onEdit?.({ kind: "inline", pos, latex: node.attrs.latex }),
      }),
    ];
  },
});

/** Open the math dialog for a new expression at the cursor. */
export function newMath(editor: Editor, kind: MathEdit["kind"]) {
  editor.storage.mathEditing?.onEdit?.({ kind, pos: null, latex: "" });
  return true;
}

/** LaTeX source with a live KaTeX preview; saving writes the node. */
export function MathDialog({
  editor,
  edit,
  onClose,
}: {
  editor: Editor;
  edit: MathEdit | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={edit !== null} onOpenChange={(open) => !open && onClose()}>
      {edit ? (
        <MathForm
          key={`${edit.kind}:${edit.pos}`}
          editor={editor}
          edit={edit}
          onClose={onClose}
        />
      ) : null}
    </Dialog>
  );
}

function MathForm({
  editor,
  edit,
  onClose,
}: {
  editor: Editor;
  edit: MathEdit;
  onClose: () => void;
}) {
  const [latex, setLatex] = useState(edit.latex);
  const finePointer = useFinePointer();
  const preview = useMemo(
    () =>
      latex.trim()
        ? katex.renderToString(latex, {
            ...katexOptions,
            displayMode: edit.kind === "block",
          })
        : "",
    [latex, edit.kind],
  );
  const editable = editor.isEditable;

  function save() {
    const value = latex.trim();
    const chain = editor.chain().focus();
    if (edit.pos === null) {
      if (value) {
        if (edit.kind === "block") chain.insertBlockMath({ latex: value });
        else chain.insertInlineMath({ latex: value });
      }
    } else if (!value) {
      if (edit.kind === "block") chain.deleteBlockMath({ pos: edit.pos });
      else chain.deleteInlineMath({ pos: edit.pos });
    } else if (edit.kind === "block") {
      chain.updateBlockMath({ pos: edit.pos, latex: value });
    } else {
      chain.updateInlineMath({ pos: edit.pos, latex: value });
    }
    chain.run();
    onClose();
  }

  return (
    <DialogContent className="rounded-[9px] sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>
          {edit.kind === "block" ? "Math block" : "Inline math"}
        </DialogTitle>
      </DialogHeader>
      <Textarea
        autoFocus={finePointer}
        name="latex"
        autoComplete="off"
        value={latex}
        readOnly={!editable}
        onChange={(event) => setLatex(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            save();
          }
        }}
        placeholder="\int_0^1 x^2\,dx = \frac{1}{3}"
        aria-label="LaTeX"
        spellCheck={false}
        className="min-h-24 text-base sm:text-sm"
      />
      <div
        aria-live="polite"
        className="flex min-h-16 items-center justify-center overflow-x-auto rounded-[9px] border bg-background p-4"
        // KaTeX output, rendered from the text above with trust off.
        // biome-ignore lint/security/noDangerouslySetInnerHtml: KaTeX markup
        dangerouslySetInnerHTML={{
          __html:
            preview ||
            '<span class="text-sm text-muted-foreground">Preview</span>',
        }}
      />
      <DialogFooter>
        <Button variant="outline" className="h-10 sm:h-8" onClick={onClose}>
          {editable ? "Cancel" : "Close"}
        </Button>
        {editable ? (
          <Button className="h-10 sm:h-8" onClick={save}>
            {edit.pos !== null && !latex.trim() ? "Remove" : "Save"}
          </Button>
        ) : null}
      </DialogFooter>
    </DialogContent>
  );
}
