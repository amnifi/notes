"use client";

import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import {
  type Editor,
  Extension,
  mergeAttributes,
  Node,
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import { DownloadIcon, ExternalLinkIcon, FileIcon } from "lucide-react";
import { toast } from "@/components/ui/toast";
import {
  ATTACHMENT_PATH,
  FILE_MAX_BYTES,
  FILE_TYPES,
  fileExt,
  uploadFile,
} from "@/lib/uploads";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    fileAttachment: {
      /** Open the file picker and attach the chosen files at the cursor. */
      pickFile: () => ReturnType;
    };
  }
}

function kindOf(src: string) {
  const type = FILE_TYPES[fileExt(src)] ?? "";
  if (type === "application/pdf") return "pdf";
  if (type.startsWith("audio/")) return "audio";
  if (type.startsWith("video/")) return "video";
  return "file";
}

/**
 * An uploaded PDF, audio, video or document: `![name](/api/files/files/…)`
 * on its own line, shown as a viewer, a player or a download card.
 */
export const FileAttachment = Node.create({
  name: "fileAttachment",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      src: { default: "" },
      name: { default: "" },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-attachment]",
        getAttrs: (el) => ({
          src: el.getAttribute("data-attachment") ?? "",
          name: el.getAttribute("data-name") ?? "",
        }),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-attachment": node.attrs.src,
        "data-name": node.attrs.name,
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FileAttachmentView);
  },

  markdownTokenizer: {
    name: "fileAttachment",
    level: "block",
    start: (src) =>
      src.search(
        /(?<=\n)!\[(?:\\.|\[[^\]\n]*\]|[^\]\\\n])*\]\(\/api\/files\/files\//,
      ),
    // The name may hold `\]` (renderMarkdown escapes brackets) or, typed by
    // hand, one level of balanced `[...]`.
    tokenize: (src) => {
      const match =
        /^!\[((?:\\.|\[[^\]\n]*\]|[^\]\\\n])*)\]\(([^)\s]+)\)[ \t]*(?:\n|$)/.exec(
          src,
        );
      if (!match || !ATTACHMENT_PATH.test(match[2])) return undefined;
      return {
        type: "fileAttachment",
        raw: match[0],
        name: match[1].replace(/\\(.)/g, "$1"),
        src: match[2],
      };
    },
  },

  parseMarkdown: (token, h) =>
    h.createNode("fileAttachment", { src: token.src, name: token.name }),

  renderMarkdown: (node) =>
    `![${(node.attrs?.name ?? "").replace(/[\\[\]]/g, "\\$&")}](${node.attrs?.src ?? ""})`,
});

function FileAttachmentView({ node, selected }: ReactNodeViewProps) {
  const src: string = node.attrs.src;
  const name: string = node.attrs.name || src.split("/").pop() || "File";
  const kind = kindOf(src);
  const type =
    kind === "pdf"
      ? "PDF document"
      : kind === "audio"
        ? "Audio"
        : kind === "video"
          ? "Video"
          : `${(src.split(".").pop() ?? "").toUpperCase()} file`;
  const actions = (
    <div className="flex shrink-0 items-center">
      <a
        href={src}
        target="_blank"
        rel="noopener noreferrer"
        className="flex size-10 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 sm:size-8"
        aria-label={`Open ${name}`}
        title="Open"
      >
        <ExternalLinkIcon className="size-4" />
      </a>
      <a
        href={src}
        download={name}
        className="flex size-10 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 sm:size-8"
        aria-label={`Download ${name}`}
        title="Download"
      >
        <DownloadIcon className="size-4" />
      </a>
    </div>
  );

  return (
    <NodeViewWrapper
      className="file-attachment"
      data-selected={selected || undefined}
    >
      <figure
        contentEditable={false}
        className="flex flex-col gap-2.5 rounded-lg border bg-card p-3"
      >
        <figcaption className="flex min-w-0 items-center gap-3 pl-1 text-sm">
          <FileIcon
            aria-hidden="true"
            className="size-4.5 shrink-0 text-muted-foreground"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold">{name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {type}
            </span>
          </span>
          {actions}
        </figcaption>
        {kind === "pdf" ? (
          <iframe
            src={src}
            title={name}
            loading="lazy"
            className="h-[60svh] min-h-80 w-full rounded-xl border bg-background"
          />
        ) : kind === "audio" ? (
          // biome-ignore lint/a11y/useMediaCaption: user uploads have no captions
          <audio src={src} controls preload="metadata" className="w-full" />
        ) : kind === "video" ? (
          // biome-ignore lint/a11y/useMediaCaption: user uploads have no captions
          <video
            src={src}
            controls
            preload="metadata"
            className="max-h-[70svh] w-full rounded-xl bg-black"
          />
        ) : null}
      </figure>
    </NodeViewWrapper>
  );
}

