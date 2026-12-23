import { Highlight } from "@tiptap/extension-highlight";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Markdown } from "@tiptap/markdown";
import type { AnyExtension } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { EmbedResult } from "@/app/app/v1/link-actions";
import type { LinkTarget } from "@/lib/links";
import { Callout, CalloutTitle } from "./callout";
import { CodeBlock } from "./code-block";
import { FileAttachment } from "./file-attachment";
import { Folding } from "./folding";
import { FootnoteDefinition, FootnoteReference } from "./footnotes";
import { Frontmatter } from "./frontmatter";
import { HtmlBlock, HtmlInline } from "./html-block";
import { type MathEdit, MathEditing } from "./math";
import { NoteImage, NoteParagraph, ResizableNoteImage } from "./note-image";
import { ObsidianSyntax } from "./obsidian-syntax";
import { NoteTable } from "./table-view";
import {
  DocEmbed,
  WikiLink,
  WikiLinkSuggestion,
  type WikiTarget,
} from "./wikilink";

export type NoteExtensionOptions = {
  /** Editing gets the image resizer; reading gets plain images. */
  editable: boolean;
  onTagClick?: (tag: string) => void;
  onOpenLink?: (link: WikiTarget) => void;
  searchLinks?: (query: string) => Promise<LinkTarget[]>;
  /** Loads `![[embeds]]`; without it they show as a titled card. */
  loadEmbed?: (target: string, anchor: string | null) => Promise<EmbedResult>;
  onMathEdit?: (edit: MathEdit) => void;
  /** Heading and list folding; off inside embeds. */
  folding?: boolean;
};

/**
 * The Markdown schema every view of a note or doc shares (editor, public
 * page, embeds), so all of them parse and write the same syntax.
 */
export function noteExtensions(options: NoteExtensionOptions): AnyExtension[] {
  const { editable, folding = true } = options;
  return [
    StarterKit.configure({
      // Underline has no Markdown syntax; leave it out so copies round-trip.
      underline: false,
      // Replaced by the highlighted block with a language picker.
      codeBlock: false,
      // Swapped for one that keeps lone images inline (see NoteParagraph).
      paragraph: false,
      link: {
        openOnClick: !editable,
        autolink: true,
        defaultProtocol: "https",
      },
    }),
    NoteParagraph,
    CodeBlock,
    Callout,
    CalloutTitle,
    TaskList,
    TaskItem.configure({ nested: true }),
    // Markdown tables in a frame; wide ones scroll inside it on phones.
    ...NoteTable,
    editable ? ResizableNoteImage : NoteImage,
    Highlight,
    MathEditing.configure({ onEdit: options.onMathEdit }),
    FootnoteReference,
    FootnoteDefinition,
    HtmlBlock,
    HtmlInline,
    Frontmatter.configure({ onTagClick: options.onTagClick }),
    WikiLink.configure({ onOpen: options.onOpenLink }),
    WikiLinkSuggestion.configure({
      search: editable ? options.searchLinks : undefined,
    }),
    DocEmbed.configure({
      load: options.loadEmbed,
      onOpen: options.onOpenLink,
      // Embedded pages render read-only and never embed again.
      extensions: options.loadEmbed
        ? () =>
            noteExtensions({
              editable: false,
              onTagClick: options.onTagClick,
              onOpenLink: options.onOpenLink,
              folding: false,
            })
        : undefined,
    }),
    FileAttachment,
    ObsidianSyntax.configure({ onTagClick: options.onTagClick }),
    ...(folding ? [Folding] : []),
    Markdown,
  ];
}
