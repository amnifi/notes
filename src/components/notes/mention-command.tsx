import { PluginKey } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { Extension, ReactRenderer } from "@tiptap/react";
import Suggestion from "@tiptap/suggestion";
import { BotIcon, CalendarClockIcon } from "lucide-react";
import type { useOptionalAssistant } from "@/components/assistant/assistant-provider";
import { AGENT_TOKEN, hasToken, toolToken } from "@/lib/assistant-picks";
import {
  type DateFormat,
  DEFAULT_DATE_FORMAT,
  nowText,
} from "@/lib/date-format";
import type { SlashItem } from "./slash-command";
import { SlashMenu, type SlashMenuHandle } from "./slash-menu";

type Assistant = NonNullable<ReturnType<typeof useOptionalAssistant>>;

export type MentionOptions = {
  /** The viewer's date and time patterns, read when "now" is picked. */
  dateFormat: () => DateFormat;
  /** The assistant, or null outside the app shell (hides "agent"). */
  assistant: () => Assistant | null;
};

/** The chat's message field, once the panel has rendered it. */
function focusComposer(tries = 10) {
  const field = document.querySelector<HTMLTextAreaElement>(
    "[data-assistant-chat] textarea",
  );
  if (!field) {
    if (tries > 0) requestAnimationFrame(() => focusComposer(tries - 1));
    return;
  }
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
}

/** Opens the chat in agent mode, with the edit tools on for this page. */
function askAgent(assistant: Assistant) {
  if (!assistant.onPage) assistant.setOpen(true);
  // Tokens lead the draft, so text already typed there keeps going with them.
  assistant.draft.setInput((text) => {
    let next = text;
    if (!hasToken(next, toolToken("edit")))
      next = `${toolToken("edit")} ${next}`;
    if (!hasToken(next, AGENT_TOKEN)) next = `${AGENT_TOKEN} ${next}`;
    return next;
  });
  assistant.draft.setTools((tools) =>
    tools.includes("edit") ? tools : [...tools, "edit"],
  );
  // After the editor's own deferred focus, which would take it back.
  requestAnimationFrame(() => focusComposer());
}

function mentionItems(options: MentionOptions): SlashItem[] {
  const assistant = options.assistant();
  return [
    {
      title: "Date and time",
      description: "Insert the current date and time",
      icon: CalendarClockIcon,
      keywords: ["now", "date", "time", "today"],
      run: (chain) => chain.insertContent(nowText(options.dateFormat())),
    },
    ...(assistant
      ? [
          {
            title: "Ask the agent",
            description: "Have the assistant work on this page",
            icon: BotIcon,
            keywords: ["agent", "assistant", "ai", "ask"],
            run: (chain) =>
              chain.command(() => {
                askAgent(assistant);
                return true;
              }),
          } satisfies SlashItem,
        ]
      : []),
  ];
}

function filterItems(items: SlashItem[], query: string) {
  const q = query.toLowerCase().trim();
  if (!q) return items;
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      item.keywords.some((keyword) => keyword.startsWith(q)),
  );
}

/** "@" menu: the current date and time, or hand the page to the agent. */
export const MentionCommand = Extension.create<MentionOptions>({
  name: "mentionCommand",

  addOptions() {
    return { dateFormat: () => DEFAULT_DATE_FORMAT, assistant: () => null };
  },

  addProseMirrorPlugins() {
    const options = this.options;
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        pluginKey: new PluginKey("mentionCommand"),
        char: "@",
        // The default prefix (a space or line start) keeps a@b.com quiet.
        placement: "bottom-start",
        // Not in code blocks, inline code or a callout title.
        allow: ({ state, range }) => {
          const { parent } = state.doc.resolve(range.from);
          const code = state.schema.marks.code;
          return (
            !parent.type.spec.code &&
            parent.type.name !== "calloutTitle" &&
            !(code && state.doc.rangeHasMark(range.from, range.from + 1, code))
          );
        },
        items: ({ query }) => filterItems(mentionItems(options), query),
        command: ({ editor, range, props }) => {
          props.run(editor.chain().focus().deleteRange(range)).run();
        },
        render: () => {
          let renderer:
            | ReactRenderer<
                SlashMenuHandle,
                React.ComponentProps<typeof SlashMenu>
              >
            | undefined;
          let unmount: (() => void) | undefined;
          const extra = { label: "Insert mention", empty: "No matches" };
          return {
            onStart: (props) => {
              renderer = new ReactRenderer(SlashMenu, {
                className: "z-50",
                props: { ...props, ...extra },
                editor: props.editor as Editor,
              });
              unmount = props.mount(renderer.element);
            },
            onUpdate: (props) => renderer?.updateProps({ ...props, ...extra }),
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
