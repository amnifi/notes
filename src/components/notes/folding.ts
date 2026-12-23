import type { Node as PMNode } from "@tiptap/pm/model";
import { type EditorState, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Extension } from "@tiptap/react";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    folding: {
      /** Fold or unfold the heading or list item starting at `pos`. */
      toggleFold: (pos: number) => ReturnType;
      unfoldAll: () => ReturnType;
    };
  }
}

/** Positions of folded headings and list items, kept in step with edits. */
const key = new PluginKey<number[]>("folding");

const chevron =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

function toggle(pos: number, folded: boolean, label: string) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "fold-toggle";
  button.contentEditable = "false";
  button.dataset.foldPos = String(pos);
  button.setAttribute("aria-expanded", String(!folded));
  button.setAttribute("aria-label", `${folded ? "Unfold" : "Fold"} ${label}`);
  button.innerHTML = chevron;
  return button;
}

function hasNestedList(node: PMNode) {
  let nested = false;
  node.forEach((child) => {
    if (
      child.type.name === "bulletList" ||
      child.type.name === "orderedList" ||
      child.type.name === "taskList"
    ) {
      nested = true;
    }
  });
  return nested;
}

function decorate(state: EditorState) {
  const folded = new Set(key.getState(state) ?? []);
  const decorations: Decoration[] = [];
  const { doc } = state;

  // Headings fold everything after them up to the next heading as big.
  let hideUntil = 0; // level that ends the current fold; 0 = not hiding
  doc.forEach((node, pos) => {
    const level =
      node.type.name === "heading" ? (node.attrs.level as number) : 0;
    if (hideUntil && level && level <= hideUntil) hideUntil = 0;
    if (hideUntil) {
      decorations.push(
        Decoration.node(pos, pos + node.nodeSize, { class: "fold-hidden" }),
      );
      return;
    }
    if (!level) return;
    const isFolded = folded.has(pos);
    decorations.push(
      Decoration.widget(
        pos + 1,
        () => toggle(pos, isFolded, node.textContent || "heading"),
        { side: -1, key: `fold-${pos}-${isFolded}`, ignoreSelection: true },
      ),
    );
    if (isFolded) {
      decorations.push(
        Decoration.node(pos, pos + node.nodeSize, { class: "is-folded" }),
      );
      hideUntil = level;
    }
  });

  // List items with a nested list fold that list.
  doc.descendants((node, pos) => {
    if (node.type.name !== "listItem" && node.type.name !== "taskItem") return;
    if (!hasNestedList(node)) return;
    const isFolded = folded.has(pos);
    decorations.push(
      Decoration.widget(pos + 1, () => toggle(pos, isFolded, "list item"), {
        side: -1,
        key: `fold-${pos}-${isFolded}`,
        ignoreSelection: true,
      }),
    );
    if (isFolded) {
      decorations.push(
        Decoration.node(pos, pos + node.nodeSize, { class: "is-folded" }),
      );
    }
  });
  return DecorationSet.create(doc, decorations);
}

/** Obsidian-style folding of headings and nested list items. */
export const Folding = Extension.create({
  name: "folding",

  addCommands() {
    return {
      toggleFold:
        (pos) =>
        ({ tr, state, dispatch }) => {
          const node = state.doc.nodeAt(pos);
          if (!node) return false;
          if (dispatch) {
            const folded = key.getState(state) ?? [];
            tr.setMeta(
              key,
              folded.includes(pos)
                ? folded.filter((p) => p !== pos)
                : [...folded, pos],
            );
          }
          return true;
        },
      unfoldAll:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(key, []);
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<number[]>({
        key,
        state: {
          init: () => [],
          apply(tr, folded) {
            const meta = tr.getMeta(key) as number[] | undefined;
            if (meta) return meta;
            if (!tr.docChanged) return folded;
            // Drop folds whose block was deleted; move the rest.
            return folded.flatMap((pos) => {
              const mapped = tr.mapping.mapResult(pos, 1);
              const node = mapped.deleted ? null : tr.doc.nodeAt(mapped.pos);
              return node &&
                (node.type.name === "heading" ||
                  node.type.name === "listItem" ||
                  node.type.name === "taskItem")
                ? [mapped.pos]
                : [];
            });
          },
        },
        props: {
          decorations: (state) => decorate(state),
          handleDOMEvents: {
            // Keep the cursor where it is; the click does the toggling, so
            // a keyboard press on the button works too.
            mousedown: (_view, event) => {
              if (!(event.target as Element).closest?.("[data-fold-pos]")) {
                return false;
              }
              event.preventDefault();
              return true;
            },
            click: (view, event) => {
              const button = (event.target as Element).closest?.(
                "[data-fold-pos]",
              );
              if (!button) return false;
              event.preventDefault();
              const pos = Number(button.getAttribute("data-fold-pos"));
              const folded = key.getState(view.state) ?? [];
              view.dispatch(
                view.state.tr.setMeta(
                  key,
                  folded.includes(pos)
                    ? folded.filter((p) => p !== pos)
                    : [...folded, pos],
                ),
              );
              return true;
            },
          },
        },
      }),
    ];
  },
});
