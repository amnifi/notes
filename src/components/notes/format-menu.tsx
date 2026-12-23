"use client";

import { CellSelection } from "@tiptap/pm/tables";
import { type Editor, useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  BoldIcon,
  CheckIcon,
  CodeIcon,
  Heading1Icon,
  Heading2Icon,
  ItalicIcon,
  LinkIcon,
  type LucideIcon,
  SparklesIcon,
  StrikethroughIcon,
  XIcon,
} from "lucide-react";
import { useCallback, useState } from "react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { AiMenu } from "./ai-menu";

/** Sets the link on the selection, or the link under the cursor; blank removes it. */
export function setLink(editor: Editor, draft: string) {
  const href = draft.trim();
  const chain = editor.chain().focus().extendMarkRange("link");
  if (href) chain.setLink({ href }).run();
  else chain.unsetLink().run();
}

/**
 * Floating toolbar over a text selection: AI edits, marks, headings and links.
 * AI edits open inside the toolbar from `md` up and in a bottom drawer on phones.
 */
export function FormatMenu({ editor }: { editor: Editor }) {
  const isMobile = useIsMobile();
  const finePointer = useFinePointer();
  const [linkDraft, setLinkDraft] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const closeAi = useCallback(() => setAiOpen(false), []);

  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      strike: editor.isActive("strike"),
      code: editor.isActive("code"),
      link: editor.isActive("link"),
      h1: editor.isActive("heading", { level: 1 }),
      h2: editor.isActive("heading", { level: 2 }),
    }),
  });

  function applyLink() {
    setLink(editor, linkDraft ?? "");
    setLinkDraft(null);
  }

  return (
    <>
      <BubbleMenu
        editor={editor}
        options={{ placement: "top", offset: 8 }}
        // Cell selections get the table menu instead.
        shouldShow={({ editor, state }) =>
          editor.isEditable &&
          !state.selection.empty &&
          !(state.selection instanceof CellSelection) &&
          !editor.isActive("codeBlock")
        }
        className="z-40 flex items-center gap-0.5 rounded-[0.8125rem] border bg-popover p-1 text-popover-foreground shadow-float"
      >
        {aiOpen && !isMobile ? (
          <AiMenu editor={editor} onClose={closeAi} />
        ) : linkDraft !== null ? (
          <form
            className="flex items-center gap-1"
            onSubmit={(event) => {
              event.preventDefault();
              applyLink();
            }}
          >
            <input
              // biome-ignore lint/a11y/noAutofocus: opened on purpose from the link button.
              autoFocus={finePointer}
              type="url"
              name="link"
              autoComplete="off"
              spellCheck={false}
              value={linkDraft}
              onChange={(event) => setLinkDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setLinkDraft(null);
                  editor.commands.focus();
                }
              }}
              placeholder="Paste a link…"
              aria-label="Link address"
              className="h-10 w-48 rounded-full bg-transparent px-2.5 text-base outline-none sm:h-8 sm:w-56 sm:text-sm"
            />
            <MenuButton icon={CheckIcon} label="Apply link" type="submit" />
            <MenuButton
              icon={XIcon}
              label="Cancel"
              onClick={() => {
                setLinkDraft(null);
                editor.commands.focus();
              }}
            />
          </form>
        ) : (
          <>
            <button
              type="button"
              title="Edit with AI"
              onClick={() => setAiOpen(true)}
              className="flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-bold text-primary transition-colors outline-none hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/40 sm:h-8"
            >
              <SparklesIcon className="size-4 fill-primary/20" />
              AI
            </button>
            <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
            {/* Phones get the common marks only, so the bar fits 360px;
              headings stay a "/" away. */}
            <MenuButton
              icon={Heading1Icon}
              label="Heading 1"
              className="hidden sm:flex"
              active={active.h1}
              onClick={() =>
                editor.chain().focus().toggleHeading({ level: 1 }).run()
              }
            />
            <MenuButton
              icon={Heading2Icon}
              label="Heading 2"
              className="hidden sm:flex"
              active={active.h2}
              onClick={() =>
                editor.chain().focus().toggleHeading({ level: 2 }).run()
              }
            />
            <span
              aria-hidden="true"
              className="mx-1 hidden h-5 w-px bg-border sm:block"
            />
            <MenuButton
              icon={BoldIcon}
              label="Bold"
              active={active.bold}
              onClick={() => editor.chain().focus().toggleBold().run()}
            />
            <MenuButton
              icon={ItalicIcon}
              label="Italic"
              active={active.italic}
              onClick={() => editor.chain().focus().toggleItalic().run()}
            />
            <MenuButton
              icon={StrikethroughIcon}
              label="Strikethrough"
              className="hidden sm:flex"
              active={active.strike}
              onClick={() => editor.chain().focus().toggleStrike().run()}
            />
            <MenuButton
              icon={CodeIcon}
              label="Inline code"
              active={active.code}
              onClick={() => editor.chain().focus().toggleCode().run()}
            />
            <MenuButton
              icon={LinkIcon}
              label="Link"
              active={active.link}
              onClick={() =>
                setLinkDraft(editor.getAttributes("link").href ?? "")
              }
            />
          </>
        )}
      </BubbleMenu>
      {isMobile ? (
        <Drawer
          open={aiOpen}
          onOpenChange={(open) => {
            setAiOpen(open);
            if (!open) editor.commands.focus();
          }}
          showSwipeHandle
        >
          <DrawerContent className="rounded-t-2xl pb-[env(safe-area-inset-bottom)]">
            <DrawerHeader className="text-left">
              <DrawerTitle>Edit with AI</DrawerTitle>
              <DrawerDescription className="sr-only">
                Rewrite the selected text.
              </DrawerDescription>
            </DrawerHeader>
            <div className="p-4 pt-2">
              {aiOpen ? (
                <AiMenu editor={editor} onClose={closeAi} inDrawer />
              ) : null}
            </div>
          </DrawerContent>
        </Drawer>
      ) : null}
    </>
  );
}

function MenuButton({
  icon: Icon,
  label,
  active = false,
  type = "button",
  className,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  type?: "button" | "submit";
  className?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type={type}
      aria-label={label}
      aria-pressed={type === "button" ? active : undefined}
      title={label}
      onClick={onClick}
      className={cn(
        "flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 sm:size-8",
        active &&
          "bg-primary/12 text-primary hover:bg-primary/15 hover:text-primary",
        className,
      )}
    >
      <Icon className="size-4" />
    </button>
  );
}
