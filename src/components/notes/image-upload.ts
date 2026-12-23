import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { type Editor, Extension } from "@tiptap/react";
import { toast } from "@/components/ui/toast";
import { IMAGE_MAX_BYTES, IMAGE_TYPES, uploadImage } from "@/lib/uploads";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    imageUpload: {
      /** Open the file picker and upload the chosen images at the cursor. */
      pickImage: () => ReturnType;
    };
  }
}

type Meta =
  | { add: { id: object; pos: number; el: HTMLElement } }
  | { remove: { id: object } };

const uploadKey = new PluginKey<DecorationSet>("imageUpload");

function imagesIn(files: FileList | undefined | null) {
  return Array.from(files ?? []).filter((file) =>
    file.type.startsWith("image/"),
  );
}

/** Dimmed local preview with a progress bar, shown where the image will go. */
function placeholder(file: File) {
  const preview = URL.createObjectURL(file);
  const el = document.createElement("span");
  el.className = "image-upload-placeholder";
  el.setAttribute("role", "progressbar");
  el.setAttribute("aria-label", `Uploading ${file.name}`);
  el.setAttribute("aria-valuemin", "0");
  el.setAttribute("aria-valuemax", "100");
  const img = document.createElement("img");
  img.src = preview;
  img.alt = "";
  const track = document.createElement("span");
  track.className = "image-upload-track";
  const bar = document.createElement("span");
  bar.className = "image-upload-bar";
  track.append(bar);
  el.append(img, track);
  const progress = (fraction: number) => {
    const percent = Math.round(fraction * 100);
    bar.style.transform = `translateX(${percent - 100}%)`;
    el.setAttribute("aria-valuenow", String(percent));
  };
  progress(0);
  return { el, progress, done: () => URL.revokeObjectURL(preview) };
}

/** Wait for the stored copy to load so the swap doesn't flash empty. */
function preload(src: string) {
  const img = new window.Image();
  img.src = src;
  return img.decode().catch(() => undefined);
}

/** Images still uploading; each inserts itself into the editor when done. */
export function uploadsInFlight(editor: Editor) {
  return uploadKey.getState(editor.state)?.find().length ?? 0;
}

/** Find where an upload's placeholder ended up after later edits. */
function placeholderPos(editor: Editor, id: object) {
  const set = uploadKey.getState(editor.state);
  return set?.find(undefined, undefined, (spec) => spec.id === id)[0]?.from;
}

function uploadImages(editor: Editor, files: File[], at: number) {
  for (const file of files) {
    if (!IMAGE_TYPES.includes(file.type)) {
      toast.warning("Can't add that image", {
        description: "Use a PNG, JPEG, WebP or GIF image.",
      });
      continue;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      toast.warning("Image too large", {
        description: "Images must be 8 MB or smaller.",
      });
      continue;
    }

    const id = {};
    const shown = placeholder(file);
    editor.view.dispatch(
      editor.state.tr.setMeta(uploadKey, {
        add: { id, pos: at, el: shown.el },
      } as Meta),
    );
    uploadImage(file, shown.progress)
      .then(async (src) => {
        await preload(src);
        return src;
      })
      .finally(shown.done)
      .then(
        (src) => {
          const pos = placeholderPos(editor, id);
          if (editor.isDestroyed || pos === undefined) return;
          editor.view.dispatch(
            editor.state.tr.setMeta(uploadKey, { remove: { id } } as Meta),
          );
          editor
            .chain()
            .insertContentAt(pos, {
              type: "image",
              attrs: { src, alt: file.name.replace(/\.[^.]+$/, "") },
            })
            .run();
        },
        (error: Error) => {
          if (editor.isDestroyed) return;
          editor.view.dispatch(
            editor.state.tr.setMeta(uploadKey, { remove: { id } } as Meta),
          );
          toast.failed("Image upload failed", error);
        },
      );
  }
}

/**
 * Images pasted, dropped or picked go to storage and come back as Markdown
 * image links; a preview with a progress bar holds their spot meanwhile.
 */
export const ImageUpload = Extension.create({
  name: "imageUpload",

  addCommands() {
    return {
      pickImage:
        () =>
        ({ editor }) => {
          const input = document.createElement("input");
          input.type = "file";
          input.accept = IMAGE_TYPES.join(",");
          input.multiple = true;
          input.addEventListener("change", () => {
            const files = imagesIn(input.files);
            if (files.length === 0) return;
            uploadImages(editor, files, editor.state.selection.from);
          });
          input.click();
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin<DecorationSet>({
        key: uploadKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            let next = set.map(tr.mapping, tr.doc);
            const meta = tr.getMeta(uploadKey) as Meta | undefined;
            if (meta && "add" in meta) {
              next = next.add(tr.doc, [
                Decoration.widget(meta.add.pos, meta.add.el, {
                  id: meta.add.id,
                }),
              ]);
            } else if (meta && "remove" in meta) {
              next = next.remove(
                next.find(undefined, undefined, (s) => s.id === meta.remove.id),
              );
            }
            return next;
          },
        },
        props: {
          decorations(state) {
            return uploadKey.getState(state);
          },
          handlePaste(view, event) {
            if (!editor.isEditable) return false;
            const data = event.clipboardData;
            // Text alongside an image (e.g. a copied table from Office) is
            // what was meant; let the normal paste take it.
            if (data?.getData("text/plain")) return false;
            const files = imagesIn(data?.files);
            if (files.length === 0) return false;
            event.preventDefault();
            if (!view.state.selection.empty) editor.commands.deleteSelection();
            uploadImages(editor, files, view.state.selection.from);
            return true;
          },
          handleDrop(view, event, _slice, moved) {
            if (moved || !editor.isEditable) return false;
            const files = imagesIn(event.dataTransfer?.files);
            if (files.length === 0) return false;
            event.preventDefault();
            const at = view.posAtCoords({
              left: event.clientX,
              top: event.clientY,
            });
            uploadImages(editor, files, at?.pos ?? view.state.selection.from);
            return true;
          },
        },
      }),
    ];
  },
});
