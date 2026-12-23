"use client";

import { Toolbar } from "@base-ui/react/toolbar";
import {
  type ChainedCommands,
  type Editor,
  useEditorState,
} from "@tiptap/react";
import {
  BoldIcon,
  ChevronDownIcon,
  CodeIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  Heading4Icon,
  Heading5Icon,
  Heading6Icon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  ListTodoIcon,
  type LucideIcon,
  PilcrowIcon,
  PlusIcon,
  QuoteIcon,
  SparklesIcon,
  SquareCodeIcon,
  StrikethroughIcon,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import { cn } from "@/lib/utils";
import { AiMenu } from "./ai-menu";
import { setLink } from "./format-menu";

type BlockType = {
  id: string;
  label: string;
  icon: LucideIcon;
  run: (chain: ChainedCommands) => ChainedCommands;
};

const headings: LucideIcon[] = [
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  Heading4Icon,
  Heading5Icon,
  Heading6Icon,
];

const blockTypes: BlockType[] = [
  {
    id: "paragraph",
    label: "Text",
    icon: PilcrowIcon,
    run: (chain) => chain.clearNodes().setParagraph(),
  },
  ...headings.map(
    (icon, index): BlockType => ({
      id: `heading${index + 1}`,
      label: `Heading ${index + 1}`,
      icon,
      run: (chain) =>
        chain.setHeading({ level: (index + 1) as 1 | 2 | 3 | 4 | 5 | 6 }),
    }),
  ),
  {
    id: "bulletList",
    label: "Bulleted list",
    icon: ListIcon,
    run: (chain) => chain.toggleBulletList(),
  },
  {
    id: "orderedList",
    label: "Numbered list",
    icon: ListOrderedIcon,
    run: (chain) => chain.toggleOrderedList(),
  },
  {
    id: "taskList",
    label: "To-do list",
    icon: ListTodoIcon,
    run: (chain) => chain.toggleTaskList(),
  },
  {
    id: "blockquote",
    label: "Quote",
    icon: QuoteIcon,
    run: (chain) => chain.toggleBlockquote(),
  },
  {
    id: "codeBlock",
    label: "Code block",
    icon: SquareCodeIcon,
    run: (chain) => chain.toggleCodeBlock(),
  },
];

/** The innermost block kind the cursor is in, as the picker names it. */
function currentBlock(editor: Editor) {
  if (editor.isActive("codeBlock")) return "codeBlock";
  for (let level = 1; level <= 6; level++) {
    if (editor.isActive("heading", { level })) return `heading${level}`;
  }
  for (const id of ["taskList", "bulletList", "orderedList", "blockquote"]) {
    if (editor.isActive(id)) return id;
  }
  return "paragraph";
}

const itemClass =
  "flex items-center justify-center rounded-[5px] text-muted-foreground [&_svg:not([class*='size-'])]:size-3.5 transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-primary/12 aria-pressed:text-primary aria-pressed:hover:bg-primary/15";

function IconButton({
  icon: Icon,
  label,
  pressed,
  disabled,
  className,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  className?: string;
  onClick: () => void;
}) {
  return (
    <Toolbar.Button
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      disabled={disabled}
      focusableWhenDisabled={false}
      onClick={onClick}
      className={cn(itemClass, "size-6", className)}
    >
      <Icon aria-hidden="true" className="size-4" />
    </Toolbar.Button>
  );
}

function Separator() {
  return <span aria-hidden="true" className="mx-1.5 h-4.5 w-px bg-border" />;
}

function LinkButton({ editor, active }: { editor: Editor; active: boolean }) {
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const finePointer = useFinePointer();
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setDraft(editor.getAttributes("link").href ?? "");
      }}
    >
      <Toolbar.Button
        render={<PopoverTrigger />}
        aria-label="Link"
        aria-pressed={active}
        title="Link"
        className={cn(itemClass, "size-6")}
      >
        <LinkIcon aria-hidden="true" className="size-4" />
      </Toolbar.Button>
      <PopoverContent align="start" finalFocus={false}>
        <form
          className="flex items-center gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            setOpen(false);
            setLink(editor, draft);
          }}
        >
          <Input
            autoFocus={finePointer}
            type="url"
            name="link"
            autoComplete="off"
            spellCheck={false}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Paste a link…"
            aria-label="Link address"
          />
          <Button type="submit" size="sm">
            Apply
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

