import { PluginKey, TextSelection } from "@tiptap/pm/state";
import type { ChainedCommands, Editor } from "@tiptap/react";
import { Extension, ReactRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import {
  CodeIcon,
  CodeXmlIcon,
  EyeOffIcon,
  FileTextIcon,
  GitForkIcon,
  GlobeIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  Heading4Icon,
  Heading5Icon,
  Heading6Icon,
  ImageIcon,
  Link2Icon,
  ListIcon,
  ListOrderedIcon,
  ListTodoIcon,
  type LucideIcon,
  MessageSquareWarningIcon,
  MinusIcon,
  PaperclipIcon,
  PilcrowIcon,
  QuoteIcon,
  RadicalIcon,
  SigmaIcon,
  SlidersHorizontalIcon,
  SuperscriptIcon,
  TableIcon,
} from "lucide-react";
import { calloutTypes } from "./callout";
import { newMath } from "./math";
import { SlashMenu, type SlashMenuHandle } from "./slash-menu";

export type SlashItem = {
  title: string;
  description: string;
  icon: LucideIcon;
  /** Extra words the filter matches, e.g. "h1" for Heading 1. */
  keywords: string[];
  run: (chain: ChainedCommands) => ChainedCommands;
  /** Only listed once the query matches, to keep the open menu short. */
  searchOnly?: boolean;
};

export const slashItems: SlashItem[] = [
  {
    title: "Text",
    description: "Plain paragraph",
    icon: PilcrowIcon,
    keywords: ["paragraph", "p"],
    run: (chain) => chain.setParagraph(),
  },
  {
    title: "Heading 1",
    description: "Large section heading",
    icon: Heading1Icon,
    keywords: ["h1", "title", "#"],
    run: (chain) => chain.setHeading({ level: 1 }),
  },
  {
    title: "Heading 2",
    description: "Medium section heading",
    icon: Heading2Icon,
    keywords: ["h2", "subtitle", "##"],
    run: (chain) => chain.setHeading({ level: 2 }),
  },
  {
    title: "Heading 3",
    description: "Small section heading",
    icon: Heading3Icon,
    keywords: ["h3", "###"],
    run: (chain) => chain.setHeading({ level: 3 }),
  },
  // Smaller headings stay out of the open menu; "/h4" finds them.
  ...([4, 5, 6] as const).map(
    (level): SlashItem => ({
      title: `Heading ${level}`,
      description: "Minor heading",
      icon: [Heading4Icon, Heading5Icon, Heading6Icon][level - 4],
      keywords: [`h${level}`, "#".repeat(level)],
      run: (chain) => chain.setHeading({ level }),
      searchOnly: true,
    }),
  ),
  {
    title: "Bulleted list",
    description: "Simple bulleted list",
    icon: ListIcon,
    keywords: ["ul", "unordered", "-"],
    run: (chain) => chain.toggleBulletList(),
  },
  {
    title: "Numbered list",
    description: "List with numbering",
    icon: ListOrderedIcon,
    keywords: ["ol", "ordered", "1."],
    run: (chain) => chain.toggleOrderedList(),
  },
  {
    title: "To-do list",
    description: "Track tasks with checkboxes",
    icon: ListTodoIcon,
    keywords: ["todo", "task", "checkbox", "[]"],
    run: (chain) => chain.toggleTaskList(),
  },
  {
    title: "Quote",
    description: "Capture a quotation",
    icon: QuoteIcon,
    keywords: ["blockquote", ">"],
    run: (chain) => chain.toggleBlockquote(),
  },
  {
    title: "Callout",
    description: "Highlighted note, tip or warning",
    icon: MessageSquareWarningIcon,
    keywords: ["callout", "admonition", "[!", "alert"],
    run: (chain) => chain.setCallout({ type: "note" }),
  },
  // One entry per type, so "/warn" or "/tip" goes straight there.
  ...calloutTypes.map(
    (entry): SlashItem => ({
      title: `${entry.label} callout`,
      description: `Callout of type [!${entry.type}]`,
      icon: entry.icon,
      keywords: [entry.type, ...entry.aliases],
      run: (chain) => chain.setCallout({ type: entry.type }),
      searchOnly: true,
    }),
  ),
  {
    title: "Code block",
    description: "Fenced code snippet",
    icon: CodeIcon,
    keywords: ["code", "pre", "```"],
    run: (chain) => chain.toggleCodeBlock(),
  },
  {
    title: "Diagram",
    description: "Mermaid flowchart, sequence, gantt…",
    icon: GitForkIcon,
    keywords: ["mermaid", "diagram", "flowchart", "chart", "sequence", "gantt"],
    run: (chain) => chain.setCodeBlock({ language: "mermaid" }),
  },
  {
    title: "Table",
    description: "3 × 3 grid with a header row",
    icon: TableIcon,
    keywords: ["table", "grid", "rows", "columns", "|"],
    run: (chain) =>
      chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
  },
  {
    title: "Image",
    description: "Upload a picture",
    icon: ImageIcon,
    keywords: ["image", "picture", "photo", "upload", "img"],
    run: (chain) => chain.pickImage(),
  },
  {
    title: "Attachment",
    description: "PDF, audio, video or file",
    icon: PaperclipIcon,
    keywords: ["file", "attach", "pdf", "audio", "video", "upload"],
    run: (chain) => chain.pickFile(),
  },
  {
    title: "Link to page",
    description: "Link another doc or note by title",
    icon: Link2Icon,
    keywords: ["link", "wikilink", "[[", "page", "doc", "note"],
    run: (chain) => chain.insertContent("[["),
  },
  {
    title: "Embed page",
    description: "Show another doc or a section of it",
    icon: FileTextIcon,
    keywords: ["embed", "transclude", "![[", "page", "doc"],
    run: (chain) => chain.insertContent("![["),
    searchOnly: true,
  },
  {
    title: "Web page",
    description: "Embed YouTube, Figma or any https page",
    icon: GlobeIcon,
    keywords: ["embed", "iframe", "youtube", "video", "web", "url", "figma"],
    run: (chain) => chain.insertHtmlBlock(),
  },
  {
    title: "Math block",
    description: "LaTeX equation on its own line",
    icon: SigmaIcon,
    keywords: ["math", "latex", "equation", "katex", "$$", "formula"],
    run: (chain) => chain.command(({ editor }) => newMath(editor, "block")),
  },
  {
    title: "Inline math",
    description: "LaTeX inside the sentence",
    icon: RadicalIcon,
    keywords: ["math", "latex", "inline", "$", "formula"],
    run: (chain) => chain.command(({ editor }) => newMath(editor, "inline")),
    searchOnly: true,
  },
  {
    title: "Footnote",
    description: "Numbered note at the end",
    icon: SuperscriptIcon,
    keywords: ["footnote", "note", "reference", "[^", "citation"],
    run: (chain) => chain.insertFootnote(),
  },
  {
    title: "Properties",
    description: "Tags and fields at the top (YAML)",
    icon: SlidersHorizontalIcon,
    keywords: ["properties", "frontmatter", "yaml", "metadata", "tags", "---"],
    run: (chain) => chain.insertFrontmatter(),
  },
  {
    title: "Comment",
    description: "Hidden %%comment%%, only seen while editing",
    icon: EyeOffIcon,
    keywords: ["comment", "%%", "hidden", "private"],
    run: (chain) =>
      chain.insertContent("%%  %%").command(({ tr }) => {
        // Cursor between the markers.
        tr.setSelection(TextSelection.create(tr.doc, tr.selection.from - 3));
        return true;
      }),
    searchOnly: true,
  },
  {
    title: "HTML",
    description: "Raw HTML block",
    icon: CodeXmlIcon,
    keywords: ["html", "raw", "<"],
    run: (chain) => chain.insertHtmlBlock("<div>\n  \n</div>"),
    searchOnly: true,
  },
  {
    title: "Divider",
    description: "Horizontal rule",
    icon: MinusIcon,
    keywords: ["hr", "rule", "line", "---"],
    run: (chain) => chain.setHorizontalRule(),
  },
];

function matchItems(q: string) {
  return slashItems.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      item.keywords.some((keyword) => keyword.startsWith(q)),
  );
}

