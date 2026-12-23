import type { Node as PMNode } from "@tiptap/pm/model";

export type TextRun = {
  node: PMNode;
  /** Position of the textblock itself. */
  pos: number;
  /** The block's text; atoms and (optionally) code spans read as `\0`. */
  text: string;
  /** Document position of a text offset, or -1 inside an atom. */
  at: (index: number) => number;
};

/**
 * Each textblock's text with a way back to document positions, so a regex
 * over the text can become a range in the doc.
 */
export function textRuns(
  doc: PMNode,
  { skipCode = false }: { skipCode?: boolean } = {},
) {
  const runs: TextRun[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return;
    if (skipCode && node.type.spec.code) return false;
    let text = "";
    const starts: number[] = [];
    node.forEach((child, offset) => {
      const code = skipCode && child.marks.some((m) => m.type.spec.code);
      if (child.isText && !code) {
        starts.push(text.length, pos + 1 + offset);
        text += child.text;
      } else {
        // An atom or code span breaks a run so patterns can't span it.
        starts.push(text.length, -1);
        text += "\u0000";
      }
    });
    const at = (index: number) => {
      let base = -1;
      let from = 0;
      for (let i = 0; i < starts.length; i += 2) {
        if (starts[i] > index) break;
        from = starts[i];
        base = starts[i + 1];
      }
      return base < 0 ? -1 : base + (index - from);
    };
    runs.push({ node, pos, text, at });
    return false;
  });
  return runs;
}
