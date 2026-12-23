"use client";

import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import {
  BellPlusIcon,
  Building2Icon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftRightIcon,
  ClipboardCopyIcon,
  DownloadIcon,
  EllipsisIcon,
  FileCodeIcon,
  FilePlus2Icon,
  FileTextIcon,
  FileUpIcon,
  ImageIcon,
  KeyboardIcon,
  Link2Icon,
  ListTreeIcon,
  LockIcon,
  type LucideIcon,
  MapIcon,
  PaperclipIcon,
  PencilIcon,
  PlusIcon,
  ScanIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react";
import Link from "next/link";
import { unstable_rethrow, useRouter } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  createDoc,
  restoreDoc,
  trashDoc,
  updateDoc,
} from "@/app/app/docs/actions";
import {
  deleteNote,
  discardBlankNote,
  promoteNote,
  restoreNote,
  updateNote,
} from "@/app/app/notes/actions";
import {
  createLinkedDocAction,
  embedAction,
  linkTargetsAction,
  resolveLinkAction,
} from "@/app/app/v1/link-actions";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import {
  InspectorToggleButton,
  SidebarToggleButton,
  ToolbarSeparator,
} from "@/components/app/window-toolbar";
import { useOptionalAssistant } from "@/components/assistant/assistant-provider";
import { StatusPill } from "@/components/brand/primitives";
import { ItemCategories } from "@/components/categories/category-picker";
import { trashWithTab } from "@/components/docs/doc-tabs-store";
import { ShareDialog } from "@/components/docs/share-dialog";
import { StarButton } from "@/components/docs/star-button";
import { parseReminder } from "@/components/reminders/parse";
import {
  ReminderDialog,
  type ReminderDraft,
} from "@/components/reminders/reminder-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSidebar } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useDateFormat } from "@/components/use-date-format";
import { useUnsavedWarning } from "@/hooks/use-unsaved-warning";
import type { Category } from "@/lib/category";
import { REVISE_ENABLED } from "@/lib/features";
import { cn } from "@/lib/utils";
import { AiAutocomplete, useAutocompleteSetting } from "./ai-autocomplete";
import { BacktickPair } from "./backtick-pair";
import { CompositionInputRules } from "./composition-input-rules";
import {
  countWords,
  SaveLine,
  SavePill,
  type SaveStatus,
  useOffline,
  useRelativeTime,
  useRememberedFlag,
} from "./doc-chrome";
import { DocMinimap } from "./doc-minimap";
import { DocToc, DocTocSheet } from "./doc-toc";
import { EditorToolbar } from "./editor-toolbar";
import { noteExtensions } from "./extensions";
import { FileUpload } from "./file-attachment";
import { FindBar, FindReplace } from "./find-replace";
import { FormatMenu } from "./format-menu";
import { ImageUpload, uploadsInFlight } from "./image-upload";
import { InsertMenu } from "./insert-menu";
import { KeyboardToolbar, ToolButton } from "./keyboard-toolbar";
import { MarkdownClipboard } from "./markdown-clipboard";
import { MathDialog, type MathEdit } from "./math";
import { MentionCommand } from "./mention-command";
import { EditorShortcuts, ShortcutsDialog } from "./shortcuts-dialog";
import { SlashCommand } from "./slash-command";
import { SourceMirror } from "./source-mirror";
import type { WikiTarget } from "./wikilink";

type Patch = { title?: string; content?: string };

const AUTOSAVE_DELAY_MS = 800;

/** Where the outline rail fits, in the editor's own width. */
const OUTLINE_MIN_WIDTH = 1024;

/**
 * Open editors per note id. React may unmount and remount an editor at once
 * (Strict Mode, a re-keyed tree); a blank note is only discarded once none is
 * left showing it.
 */
const openEditors = new Map<string, number>();

type EditorKind = "note" | "doc";

/** One way a doc is shared, shown as a pill under its title. */
export type Audience = { kind: "team" | "people" | "link"; label: string };

const audienceIcons: Record<Audience["kind"], LucideIcon> = {
  team: Building2Icon,
  people: UsersIcon,
  link: Link2Icon,
};