function AiButton({ editor, empty }: { editor: Editor; empty: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Toolbar.Button
        render={<PopoverTrigger />}
        disabled={empty}
        focusableWhenDisabled={false}
        title={empty ? "Select text to edit with AI" : "Edit with AI"}
        className="flex h-6 items-center gap-1.5 rounded-[5px] px-2 text-xs font-medium text-primary transition-colors outline-none hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50"
      >
        <SparklesIcon aria-hidden="true" className="size-4 fill-primary/20" />
        AI
      </Toolbar.Button>
      <PopoverContent align="end" finalFocus={false} className="w-auto p-1">
        {open ? (
          <AiMenu editor={editor} onClose={() => setOpen(false)} />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/**
 * The formatting controls, driven by the editor's own state. `bar` is the
 * Workspace row under the page header; `floating` is Focus mode's small bar.
 * Base UI's toolbar lets arrow keys walk the buttons; Tab leaves.
 */
export function EditorToolbar({
  editor,
  variant,
  onInsert,
}: {
  editor: Editor;
  variant: "bar" | "floating";
  onInsert: () => void;
}) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      block: currentBlock(editor),
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      strike: editor.isActive("strike"),
      code: editor.isActive("code"),
      link: editor.isActive("link"),
      bulletList: editor.isActive("bulletList"),
      taskList: editor.isActive("taskList"),
      inCode: editor.isActive("codeBlock"),
      empty: editor.state.selection.empty,
    }),
  });
  const current =
    blockTypes.find((type) => type.id === state.block) ?? blockTypes[0];
  const floating = variant === "floating";

  const insert = (
    <Toolbar.Button
      onClick={onInsert}
      className={cn(
        itemClass,
        "h-6 gap-1.5 rounded-[5px] px-2 text-xs font-medium",
      )}
    >
      <PlusIcon aria-hidden="true" className="size-4" />
      Insert
    </Toolbar.Button>
  );
  const bold = (
    <IconButton
      icon={BoldIcon}
      label="Bold"
      pressed={state.bold}
      disabled={state.inCode}
      onClick={() => editor.chain().focus().toggleBold().run()}
    />
  );
  const italic = (
    <IconButton
      icon={ItalicIcon}
      label="Italic"
      pressed={state.italic}
      disabled={state.inCode}
      onClick={() => editor.chain().focus().toggleItalic().run()}
    />
  );

  if (floating) {
    return (
      <Toolbar.Root
        aria-label="Formatting"
        className="sticky bottom-10 z-20 mx-auto mt-auto hidden w-fit items-center gap-1 rounded-xl border bg-popover p-1 text-popover-foreground shadow-float md:flex"
      >
        <AiButton editor={editor} empty={state.empty} />
        <Separator />
        {bold}
        {italic}
        <LinkButton editor={editor} active={state.link} />
        {insert}
      </Toolbar.Root>
    );
  }

  return (
    <Toolbar.Root
      aria-label="Formatting"
      className="sticky top-[calc(var(--header-height)+--spacing(10.5))] z-20 hidden h-8 shrink-0 flex-nowrap items-center overflow-x-auto [scrollbar-width:none] gap-0.5 border-b bg-background px-3 py-1 md:flex"
    >
      <DropdownMenu>
        <Toolbar.Button
          render={<DropdownMenuTrigger />}
          aria-label={`Block type: ${current.label}`}
          className={cn(
            itemClass,
            "h-6 gap-1.5 rounded-[5px] px-2 text-xs font-medium data-popup-open:bg-muted",
          )}
        >
          <current.icon aria-hidden="true" className="size-4" />
          {current.label}
          <ChevronDownIcon aria-hidden="true" className="size-3.5" />
        </Toolbar.Button>
        <DropdownMenuContent
          align="start"
          finalFocus={false}
          className="max-h-80 w-48"
        >
          <DropdownMenuRadioGroup
            value={current.id}
            onValueChange={(value: string) => {
              const type = blockTypes.find((entry) => entry.id === value);
              if (type) type.run(editor.chain().focus()).run();
            }}
          >
            {blockTypes.map((type) => (
              <DropdownMenuRadioItem key={type.id} value={type.id}>
                <type.icon aria-hidden="true" />
                {type.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Separator />
      {bold}
      {italic}
      <IconButton
        icon={StrikethroughIcon}
        label="Strikethrough"
        pressed={state.strike}
        disabled={state.inCode}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      />
      <IconButton
        icon={CodeIcon}
        label="Inline code"
        pressed={state.code}
        disabled={state.inCode}
        onClick={() => editor.chain().focus().toggleCode().run()}
      />
      <LinkButton editor={editor} active={state.link} />
      <Separator />
      <IconButton
        icon={ListIcon}
        label="Bulleted list"
        pressed={state.bulletList}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      />
      <IconButton
        icon={ListTodoIcon}
        label="Checklist"
        pressed={state.taskList}
        onClick={() => editor.chain().focus().toggleTaskList().run()}
      />
      {insert}
      <span className="ms-auto">
        <AiButton editor={editor} empty={state.empty} />
      </span>
    </Toolbar.Root>
  );
}
