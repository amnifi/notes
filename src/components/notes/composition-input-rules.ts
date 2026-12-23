import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Extension } from "@tiptap/react";

/**
 * Markdown shortcuts (`code`, **bold**, # heading…) are input rules, which
 * only see plain key presses. Text typed through an input method (IBus and
 * friends) arrives as a composition, and Tiptap re-checks the rules before
 * ProseMirror has finished it, so they never fire. Re-run them once the
 * composition has settled, against the last character typed.
 */
export const CompositionInputRules = Extension.create({
  name: "compositionInputRules",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("compositionInputRules"),
        props: {
          handleDOMEvents: {
            compositionend: (view) => {
              window.setTimeout(() => {
                if (view.isDestroyed || view.composing) return;
                const { $cursor } = view.state.selection as {
                  $cursor?: typeof view.state.selection.$from | null;
                };
                if (!$cursor || $cursor.parentOffset === 0) return;
                const text = $cursor.parent.textBetween(
                  $cursor.parentOffset - 1,
                  $cursor.parentOffset,
                );
                view.dispatch(
                  view.state.tr.setMeta("applyInputRules", {
                    from: $cursor.pos - 1,
                    text,
                  }),
                );
              }, 50);
              return false;
            },
          },
        },
      }),
    ];
  },
});