/** Shared editor for notes and docs; `kind` picks the actions and menu items. */
export function NoteEditor({
  note,
  kind = "note",
  trail = [],
  madeFromNote,
  readOnly = false,
  canTrash = true,
  starred = false,
  spaceName = "Personal",
  audience,
  updatedAt,
  subDocCount = 0,
  subDocsRail,
  backlinks,
  backlinksRail,
  categories,
  children,
}: {
  note: { id: string; title: string; content: string };
  kind?: EditorKind;
  /** Ancestor docs, root first, for the breadcrumb. */
  trail?: { id: string; title: string }[];
  /** Title of the note this doc was promoted from. */
  madeFromNote?: string | null;
  /** Viewer with no edit rights: no toolbar, no autosave. */
  readOnly?: boolean;
  /** Only the author can move a doc to Trash. */
  canTrash?: boolean;
  starred?: boolean;
  /** Kept for compatibility; the editor now owns its own chrome. */
  layout?: "page" | "embedded";
  /** Name of the space the doc lives in, first breadcrumb. */
  spaceName?: string;
  /** Who else can open the doc; empty means only you. */
  audience?: Audience[];
  /** ISO time of the last edit. */
  updatedAt?: string;
  /** Sub-docs under this doc, for the phone action bar. */
  subDocCount?: number;
  /** Rendered under the body, e.g. the sub-docs list. */
  children?: React.ReactNode;
  /** Shown under the contents rail; `children` hide while the rail shows. */
  subDocsRail?: React.ReactNode;
  /** Pages linking here, always under the body. */
  backlinks?: React.ReactNode;
  /** A link down to `backlinks`, under the contents rail. */
  backlinksRail?: React.ReactNode;
  /** The viewer's categories on it; left out (public pages) hides them. */
  categories?: Category[];
}) {
  const isDoc = kind === "doc";
  const save = isDoc ? updateDoc : updateNote;
  const [title, setTitle] = useState(note.title);
  const [status, setStatus] = useState<SaveStatus>("saved");
  // Queued or failed edits are lost if the tab closes; saved ones are not.
  useUnsavedWarning(status !== "saved");
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  /** Raw Markdown while the source view is open; null shows the editor. */
  const [source, setSource] = useState<string | null>(null);
  const [tocOpen, setTocOpen] = useRememberedFlag("editor-outline", true);
  const [minimapOpen, setMinimapOpen] = useRememberedFlag(
    "editor-minimap",
    false,
  );
  /** The quieter writing layout; desktop only, and it lasts for this page. */
  const [focusMode, setFocusMode] = useState(false);
  const [insertOpen, setInsertOpen] = useState(false);
  const [tocSheet, setTocSheet] = useState(false);
  const [editing, setEditing] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [editedAt, setEditedAt] = useState(updatedAt ?? null);
  const [mathEdit, setMathEdit] = useState<MathEdit | null>(null);
  /** null hides the find bar; true also shows the replace row. */
  const [find, setFind] = useState<boolean | null>(null);
  const [shortcuts, setShortcuts] = useState(false);
  const [reminderDraft, setReminderDraft] = useState<ReminderDraft | null>(
    null,
  );
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const [words, setWords] = useState(() =>
    countWords(note.content.replace(/[#>*`_[\]()|~-]/g, " ")),
  );
  const contentRef = useRef(note.content);
  // Read by AI autocomplete on each pause, so they stay refs. Viewers and
  // public pages (no assistant) don't ask.
  const autocompleteOn = useAutocompleteSetting(
    useOptionalAssistant() !== null && !readOnly,
  );
  const latestTitle = useRef(title);
  useEffect(() => {
    latestTitle.current = title;
  }, [title]);
  const offline = useOffline();
  const edited = useRelativeTime(editedAt);
  const sourceRef = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const pending = useRef<Patch>({});
  const timer = useRef<number | undefined>(undefined);
  /** Toast shown for the current run of failed saves; one per run, not per retry. */
  const saveFailedToast = useRef<string | number | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  /** The body has no text; kept from updates so an unmount can still read it. */
  const bodyEmpty = useRef(note.content.trim() === "");

  // Grow the title to fit its text where `field-sizing` is unsupported (Firefox).
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the title changes
  useLayoutEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [title]);

  // Same for the Markdown source view.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the source changes
  useLayoutEffect(() => {
    const el = sourceRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [source]);

  async function flush() {
    window.clearTimeout(timer.current);
    const patch = pending.current;
    if (patch.title === undefined && patch.content === undefined) return;
    pending.current = {};
    setStatus("saving");
    try {
      const ok = await save({ id: note.id, ...patch });
      const more =
        pending.current.title !== undefined ||
        pending.current.content !== undefined;
      setStatus(!ok ? "error" : more ? "unsaved" : "saved");
      // Keep what failed, so Retry or the next change sends it again.
      if (!ok) pending.current = { ...patch, ...pending.current };
      if (ok) {
        setEditedAt(new Date().toISOString());
        if (saveFailedToast.current !== null) {
          toast.dismiss(saveFailedToast.current);
          saveFailedToast.current = null;
        }
      } else {
        notifySaveFailed();
      }
    } catch {
      // Keep the failed edit so the next change (or leaving) retries it.
      pending.current = { ...patch, ...pending.current };
      setStatus("error");
      notifySaveFailed();
    }
  }

  /** Toasts the first failure of a run; the SavePill carries the state after. */
  function notifySaveFailed() {
    if (saveFailedToast.current !== null) return;
    saveFailedToast.current = navigator.onLine
      ? toast.error("Couldn't save", {
          description: "Your latest changes will retry with your next edit.",
        })
      : toast.warning("You're offline", {
          description: "Your changes will save once you're back online.",
        });
  }

  function schedule(patch: Patch) {
    Object.assign(pending.current, patch);
    setStatus("unsaved");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, AUTOSAVE_DELAY_MS);
  }

  // A save that failed offline is kept in `pending`; send it once the
  // connection is back instead of waiting for the next keystroke.
  const retry = useEffectEvent(() => void flush());
  useEffect(() => {
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  /** Tag and link clicks; a ref so the editor, built once, sees fresh state. */
  const links = useRef({
    tag: (_tag: string) => {},
    open: (_link: WikiTarget) => {},
  });
  useEffect(() => {
    links.current = { tag: openTag, open: (link) => void openLink(link) };
  });

  // Read by the "@" menu when an item is picked, so they stay refs too.
  const dateFormat = useDateFormat();
  const mentionAssistant = useOptionalAssistant();
  const mentions = useRef({ dateFormat, assistant: mentionAssistant });
  useEffect(() => {
    mentions.current = { dateFormat, assistant: mentionAssistant };
  });

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      ...noteExtensions({
        editable: !readOnly,
        onTagClick: (tag) => links.current.tag(tag),
        onOpenLink: (link) => links.current.open(link),
        searchLinks: linkTargetsAction,
        loadEmbed: embedAction,
        onMathEdit: setMathEdit,
      }),
      ImageUpload,
      FileUpload,
      FindReplace.configure({ onOpen: (replace) => setFind(replace) }),
      EditorShortcuts.configure({ onOpen: () => setShortcuts(true) }),
      Placeholder.configure({
        placeholder: ({ node }) =>
          node.type.name === "heading"
            ? `Heading ${node.attrs.level}`
            : "Write something, or type '/' for blocks…",
      }),
      MarkdownClipboard,
      SlashCommand,
      MentionCommand.configure({
        dateFormat: () => mentions.current.dateFormat,
        assistant: () => mentions.current.assistant,
      }),
      CompositionInputRules,
      BacktickPair,
      AiAutocomplete.configure({
        enabled: () => autocompleteOn.current,
        title: () => latestTitle.current,
      }),
    ],
    editable: !readOnly,
    content: contentRef.current,
    contentType: "markdown",
    editorProps: {
      attributes: {
        class: "note-content",
        "aria-label": isDoc ? "Doc body" : "Note body",
      },
    },
    onUpdate: ({ editor }) => {
      if (readOnly) return;
      bodyEmpty.current = editor.isEmpty;
      schedule({ content: editor.getMarkdown() });
      setWords(countWords(editor.getText()));
    },
  });

  // Docs open read-first on phones; Edit turns typing on.
  const canType = !readOnly && (!isDoc || !isMobile || editing);

  // The assistant reads this editor's content, cursor and selection, and
  // edits it; renaming goes through the title field's own save.
  const assistant = useOptionalAssistant();
  const registerEditor = assistant?.registerEditor;
  const rename = useRef<(title: string) => void>(() => {});
  useEffect(() => {
    rename.current = (next) => {
      setTitle(next);
      schedule({ title: next });
    };
  });
  useEffect(() => {
    if (!editor || !registerEditor) return;
    return registerEditor(
      editor,
      { kind, id: note.id, title, canEdit: !readOnly },
      { rename: (next) => rename.current(next) },
    );
  }, [editor, registerEditor, kind, note.id, title, readOnly]);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 47.99rem)");
    const sync = () => setIsMobile(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    // `false`: toggling editability must not emit an update, or opening a
    // doc would autosave it.
    editor?.setEditable(canType, false);
    // Editability isn't a transaction; tell the blocks' controls it changed.
    editor?.emit("transaction", {
      editor,
      transaction: editor.state.tr,
      appendedTransactions: [],
    });
  }, [editor, canType]);

  // Focus folds the library panel and puts it back on the way out.
  const sidebar = useSidebar();
  const panel = useRef(sidebar);
  useEffect(() => {
    panel.current = sidebar;
  });
  useEffect(() => {
    if (!focusMode) return;
    const wasOpen = panel.current.open;
    panel.current.setOpen(false);
    return () => {
      if (wasOpen) panel.current.setOpen(true);
    };
  }, [focusMode]);

  // A fresh note puts the cursor in its title, ready to type.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per note
  useEffect(() => {
    if (readOnly || isDoc) return;
    if (note.title === "untitled" && note.content.trim() === "") {
      titleRef.current?.focus();
    }
  }, []);

  // A note left without a title or a word is removed on the way out, so a
  // stray tap on New note doesn't leave an "Untitled" behind.
  const isBlank = useRef<() => boolean>(() => false);
  useEffect(() => {
    isBlank.current = () =>
      !isDoc &&
      !readOnly &&
      ["", "untitled"].includes(latestTitle.current.trim()) &&
      bodyEmpty.current;
  });
  useEffect(() => {
    const id = note.id;
    openEditors.set(id, (openEditors.get(id) ?? 0) + 1);
    return () => {
      const left = (openEditors.get(id) ?? 1) - 1;
      if (left > 0) openEditors.set(id, left);
      else openEditors.delete(id);
      if (!isBlank.current()) return;
      // A remount in the same tick (Strict Mode) counts the editor back in.
      window.setTimeout(() => {
        if (!openEditors.has(id)) void discardBlankNote(id).catch(() => {});
      }, 0);
    };
  }, [note.id]);

  // Save whatever is still queued when leaving the page or closing the tab.
  // biome-ignore lint/correctness/useExhaustiveDependencies: flush reads refs only.
  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      void flush();
    };
  }, []);

  function openTag(tag: string) {
    router.push(`/app/v1/tags/${encodeURIComponent(tag)}`);
  }

  /** Scroll to a heading (by its text) or a `^block-id` in this page. */
  function scrollToAnchor(anchor: string | null) {
    const root = editor?.view.dom;
    if (!root || !anchor) return false;
    const want = anchor.trim().toLowerCase();
    const target = anchor.startsWith("^")
      ? root.querySelector(`[data-block-id="${CSS.escape(anchor.slice(1))}"]`)
      : Array.from(root.querySelectorAll("h1, h2, h3, h4, h5, h6")).find(
          (heading) => heading.textContent?.trim().toLowerCase() === want,
        );
    target?.scrollIntoView({ behavior: smoothScroll(), block: "start" });
    return Boolean(target);
  }

  async function openLink({ target, anchor }: WikiTarget) {
    if (!target) {
      scrollToAnchor(anchor);
      return;
    }
    try {
      const found = await resolveLinkAction(target);
      if (found?.id === note.id) {
        scrollToAnchor(anchor);
      } else if (found) {
        const hash = anchor ? `#${encodeURIComponent(anchor)}` : "";
        router.push(
          `/app/${found.kind === "doc" ? "docs" : "notes"}/${found.id}${hash}`,
        );
      } else if (readOnly) {
        toast.info(`Nothing is called “${target}”`);
      } else {
        toast.info(`No page called “${target}”`, {
          description: "Create it as a new doc?",
          action: {
            label: "Create",
            onClick: async () => {
              const id = await createLinkedDocAction(target);
              if (id) router.push(`/app/docs/${id}`);
            },
          },
        });
      }
    } catch (error) {
      unstable_rethrow(error);
      toast.failed("Couldn't open the link", error);
    }
  }

  // A link to a section (`#Heading` or `#^block`) lands on it once drawn.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per editor
  useEffect(() => {
    if (!editor || !window.location.hash) return;
    const anchor = decodeURIComponent(window.location.hash.slice(1));
    const frame = window.requestAnimationFrame(() => scrollToAnchor(anchor));
    return () => window.cancelAnimationFrame(frame);
  }, [editor]);

  function markdown() {
    return source ?? editor?.getMarkdown() ?? note.content;
  }

  function toggleSource() {
    // A finished upload inserts into the editor; while the source view is
    // open that would autosave stale editor Markdown over the source edits.
    if (source === null && editor && uploadsInFlight(editor) > 0) {
      toast.info("Image still uploading", {
        description: "Switch to the source view once it's in.",
      });
      return;
    }
    if (source === null) {
      setSource(markdown());
      return;
    }
    // Load the edited source back; it is already queued for saving as typed.
    if (!readOnly) {
      editor?.commands.setContent(source, {
        contentType: "markdown",
        emitUpdate: false,
      });
    }
    setSource(null);
  }

  /** A reminder from the line the cursor is on (a to-do, say), or the page. */
  function remindMe() {
    const line = editor?.state.selection.$from.parent.textContent.trim() ?? "";
    const parsed = parseReminder(line || shownTitle);
    setReminderDraft({
      title: parsed.title || shownTitle,
      dueAt: parsed.dueAt,
      remind: true,
      repeat: parsed.repeat,
      ...(isDoc ? { docId: note.id } : { noteId: note.id }),
    });
  }

  async function turnIntoDoc() {
    await flush();
    // promoteNote redirects to the new doc; it only returns when it fails.
    try {
      await promoteNote(note.id);
    } catch (error) {
      unstable_rethrow(error);
      toast.failed("Couldn't add to Docs", error);
    }
  }

  async function copyMarkdown() {
    const body = markdown();
    const text = body ? `# ${title}\n\n${body}\n` : `# ${title}\n`;
    if (!(await toast.copied(text, "Markdown copied"))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  function downloadMarkdown() {
    const blob = new Blob([`${markdown()}\n`], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${title.replace(/[\\/:*?"<>|]+/g, "-").trim() || "untitled"}.md`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Markdown downloaded");
  }

  const minutes = Math.max(1, Math.ceil(words / 200));
  const shownTitle = title && title !== "untitled" ? title : "Untitled";
  const parent = trail.length > 0 ? trail[trail.length - 1] : null;
  const backHref = isDoc
    ? parent
      ? `/app/docs/${parent.id}`
      : "/app/docs"
    : "/app/notes";
  const eyebrow = isDoc
    ? parent
      ? `${spaceName} · ${displayName(parent.title)}`
      : spaceName
    : "Note";

  /** The rail where it fits; the bottom sheet where it doesn't. */
  function showContents() {
    const wide = (rootRef.current?.offsetWidth ?? 0) >= OUTLINE_MIN_WIDTH;
    if (wide) setTocOpen(!tocOpen);
    else setTocSheet(true);
  }

  const actionsMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-lg"
            className="size-10 text-muted-foreground md:size-8"
            aria-label={isDoc ? "Doc actions" : "Note actions"}
          />
        }
      >
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-56">
        <DropdownMenuItem
          className="min-h-10 md:min-h-8"
          onClick={toggleSource}
        >
          {source === null ? <FileCodeIcon /> : <FileTextIcon />}
          {source === null ? "View Markdown source" : "Show formatted"}
        </DropdownMenuItem>
        {source === null ? (
          <DropdownMenuItem
            className="min-h-10 md:min-h-8"
            onClick={() => setFind(false)}
          >
            <SearchIcon />
            {canType ? "Find and replace" : "Find in page"}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          className="min-h-10 md:min-h-8"
          onClick={showContents}
        >
          <ListTreeIcon />
          Contents
        </DropdownMenuItem>
        <DropdownMenuCheckboxItem
          className="hidden min-h-10 md:flex md:min-h-8"
          checked={minimapOpen}
          onCheckedChange={setMinimapOpen}
        >
          <MapIcon />
          Minimap
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        {canType && source === null ? (
          <>
            <DropdownMenuItem
              className="min-h-10 md:min-h-8"
              onClick={() => editor?.chain().focus().pickImage().run()}
            >
              <ImageIcon />
              Insert image
            </DropdownMenuItem>
            <DropdownMenuItem
              className="min-h-10 md:min-h-8"
              onClick={() => editor?.chain().focus().pickFile().run()}
            >
              <PaperclipIcon />
              Attach file
            </DropdownMenuItem>
            <DropdownMenuItem
              className="min-h-10 md:min-h-8"
              disabled={
                editor?.state.doc.firstChild?.type.name === "frontmatter"
              }
              onClick={() => editor?.chain().focus().insertFrontmatter().run()}
            >
              <SlidersHorizontalIcon />
              Add properties
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuItem
          className="hidden min-h-10 md:flex md:min-h-8"
          onClick={() => setShortcuts(true)}
        >
          <KeyboardIcon />
          Keyboard shortcuts
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="min-h-10 md:min-h-8"
          onClick={copyMarkdown}
        >
          {copied ? <CheckIcon /> : <ClipboardCopyIcon />}
          {copied ? "Copied" : "Copy as Markdown"}
        </DropdownMenuItem>
        <DropdownMenuItem
          className="min-h-10 md:min-h-8"
          onClick={downloadMarkdown}
        >
          <DownloadIcon />
          Download .md
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {/* A reminder is the viewer's own, so view-only docs offer it too. */}
        {REVISE_ENABLED ? (
          <DropdownMenuItem className="min-h-10 md:min-h-8" onClick={remindMe}>
            <BellPlusIcon />
            Remind me…
          </DropdownMenuItem>
        ) : null}
        {readOnly ? null : isDoc ? (
          <DropdownMenuItem
            className="min-h-10 md:min-h-8"
            onClick={() => void createDoc(note.id)}
          >
            <FilePlus2Icon />
            Add sub-doc
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            className="min-h-10 md:min-h-8"
            onClick={turnIntoDoc}
          >
            <FileUpIcon />
            Add to Docs
          </DropdownMenuItem>
        )}
        {canTrash && !readOnly ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              className="min-h-10 md:min-h-8"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2Icon />
              Move to Trash
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  // Categories are the viewer's own, so a view-only doc still takes them.
  const categoryBar = categories ? (
    <ItemCategories kind={kind} itemId={note.id} initial={categories} />
  ) : null;

  const titleField = (
    <textarea
      ref={titleRef}
      value={title}
      onChange={(event) => {
        setTitle(event.target.value);
        schedule({ title: event.target.value });
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === "ArrowDown") {
          event.preventDefault();
          if (source !== null) sourceRef.current?.focus();
          else editor?.commands.focus("start");
        }
      }}
      onFocus={(event) => {
        // A fresh note's placeholder name is meant to be typed over.
        if (title === "untitled") event.target.select();
      }}
      placeholder="untitled"
      name="title"
      autoComplete="off"
      readOnly={!canType}
      aria-label="Title"
      // The docs tree's Rename focuses this for the open doc.
      data-title-field
      maxLength={500}
      rows={1}
      className={cn(
        "field-sizing-content w-full resize-none overflow-hidden bg-transparent text-[1.625rem]/[1.2] font-bold tracking-[-0.025em] text-foreground outline-none placeholder:text-muted-foreground/60",
        focusMode && "md:text-[2rem]/[1.15]",
      )}
    />
  );

  const body = (
    <>
      {source !== null ? (
        // The mirror shares the textarea's box and type so the outline
        // and minimap can find each line.
        <div className="relative">
          <textarea
            ref={sourceRef}
            value={source}
            onChange={(event) => {
              setSource(event.target.value);
              bodyEmpty.current = event.target.value.trim() === "";
              schedule({ content: event.target.value });
            }}
            name="source"
            autoComplete="off"
            readOnly={!canType}
            aria-label={isDoc ? "Doc Markdown source" : "Note Markdown source"}
            spellCheck={false}
            className="field-sizing-content min-h-64 w-full resize-none overflow-hidden bg-transparent text-base text-foreground outline-none sm:text-sm"
          />
          <SourceMirror
            ref={mirrorRef}
            source={source}
            className="text-base text-foreground sm:text-sm"
          />
        </div>
      ) : null}
      {editor ? (
        // Kept mounted under the source view so its state and pages survive.
        <div className={cn("contents", source !== null && "hidden")}>
          {canType ? <FormatMenu editor={editor} /> : null}
          {find !== null ? (
            <FindBar
              editor={editor}
              replace={find && canType}
              onReplaceChange={setFind}
              onClose={() => setFind(null)}
            />
          ) : null}
          <EditorContent editor={editor} />
          <MathDialog
            editor={editor}
            edit={mathEdit}
            onClose={() => setMathEdit(null)}
          />
        </div>
      ) : (
        <EditorSkeleton />
      )}
    </>
  );

  const headerButton =
    "size-10 rounded-full text-muted-foreground md:size-6.5 md:rounded-[6px] md:[&_svg]:size-4";
  const showToolbar = canType && editor && source === null;

  return (
    <div
      ref={rootRef}
      data-editor-layout={focusMode ? "focus" : "workspace"}
      className="@container/editor flex w-full min-w-0 flex-1 flex-col"
    >
      {/* Docs scroll the window, so the bar sits under the app header. A
          note has no app header above it on phones (it fills the screen), so
          its bar sits at the top. */}
      <header
        className={cn(
          "sticky top-(--header-height) z-30 flex h-14 shrink-0 items-center gap-1 border-b bg-background px-4 sm:gap-2 sm:px-5 md:h-10.5 md:gap-1.5 md:px-3",
          !isDoc &&
            "top-0 h-[calc(--spacing(14)+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] md:h-10.5 md:pt-0",
        )}
      >
        <SidebarToggleButton className="hidden md:grid" />
        <ToolbarSeparator className="hidden md:block" />
        <Button
          variant="ghost"
          size="icon-lg"
          className={cn("-ml-2 md:hidden", headerButton)}
          aria-label={
            isDoc
              ? parent
                ? `Back to ${displayName(parent.title)}`
                : "Back to docs"
              : "Back to notes"
          }
          nativeButton={false}
          render={<Link href={backHref} />}
        >
          <ChevronLeftIcon />
        </Button>

        <Breadcrumb
          root={
            isDoc
              ? { title: spaceName, href: "/app/docs" }
              : { title: "Notes", href: "/app/notes" }
          }
          trail={trail}
          current={shownTitle}
        />
        <div className="flex min-w-0 flex-1 flex-col leading-tight md:hidden">
          <span className="truncate text-xs text-muted-foreground">
            {!isDoc ? "Notes" : parent ? displayName(parent.title) : spaceName}
          </span>
          <span className="truncate text-sm font-semibold">{shownTitle}</span>
        </div>

        <SavePill status={status} offline={offline} readOnly={readOnly} />
        <div className="flex shrink-0 items-center gap-1">
          {editor ? (
            <DocTocSheet
              editor={editor}
              source={source}
              mirror={mirrorRef}
              open={tocSheet}
              onOpenChange={setTocSheet}
              className={cn(
                "@min-[64rem]/editor:hidden",
                // Docs have Contents in their phone bar.
                isDoc && "hidden sm:inline-flex",
              )}
            />
          ) : null}
          <span className={cn(isDoc && "hidden sm:contents")}>
            <StarButton kind={kind} itemId={note.id} starred={starred} />
          </span>
          <Button
            variant="ghost"
            size="icon-lg"
            className={cn(
              "hidden md:inline-flex",
              headerButton,
              focusMode && "bg-primary/10 text-primary hover:text-primary",
            )}
            aria-label="Focus mode"
            aria-pressed={focusMode}
            title="Focus mode"
            onClick={() => setFocusMode((value) => !value)}
          >
            <ScanIcon />
          </Button>
          {isDoc ? <ShareDialog docId={note.id} /> : null}
          {actionsMenu}
          <InspectorToggleButton className="hidden md:grid" />
        </div>
      </header>

      {showToolbar && !focusMode ? (
        <EditorToolbar
          editor={editor}
          variant="bar"
          onInsert={() => setInsertOpen(true)}
        />
      ) : null}

      <div className="flex min-w-0 flex-1 justify-center gap-6 pt-8 sm:pt-10 md:pr-4">
        {/* Text, minimap and outline sit together as one centred group, so
            the rails stay next to the text instead of the window's edge. */}
        <div
          className={cn(
            "@container flex min-w-0 max-w-190 flex-1 flex-col",
            focusMode && "max-w-182.5",
          )}
        >
          <article
            data-doc-body=""
            className={cn(
              "relative mx-auto flex w-full flex-1 flex-col gap-4 px-4 pb-10 sm:px-6 lg:px-12",
              focusMode && "lg:px-14",
            )}
          >
            {/* Desktop: the toolbar's breadcrumbs already carry this. */}
            <p className="truncate text-[0.6875rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase md:hidden">
              {eyebrow}
            </p>
            <h1 className="sr-only">{shownTitle}</h1>
            {titleField}
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-medium text-muted-foreground md:text-[0.6875rem]">
              {categoryBar}
              <ul aria-label="Access" className="flex flex-wrap gap-2">
                {!isDoc ? (
                  <li>
                    <StatusPill icon={LockIcon}>Private note</StatusPill>
                  </li>
                ) : audience?.length ? (
                  audience.map((entry) => (
                    <li key={entry.kind}>
                      <StatusPill icon={audienceIcons[entry.kind]}>
                        {entry.label}
                      </StatusPill>
                    </li>
                  ))
                ) : (
                  <li>
                    <StatusPill icon={LockIcon}>Only you</StatusPill>
                  </li>
                )}
              </ul>
              <dl className="flex flex-wrap items-center gap-x-3 gap-y-2">
                {edited ? (
                  <MetaItem icon={PencilIcon} label="Last edited">
                    Edited {edited}
                  </MetaItem>
                ) : null}
                {madeFromNote ? (
                  <MetaItem icon={FileUpIcon} label="Origin">
                    <span className="max-w-48 truncate">
                      From note “{displayName(madeFromNote)}”
                    </span>
                  </MetaItem>
                ) : null}
              </dl>
            </div>
            {body}
            {showToolbar ? (
              <div className="flex items-center gap-2 pt-2 text-xs text-muted-foreground">
                <Button
                  variant="outline"
                  size="icon-sm"
                  className="size-10 md:size-7"
                  aria-label="Insert a block"
                  title="Insert a block"
                  onClick={() => setInsertOpen(true)}
                >
                  <PlusIcon />
                </Button>
                <span>Type / to insert · [[ to link a page</span>
              </div>
            ) : null}
            {/* `/editor` reaches past this column's own container. */}
            <div
              className={cn(
                "contents",
                subDocsRail &&
                  editor &&
                  tocOpen &&
                  "@min-[64rem]/editor:hidden",
              )}
            >
              {children}
            </div>
            {backlinks}
          </article>
          {showToolbar && focusMode ? (
            <EditorToolbar
              editor={editor}
              variant="floating"
              onInsert={() => setInsertOpen(true)}
            />
          ) : null}
        </div>
        {/* Wide screens: the minimap beside the text, then the outline. */}
        {editor && minimapOpen ? (
          <aside className="hidden w-16 shrink-0 md:@min-[64rem]/editor:block">
            <DocMinimap editor={editor} source={source} mirror={mirrorRef} />
          </aside>
        ) : null}
        {editor && tocOpen ? (
          <aside
            aria-label="On this page"
            className="hidden w-45 shrink-0 @min-[64rem]/editor:block"
          >
            <div className="sticky top-[calc(var(--header-height)+--spacing(22))] flex max-h-[calc(100svh-var(--header-height)-(--spacing(28)))] flex-col gap-4 overflow-y-auto overscroll-contain">
              <DocToc
                editor={editor}
                source={source}
                mirror={mirrorRef}
                onHide={() => setTocOpen(false)}
              />
              {subDocsRail}
              {backlinksRail}
            </div>
          </aside>
        ) : null}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-x-4 border-t bg-background px-4 py-1 text-xs text-muted-foreground sm:px-5 md:sticky md:bottom-0 md:z-20 md:h-6 md:flex-nowrap md:px-3 md:py-0 md:text-[0.6875rem]">
        <SaveLine
          status={status}
          offline={offline}
          readOnly={readOnly}
          onRetry={() => void flush()}
        />
        <span className="flex items-center gap-2 tabular-nums">
          {words.toLocaleString("en-US")} {words === 1 ? "word" : "words"} ·{" "}
          {minutes} min read
          <button
            type="button"
            onClick={toggleSource}
            aria-pressed={source !== null}
            aria-label="Markdown source"
            title={source === null ? "View Markdown source" : "Show formatted"}
            className="flex min-h-10 items-center gap-1 rounded-[5px] px-1.5 font-medium outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:text-primary md:min-h-5"
          >
            Markdown
            <ChevronsLeftRightIcon aria-hidden="true" className="size-3.5" />
          </button>
        </span>
      </footer>

      {editor ? (
        <InsertMenu
          editor={editor}
          open={insertOpen}
          onOpenChange={setInsertOpen}
        />
      ) : null}

      {isDoc ? (
        <div
          role="toolbar"
          aria-label="Doc actions"
          className="fixed inset-x-4 bottom-[calc(--spacing(4)+env(safe-area-inset-bottom))] z-40 flex h-14 items-center gap-0.5 rounded-full border bg-popover px-1 text-popover-foreground shadow-float md:hidden"
        >
          <BarButton
            icon={<ListTreeIcon />}
            label="Contents"
            onClick={() => setTocSheet(true)}
          />
          {readOnly ? null : (
            <>
              <BarDivider />
              <BarButton
                icon={editing ? <CheckIcon /> : <PencilIcon />}
                label={editing ? "Done" : "Edit"}
                swapsLabel
                pressed={editing}
                onClick={() => setEditing((value) => !value)}
              />
            </>
          )}
          {subDocCount > 0 || !readOnly ? (
            <>
              <BarDivider />
              <BarButton
                icon={<FileTextIcon />}
                label={
                  subDocCount > 0 ? `Sub-docs · ${subDocCount}` : "Sub-docs"
                }
                onClick={() =>
                  document.getElementById("sub-docs")?.scrollIntoView({
                    behavior: smoothScroll(),
                    block: "start",
                  })
                }
              />
            </>
          ) : null}
        </div>
      ) : null}

      {!isDoc && canType && isMobile && editor && source === null ? (
        <KeyboardToolbar editor={editor} noteId={note.id}>
          {REVISE_ENABLED ? (
            <ToolButton label="Remind me" onClick={remindMe}>
              <BellPlusIcon />
            </ToolButton>
          ) : null}
        </KeyboardToolbar>
      ) : null}
      <ReminderDialog
        draft={reminderDraft}
        onOpenChange={(open) => {
          if (!open) setReminderDraft(null);
        }}
      />

      <ShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={isDoc ? "Move this doc to Trash?" : "Move this note to Trash?"}
        description={
          isDoc
            ? `“${displayName(title || "untitled")}” and every sub-doc inside it will move to Trash. You can restore them from there.`
            : `“${displayName(title || "untitled")}” will move to Trash. You can restore it from there.`
        }
        confirmLabel="Move to Trash"
        onConfirm={async () => {
          window.clearTimeout(timer.current);
          pending.current = {};
          await toast.trashed({
            kind,
            trash: () =>
              isDoc
                ? trashWithTab([note.id], trashDoc(note.id))
                : deleteNote(note.id),
            restore: () => (isDoc ? restoreDoc : restoreNote)(note.id),
          });
          return undefined;
        }}
      />
    </div>
  );
}

/** Smooth scrolling unless the user asked for less motion. */
function smoothScroll(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
}

function displayName(title: string) {
  return title === "untitled" ? "Untitled" : title;
}

function BarDivider() {
  return <span aria-hidden="true" className="h-6 w-px bg-border" />;
}

function BarButton({
  icon,
  label,
  swapsLabel = false,
  pressed,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  /** The text already says the state, so it isn't announced twice. */
  swapsLabel?: boolean;
  pressed?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={swapsLabel ? undefined : pressed}
      onClick={onClick}
      className={cn(
        "pressable flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-xs font-bold text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 [&_svg]:size-4.5",
        pressed &&
          "bg-primary/12 text-primary hover:bg-primary/15 hover:text-primary",
      )}
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}

/** Space or Notes › ancestors › current, with the middle folded away when long. */
function Breadcrumb({
  root,
  trail,
  current,
}: {
  root: { title: string; href: string };
  trail: { id: string; title: string }[];
  current: string;
}) {
  const crumbs = [{ id: null as string | null, title: root.title }, ...trail];
  const folded = crumbs.length > 3;
  const head = folded ? crumbs.slice(0, 1) : crumbs;
  const hidden = folded ? crumbs.slice(1, -1) : [];
  const tail = folded ? crumbs.slice(-1) : [];
  const href = (id: string | null) => (id ? `/app/docs/${id}` : root.href);
  const link = (crumb: { id: string | null; title: string }) => (
    <li key={crumb.id ?? "root"} className="flex min-w-0 items-center gap-1.5">
      <Link
        href={href(crumb.id)}
        className="max-w-40 truncate rounded-[5px] font-normal outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
        title={crumb.title}
      >
        {displayName(crumb.title)}
      </Link>
      <Sep />
    </li>
  );
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 flex-1 md:block">
      <ol className="flex min-w-0 items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
        {head.map(link)}
        {hidden.length > 0 ? (
          <li className="flex items-center gap-1.5">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="size-7 text-muted-foreground"
                    aria-label="Show hidden levels"
                  />
                }
              >
                <EllipsisIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                {hidden.map((crumb) => (
                  <DropdownMenuItem
                    key={crumb.id}
                    render={<Link href={href(crumb.id)} />}
                  >
                    {displayName(crumb.title)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Sep />
          </li>
        ) : null}
        {tail.map(link)}
        <li
          aria-current="page"
          className="min-w-0 truncate font-semibold text-foreground"
        >
          {current}
        </li>
      </ol>
    </nav>
  );
}

function Sep() {
  return (
    <ChevronRightIcon
      aria-hidden="true"
      className="size-3.5 shrink-0 text-muted-foreground/60"
    />
  );
}

export function EditorSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}

/** A labelled fact in the doc's meta row: icon and value, label for readers. */
function MetaItem({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <dt className="sr-only">{label}</dt>
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      <dd className="flex min-w-0">{children}</dd>
    </div>
  );
}