const uploadKey = new PluginKey<DecorationSet>("fileUpload");

function attachable(files: FileList | undefined | null) {
  return Array.from(files ?? []).filter(
    (file) => !file.type.startsWith("image/"),
  );
}

function uploadFiles(editor: Editor, files: File[], at: number) {
  for (const file of files) {
    if (!FILE_TYPES[fileExt(file.name)]) {
      toast.warning("Can't attach that file", {
        description: "Use a PDF, audio, video, text, Office or zip file.",
      });
      continue;
    }
    if (file.size > FILE_MAX_BYTES) {
      toast.warning("File too large", {
        description: "Files must be 8 MB or smaller.",
      });
      continue;
    }
    const id = {};
    const el = document.createElement("span");
    el.className = "file-upload-placeholder";
    el.setAttribute("role", "progressbar");
    el.setAttribute("aria-label", `Uploading ${file.name}`);
    el.setAttribute("aria-valuemin", "0");
    el.setAttribute("aria-valuemax", "100");
    el.setAttribute("aria-valuenow", "0");
    el.textContent = `Uploading ${file.name}… 0%`;
    editor.view.dispatch(
      editor.state.tr.setMeta(uploadKey, { add: { id, pos: at, el } }),
    );
    const remove = () =>
      editor.view.dispatch(
        editor.state.tr.setMeta(uploadKey, { remove: { id } }),
      );
    uploadFile(file, (fraction) => {
      const percent = Math.round(fraction * 100);
      el.setAttribute("aria-valuenow", String(percent));
      el.textContent = `Uploading ${file.name}… ${percent}%`;
    }).then(
      (src) => {
        if (editor.isDestroyed) return;
        const pos = uploadKey
          .getState(editor.state)
          ?.find(undefined, undefined, (spec) => spec.id === id)[0]?.from;
        remove();
        if (pos === undefined) return;
        const $pos = editor.state.doc.resolve(pos);
        // A block goes after the paragraph the cursor was in.
        const where = $pos.depth > 0 ? $pos.after(1) : pos;
        editor
          .chain()
          .insertContentAt(where, {
            type: "fileAttachment",
            attrs: { src, name: file.name },
          })
          .run();
      },
      (error: Error) => {
        if (editor.isDestroyed) return;
        remove();
        toast.failed("Upload failed", error);
      },
    );
  }
}

/** Non-image files pasted, dropped or picked become attachments. */
export const FileUpload = Extension.create({
  name: "fileUpload",

  addCommands() {
    return {
      pickFile:
        () =>
        ({ editor }) => {
          const input = document.createElement("input");
          input.type = "file";
          input.accept = Object.keys(FILE_TYPES)
            .map((ext) => `.${ext}`)
            .join(",");
          input.multiple = true;
          input.addEventListener("change", () => {
            const files = attachable(input.files);
            if (files.length) {
              uploadFiles(editor, files, editor.state.selection.from);
            }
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
            const meta = tr.getMeta(uploadKey);
            if (meta?.add) {
              next = next.add(tr.doc, [
                Decoration.widget(meta.add.pos, meta.add.el, {
                  id: meta.add.id,
                }),
              ]);
            } else if (meta?.remove) {
              next = next.remove(
                next.find(undefined, undefined, (s) => s.id === meta.remove.id),
              );
            }
            return next;
          },
        },
        props: {
          decorations: (state) => uploadKey.getState(state),
          handlePaste(view, event) {
            if (!editor.isEditable) return false;
            const files = attachable(event.clipboardData?.files);
            if (!files.length || event.clipboardData?.getData("text/plain")) {
              return false;
            }
            event.preventDefault();
            uploadFiles(editor, files, view.state.selection.from);
            return true;
          },
          handleDrop(view, event, _slice, moved) {
            if (moved || !editor.isEditable) return false;
            const files = attachable(event.dataTransfer?.files);
            if (!files.length) return false;
            event.preventDefault();
            const at = view.posAtCoords({
              left: event.clientX,
              top: event.clientY,
            });
            uploadFiles(editor, files, at?.pos ?? view.state.selection.from);
            return true;
          },
        },
      }),
    ];
  },
});