function filterItems(query: string) {
  const q = query.toLowerCase().trim();
  if (!q) return slashItems.filter((item) => !item.searchOnly);
  return matchItems(q);
}

/**
 * The Insert dialog's list: it has room for the blocks "/" keeps to searches,
 * all but the one-per-type callouts, which a search still finds.
 */
export function insertItems(query: string) {
  const q = query.toLowerCase().trim();
  if (q) return matchItems(q);
  return slashItems.filter((item) => !item.title.endsWith(" callout"));
}

/** Notion-style "/" menu for turning the current line into another block. */
export const SlashCommand = Extension.create({
  name: "slashCommand",

  addProseMirrorPlugins() {
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        pluginKey: new PluginKey("slashCommand"),
        char: "/",
        placement: "bottom-start",
        // Not in code, nor in a callout title, which only holds text.
        allow: ({ state, range }) => {
          const { parent } = state.doc.resolve(range.from);
          return !parent.type.spec.code && parent.type.name !== "calloutTitle";
        },
        items: ({ query }) => filterItems(query),
        command: ({ editor, range, props }) => {
          props.run(editor.chain().focus().deleteRange(range)).run();
        },
        render: () => {
          let renderer:
            | ReactRenderer<
                SlashMenuHandle,
                SuggestionProps<SlashItem, SlashItem>
              >
            | undefined;
          let unmount: (() => void) | undefined;
          return {
            onStart: (props) => {
              renderer = new ReactRenderer(SlashMenu, {
                className: "z-50",
                props,
                editor: props.editor as Editor,
              });
              unmount = props.mount(renderer.element);
            },
            onUpdate: (props) => renderer?.updateProps(props),
            onKeyDown: ({ event }) => renderer?.ref?.onKeyDown(event) ?? false,
            onExit: () => {
              unmount?.();
              renderer?.destroy();
              renderer = undefined;
            },
          };
        },
      }),
    ];
  },
});
