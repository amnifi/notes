"use client";

import {
  type FileUIPart,
  getToolName,
  isTextUIPart,
  isToolUIPart,
  type UIMessage,
} from "ai";
import {
  AlignLeftIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  AtSignIcon,
  BotIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  CircleStopIcon,
  ClockIcon,
  CopyIcon,
  EyeIcon,
  FilesIcon,
  FileTextIcon,
  FolderTreeIcon,
  GlobeIcon,
  HashIcon,
  HistoryIcon,
  ImageIcon,
  LightbulbIcon,
  ListChecksIcon,
  type LucideIcon,
  MapPinIcon,
  PaperclipIcon,
  RefreshCcwIcon,
  Settings2Icon,
  SparklesIcon,
  SquareArrowOutUpRightIcon,
  SquarePenIcon,
  TextSelectIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { InlineError } from "@/components/app/inline-error";
import { findNavItem, isEditorPath } from "@/components/app/nav-config";
import { Illustration } from "@/components/brand/illustrations";
import { IconTile, StatusPill } from "@/components/brand/primitives";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import {
  Message,
  MessageContent,
  MessageFooter,
} from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { useDateFormat } from "@/components/use-date-format";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import { useIsMobile } from "@/hooks/use-mobile";
import { type EditToolName, isEditTool } from "@/lib/assistant-edit-tools";
import {
  AGENT_TOKEN,
  type AttachedFile,
  fileToken,
  hasToken,
  MAX_ATTACHED_FILES,
  type MessageMetadata,
  readMetadata,
  splitTokens,
  TOOL_PICKS,
  type ToolPickId,
  tokenPattern,
  toolToken,
} from "@/lib/assistant-picks";
import { nowText } from "@/lib/date-format";
import {
  clampInspectorWidth,
  INSPECTOR_WIDTH_DEFAULT,
  INSPECTOR_WIDTH_VAR,
  readInspectorWidth,
  saveInspectorWidth,
} from "@/lib/inspector-width";
import { IMAGE_TYPES } from "@/lib/uploads";
import { cn } from "@/lib/utils";
import {
  ASSISTANT_PATH,
  type DraftImage,
  type EditorFocus,
  useAssistant,
} from "./assistant-provider";
import { ChatHistory } from "./chat-history";
import {
  ImageStrip,
  imageParts,
  imagesIn,
  MAX_IMAGES,
  useDraftImages,
} from "./composer-images";
import {
  FilePicker,
  fileIcon,
  fileKey,
  MentionPicker,
  type MentionPickId,
  ModelPicker,
  PROVIDER_LABELS,
  type SelectionItem,
  SelectionList,
  shortModel,
  TOOL_ICONS,
  ToolPicker,
} from "./composer-pickers";
import { EditCard, pendingEdits } from "./edit-card";
import { isPlanPart, PlanCard, type PlanPart } from "./plan-card";
import {
  isQuestionPart,
  pendingQuestions,
  QuestionCard,
  stopQuestions,
} from "./question-card";
import { ReplyMarkdown } from "./reply-markdown";
import { messageSources, SourceList } from "./sources";
import { pendingApprovals, ToolActivity, type ToolPart } from "./tool-row";

/**
 * The assistant: on phones a round launcher (in editors) opening a bottom
 * drawer; from `md` up a docked inspector pane on the right of the window,
 * toggled from the toolbar's right-panel button or ⌘J. The chat lives in the
 * provider, so a reply keeps streaming while closed. The assistant page
 * shows the same chat, so neither appears there.
 */
export function AssistantPanel() {
  const isMobile = useIsMobile();
  const { onPage } = useAssistant();
  if (onPage) return null;
  return isMobile ? (
    <>
      <AssistantLauncher />
      <MobileDrawer />
    </>
  ) : (
    <DockedInspector />
  );
}

/** Whether the chat is working (`busy`) or waiting on the user (`waiting`
 * edits, approvals or questions), for the launcher's and header's dot. */
export function useAssistantAttention() {
  const { chat } = useAssistant();
  const busy = chat.status === "submitted" || chat.status === "streaming";
  const waiting =
    pendingEdits(chat.messages).length +
    pendingApprovals(chat.messages).length +
    pendingQuestions(chat.messages).length;
  return { busy, waiting };
}

function AssistantLauncher() {
  const { open, setOpen } = useAssistant();
  const pathname = usePathname();
  // Above an open doc's toolbar on phones. Other phone pages reach the
  // assistant from the header and the dock's Create sheet instead.
  const inDoc = /^\/app\/docs\/[^/]+/.test(pathname);
  const inEditor = isEditorPath(pathname);
  const { busy, waiting } = useAssistantAttention();

  return (
    <button
      type="button"
      aria-label={open ? "Close assistant" : "Open assistant"}
      aria-expanded={open}
      data-assistant-launcher=""
      title="Assistant (Ctrl J)"
      onClick={() => setOpen((value) => !value)}
      data-open={open ? "" : undefined}
      className={cn(
        "group/launcher pressable fixed z-40 grid size-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-float ring-1 ring-foreground/10 outline-none hover:brightness-110 focus-visible:ring-3 focus-visible:ring-ring/50 md:hidden",
        "right-[max(--spacing(4),env(safe-area-inset-right))]",
        inDoc
          ? "bottom-[calc(--spacing(22)+env(safe-area-inset-bottom))]"
          : "bottom-[calc(--spacing(20)+env(safe-area-inset-bottom))]",
        !inEditor && "max-md:hidden",
        // Open, it steps back to a plain close button beside the window.
        open &&
          "bg-background text-foreground ring-border hover:bg-muted max-md:hidden",
      )}
    >
      {/* Working: a soft halo breathes around the button while closed. */}
      {!open && busy ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-primary/40 [animation-duration:2s]"
        />
      ) : null}
      {/* The two icons swap with a quarter turn. */}
      <SparklesIcon
        className="col-start-1 row-start-1 size-5 transition-[transform,opacity] duration-(--motion-base) ease-snap group-data-open/launcher:scale-50 group-data-open/launcher:-rotate-90 group-data-open/launcher:opacity-0"
        aria-hidden="true"
      />
      <ChevronDownIcon
        className="col-start-1 row-start-1 size-5 scale-50 rotate-90 opacity-0 transition-[transform,opacity] duration-(--motion-base) ease-snap group-data-open/launcher:scale-100 group-data-open/launcher:rotate-0 group-data-open/launcher:opacity-100"
        aria-hidden="true"
      />
      {!open && (busy || waiting > 0) ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute -top-0.5 -right-0.5 size-3.5 animate-pop rounded-full ring-2 ring-background",
            waiting > 0 ? "bg-warning" : "bg-success",
          )}
        />
      ) : null}
    </button>
  );
}

/** The composer of the chat on screen. */
const composerField = () =>
  document.querySelector<HTMLTextAreaElement>("[data-assistant-chat] textarea");

function MobileDrawer() {
  const { open, setOpen, draft } = useAssistant();
  // Opened with a question ready (Home's "Ask your notes"): straight to the
  // composer, so it can be sent or added to. Otherwise the keyboard waits.
  const drafted = draft.input.trim().length > 0;
  return (
    <Drawer open={open} onOpenChange={setOpen} showSwipeHandle>
      <DrawerContent
        initialFocus={drafted ? composerField : undefined}
        className="h-[88dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
      >
        <DrawerTitle className="sr-only">Assistant</DrawerTitle>
        <DrawerDescription className="sr-only">
          Ask about your notes and docs.
        </DrawerDescription>
        <AssistantChat />
      </DrawerContent>
    </Drawer>
  );
}

/** The docked inspector, while open. */
function DockedInspector() {
  const { open } = useAssistant();
  return open ? <OpenInspector /> : null;
}

/** The visible inspector toggle, to take focus back when the pane closes. */
function inspectorToggle() {
  return [
    ...document.querySelectorAll<HTMLElement>("[data-inspector-toggle]"),
  ].find((el) => el.offsetParent !== null);
}

/**
 * A Whisper pane beside the page, full height, resized from its left edge
 * (280–520px, kept per browser; double-click resets it). Esc closes it.
 * Below `xl` there isn't room for the rail, a column, the page and the pane
 * side by side, so it floats over the page's right edge instead; from `xl`
 * it docks, capped at 38% of the window.
 */
function OpenInspector() {
  const { setOpen } = useAssistant();
  const ref = useRef<HTMLElement>(null);
  const [width, setWidth] = useState<number | null>(null);

  useLayoutEffect(() => {
    setWidth(readInspectorWidth());
  }, []);

  // However it closes (Esc, ×, the shortcut), focus inside goes back to the
  // toolbar's toggle rather than getting lost.
  useLayoutEffect(() => {
    const box = ref.current;
    return () => {
      if (!box?.contains(document.activeElement)) return;
      inspectorToggle()?.focus({ preventScroll: true });
    };
  }, []);

  function onResizeStart(event: React.PointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const right = ref.current?.getBoundingClientRect().right ?? innerWidth;
    let next = width ?? INSPECTOR_WIDTH_DEFAULT;
    const onMove = (move: PointerEvent) => {
      next = clampInspectorWidth(right - move.clientX);
      setWidth(next);
    };
    const onUp = () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      saveInspectorWidth(next);
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  }

  return (
    <aside
      ref={ref}
      aria-label="Assistant"
      style={
        width
          ? ({ [INSPECTOR_WIDTH_VAR]: `${width}px` } as React.CSSProperties)
          : undefined
      }
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          setOpen(false);
        }
      }}
      className="sticky top-0 hidden h-svh w-(--inspector-width,21.25rem) shrink-0 flex-col border-l border-border bg-sidebar animate-in fade-in-0 duration-(--motion-base) ease-out max-xl:fixed max-xl:inset-y-0 max-xl:right-0 max-xl:z-40 max-xl:max-w-[calc(100vw-4rem)] max-xl:shadow-float md:flex xl:max-w-[38vw]"
    >
      {/* A pointer-only resize handle; double-click resets the width. */}
      <div
        aria-hidden="true"
        title="Drag to resize, double-click to reset"
        onPointerDown={onResizeStart}
        onDoubleClick={() => {
          setWidth(null);
          saveInspectorWidth(null);
        }}
        className="absolute inset-y-0 -left-0.75 z-10 w-1.5 cursor-ew-resize touch-none hover:bg-primary/20"
      />
      <AssistantChat inspector />
    </aside>
  );
}

/**
 * The chat itself: in the drawer, the docked inspector (`inspector`), or
 * filling the assistant page (`page`), where it has no close and reads wider.
 */
export function AssistantChat({
  inspector = false,
  page = false,
}: {
  inspector?: boolean;
  page?: boolean;
}) {
  const { chat, chatId, setOpen, focus, edits, reset, ready, draft } =
    useAssistant();
  const { messages, status, error, sendMessage, stop, regenerate } = chat;
  // Notes, docs (`/`), tools (`#`) and images going with the next message.
  const {
    input,
    setInput,
    files,
    setFiles,
    tools,
    setTools,
    images,
    setImages,
  } = draft;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [history, setHistory] = useState(false);
  // The reply the user stopped, so it reads "Stopped" rather than complete.
  const [stoppedId, setStoppedId] = useState<string | null>(null);
  const busy = status === "submitted" || status === "streaming";
  const last = messages[messages.length - 1];
  const pending = pendingEdits(messages);
  const approvals = pendingApprovals(messages);
  const questions = pendingQuestions(messages);
  const waiting = pending.length + approvals.length + questions.length;
  const acceptAll = () => {
    for (const part of pending) {
      edits.accept(
        part.toolCallId,
        getToolName(part) as EditToolName,
        part.input,
      );
    }
  };
  const rejectAll = () => {
    for (const part of pending) {
      edits.reject(part.toolCallId, getToolName(part) as EditToolName);
    }
  };

  // Ready to type on open, after anything already drafted (Home's "Ask your
  // notes" opens the chat with its question in the composer).
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    // Not on a phone, where focus raises the keyboard over the chat, unless
    // something is already drafted.
    const coarse = !window.matchMedia("(pointer: fine)").matches;
    if (coarse && el.value.trim().length === 0) {
      // Focus still moves into the chat, for a tablet with a keyboard.
      el.closest<HTMLElement>("[data-assistant-chat]")?.focus();
      return;
    }
    el.focus();
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, []);

  // Messages already here when the chat appears (or another chat opens)
  // show as they are; only new ones rise in, once. A new chat gets its id
  // with its first message, which should still rise.
  const [shown, setShown] = useState(() => ({
    chatId,
    ids: new Set(messages.map((message) => message.id)),
  }));
  if (shown.chatId !== chatId) {
    const opened = shown.chatId !== null || messages.length > 1;
    setShown({
      chatId,
      ids: opened ? new Set(messages.map((message) => message.id)) : shown.ids,
    });
  }

  const uploading = images.some((image) => image.state === "uploading");
  const attached = imageParts(images);

  function ask(text: string) {
    if ((!text && attached.length === 0) || busy || waiting > 0) return;
    if (uploading) return;
    const metadata: MessageMetadata = {};
    if (files.length) metadata.files = files;
    if (tools.length) metadata.tools = tools;
    if (hasToken(text, AGENT_TOKEN)) metadata.agent = true;
    sendMessage({ text, files: attached, metadata });
    setFiles([]);
    setTools([]);
    setImages([]);
    setHistory(false);
  }

  function send() {
    const text = input.trim();
    if ((!text && attached.length === 0) || busy || waiting > 0 || uploading) {
      return;
    }
    ask(text);
    setInput("");
  }

  function halt() {
    if (last?.role === "assistant") setStoppedId(last.id);
    // Waiting on questions rather than streaming: end the turn there.
    if (!busy && questions.length > 0) stopQuestions(chat, chatId, questions);
    else stop();
  }

  /**
   * A reply that already ran tools picks up where it stopped: regenerating
   * would drop their results and run them again (a second note, the same
   * edit twice). A reply that ran nothing is asked for again from scratch.
   */
  function retry() {
    setStoppedId(null);
    const ranTools =
      last?.role === "assistant" &&
      last.parts.some(
        (part) =>
          isToolUIPart(part) &&
          (part.state === "output-available" ||
            part.state === "output-error" ||
            part.state === "output-denied"),
      );
    if (ranTools) void sendMessage();
    else void regenerate();
  }

  const replyState = (message: UIMessage): ReplyState => {
    if (message.id !== last?.id) return "complete";
    if (busy) return "streaming";
    if (error) return "error";
    return message.id === stoppedId ? "stopped" : "complete";
  };

  const subtitle = busy
    ? "Thinking…"
    : ready === false
      ? "Not set up yet"
      : focus
        ? `Reading ${focus.title || "Untitled"}`
        : "Ask anything across your workspace";

  const iconButton = cn(
    "text-muted-foreground max-md:size-10",
    inspector && "md:size-6.5 md:[&_svg]:size-3.5",
  );

  return (
    <div
      data-assistant-chat=""
      tabIndex={-1}
      className={cn(
        "flex min-h-0 flex-1 flex-col bg-background outline-none",
        inspector && "bg-sidebar",
      )}
    >
      <header
        className={cn(
          "flex h-16 shrink-0 items-center gap-1 border-b px-3",
          page && "sm:px-4 md:h-10.5 lg:px-6",
          inspector && "h-10.5 gap-0.5 px-2",
        )}
      >
        {history ? (
          <Button
            variant="ghost"
            size="icon-sm"
            className={iconButton}
            aria-label="Back to chat"
            onClick={() => setHistory(false)}
          >
            <ArrowLeftIcon />
          </Button>
        ) : inspector ? null : (
          <AssistantMark busy={busy} />
        )}
        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col px-1.5",
            inspector && "px-1",
          )}
        >
          <h2
            className={cn(
              "truncate text-[0.9375rem] font-semibold tracking-tight",
              (inspector || page) && "md:text-[0.8125rem]",
            )}
          >
            {history ? "Recent chats" : "Assistant"}
          </h2>
          {history ? null : (
            <p
              className={cn(
                "flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground",
                inspector && "text-[0.6875rem]",
              )}
            >
              <span aria-hidden="true" className="relative flex size-1.5">
                {busy ? (
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
                ) : null}
                <span
                  className={cn(
                    "relative inline-flex size-1.5 rounded-full",
                    ready === false
                      ? "bg-warning"
                      : busy
                        ? "bg-primary"
                        : "bg-success",
                  )}
                />
              </span>
              <span className="truncate">{subtitle}</span>
            </p>
          )}
        </div>
        {history ? null : (
          <Button
            variant="ghost"
            size="icon-sm"
            // The page lists recent chats beside the chat from `md` up.
            className={cn(iconButton, page && "md:hidden")}
            aria-label="Recent chats"
            title="Recent chats"
            onClick={() => setHistory(true)}
          >
            <HistoryIcon />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          className={iconButton}
          aria-label="New chat"
          title="New chat"
          disabled={messages.length === 0 && !history}
          onClick={() => {
            reset();
            setHistory(false);
            inputRef.current?.focus();
          }}
        >
          <SquarePenIcon />
        </Button>
        {page ? null : (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              className={iconButton}
              aria-label="Open as page"
              title="Open as page"
              render={<Link href={ASSISTANT_PATH} />}
              nativeButton={false}
            >
              <SquareArrowOutUpRightIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className={iconButton}
              aria-label="Close assistant"
              title="Close (Ctrl J)"
              onClick={() => setOpen(false)}
            >
              <XIcon />
            </Button>
          </>
        )}
      </header>

      <div
        data-assistant-body=""
        className="relative flex min-h-0 flex-1 flex-col"
      >
        {history || messages.length === 0 ? (
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4",
              page && "sm:px-6 sm:py-6 lg:px-8",
            )}
          >
            <div
              className={cn(
                "flex min-h-full flex-col",
                page && "mx-auto w-full max-w-3xl",
              )}
            >
              {history ? (
                <ChatHistory
                  onOpened={() => {
                    setHistory(false);
                    inputRef.current?.focus();
                  }}
                />
              ) : (
                <EmptyState focus={focus} ready={ready} onPick={ask} />
              )}
            </div>
          </div>
        ) : (
          // Follows the reply at the live edge; a new question settles near
          // the top with its reply streaming in under it.
          <MessageScrollerProvider autoScroll>
            <MessageScroller>
              <MessageScrollerViewport
                aria-label="Messages"
                className={cn("px-4 py-4", page && "sm:px-6 sm:py-6 lg:px-8")}
              >
                <MessageScrollerContent
                  className={cn("gap-5", page && "mx-auto w-full max-w-3xl")}
                >
                  {messages.map((message) => (
                    <MessageScrollerItem
                      key={message.id}
                      messageId={message.id}
                      scrollAnchor={message.role === "user"}
                    >
                      <ChatMessage
                        fresh={!shown.ids.has(message.id)}
                        message={message}
                        state={replyState(message)}
                        error={error ? errorText(error) : undefined}
                        onRetry={retry}
                      />
                    </MessageScrollerItem>
                  ))}
                  {status === "submitted" && last?.role !== "assistant" ? (
                    <MessageScrollerItem>
                      <Thinking />
                    </MessageScrollerItem>
                  ) : null}
                  {error && last?.role !== "assistant" ? (
                    <MessageScrollerItem>
                      <ChatError error={error} onRetry={retry} />
                    </MessageScrollerItem>
                  ) : null}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton
                variant="outline"
                className="size-10 rounded-full bg-background shadow-float md:size-9"
              />
            </MessageScroller>
          </MessageScrollerProvider>
        )}
        <output className="sr-only">
          {busy
            ? "Assistant is responding"
            : waiting > 0
              ? [
                  approvals.length > 0
                    ? "An action is waiting for approval"
                    : "",
                  questions.length > 0 ? "The assistant has a question" : "",
                  pending.length > 0
                    ? `${pending.length} ${pending.length === 1 ? "edit" : "edits"} to review`
                    : "",
                ]
                  .filter(Boolean)
                  .join(". ")
              : ""}
        </output>
      </div>

      <div
        className={cn(
          "relative shrink-0 px-3 pt-1 pb-3 md:pb-3.5",
          page && "mx-auto w-full max-w-3xl sm:px-6 sm:pb-6 lg:px-8",
        )}
      >
        {waiting > 0 ? (
          <div className="mb-2 flex animate-rise flex-wrap items-center gap-2 rounded-lg border border-warning/35 bg-background py-1.5 pr-1.5 pl-3 text-sm">
            <span className="relative flex size-2 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-warning opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-warning" />
            </span>
            <span className="min-w-0 flex-1 py-1 font-semibold tabular-nums">
              {approvals.length > 0 || questions.length > 0
                ? "Answer above to continue"
                : pending.length === 1
                  ? "Review the edit to continue"
                  : `${pending.length} edits to review`}
            </span>
            {pending.length > 1 ? (
              <span className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="max-md:h-10"
                  onClick={rejectAll}
                >
                  <XIcon data-icon="inline-start" />
                  Reject all
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="max-md:h-10"
                  onClick={acceptAll}
                >
                  <CheckIcon data-icon="inline-start" />
                  Accept all
                </Button>
              </span>
            ) : null}
          </div>
        ) : null}
        <Composer
          inputRef={inputRef}
          value={input}
          onChange={setInput}
          onSend={send}
          onStop={halt}
          busy={busy}
          stoppable={!busy && questions.length > 0}
          blocked={waiting > 0}
          focus={focus}
          onReviewOff={acceptAll}
          files={files}
          setFiles={setFiles}
          tools={tools}
          setTools={setTools}
          images={images}
          setImages={setImages}
        />
      </div>
    </div>
  );
}

type Picker = {
  kind: "/" | "#" | "@" | "model";
  /** Where tokens go in the message, and where its caret goes back to. */
  caret: number;
  picked: boolean;
  /** Opened by typing `/`, `#` or `@` rather than with a button. */
  typed?: boolean;
};

/** The message with one token taken out, and the space it leaves tidied. */
function withoutToken(text: string, token: string) {
  return text
    .replace(tokenPattern(token), "$1")
    .replace(/ {2,}/g, " ")
    .replace(/^ /, "");
}

function Composer({
  inputRef,
  value,
  onChange,
  onSend,
  onStop,
  busy,
  stoppable,
  blocked,
  focus,
  onReviewOff,
  files,
  setFiles,
  tools,
  setTools,
  images,
  setImages,
}: {
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  busy: boolean;
  /** Waiting on questions, which Stop ends without a reply. */
  stoppable: boolean;
  blocked: boolean;
  focus: EditorFocus | null;
  onReviewOff: () => void;
  files: AttachedFile[];
  setFiles: React.Dispatch<React.SetStateAction<AttachedFile[]>>;
  tools: ToolPickId[];
  setTools: React.Dispatch<React.SetStateAction<ToolPickId[]>>;
  images: DraftImage[];
  setImages: React.Dispatch<React.SetStateAction<DraftImage[]>>;
}) {
  const { edits, webSearch, model, setModel } = useAssistant();
  const finePointer = useFinePointer();
  const [hint, setHint] = useState<"uploading" | "blocked" | null>(null);
  const dateFormat = useDateFormat();
  const pickRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const draftImages = useDraftImages(images, setImages);
  const pathname = usePathname();
  const section = findNavItem(pathname)?.label;
  const [picker, setPicker] = useState<Picker | null>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const ready = images.some((image) => image.state === "done");
  const uploading = images.some((image) => image.state === "uploading");

  const note =
    hint === "uploading" && uploading
      ? "Images are still uploading. Send again in a moment."
      : hint === "blocked" && blocked
        ? "Answer or review above before sending."
        : "";
  // The reason is gone: it mustn't come back by itself later.
  if (hint && !note) setHint(null);

  /** Send, or say why not; an empty message just returns to the field. */
  function submit() {
    if (busy) return;
    if (uploading) return setHint("uploading");
    if (!value.trim() && !ready) return inputRef.current?.focus();
    if (blocked) return setHint("blocked");
    setHint(null);
    onSend();
  }

  const agent = hasToken(value, AGENT_TOKEN);
  const tokens = [
    ...files.flatMap((file) => (file.token ? [file.token] : [])),
    ...tools.map(toolToken),
    ...(agent ? [AGENT_TOKEN] : []),
  ];

  const unavailable: Partial<Record<ToolPickId, string>> = {};
  if (!focus) unavailable.edit = "Open a note or doc first";
  if (webSearch.available === false) {
    unavailable.web = "Set up web search in AI settings";
  }

  function caretTo(caret: number) {
    requestAnimationFrame(() => {
      const el = inputRef.current;
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  }

  function openPicker(kind: Picker["kind"]) {
    const caret = inputRef.current?.selectionStart ?? value.length;
    setPicker({ kind, caret, picked: false });
  }

  /** Back to the message; a `/` or `#` that picked nothing is typed after all. */
  function closePicker() {
    if (!picker) return;
    let caret = picker.caret;
    if (!picker.picked && picker.typed && picker.kind !== "model") {
      onChange(value.slice(0, caret) + picker.kind + value.slice(caret));
      caret += 1;
    }
    setPicker(null);
    caretTo(caret);
  }

  /**
   * Writes the token into the message where the picker opened. Typing `/`
   * or `#` picks one and goes back to writing; the buttons pick several.
   */
  function insert(token: string) {
    if (!picker) return;
    const at = Math.min(picker.caret, value.length);
    const before = value.slice(0, at);
    const lead = before && !/\s$/.test(before) ? " " : "";
    const text = `${lead}${token} `;
    onChange(before + text + value.slice(at));
    if (picker.typed) {
      setPicker(null);
      caretTo(at + text.length);
    } else {
      setPicker({ ...picker, caret: at + text.length, picked: true });
    }
  }

  /** Picking something already in the message from a typed `/` or `#`. */
  function keepTyping() {
    if (!picker) return;
    setPicker(null);
    caretTo(picker.caret);
  }

  function remove(token: string) {
    const next = withoutToken(value, token);
    onChange(next);
    setPicker(
      (current) =>
        current && {
          ...current,
          caret: Math.min(current.caret, next.length),
          picked: true,
        },
    );
  }

  function toggleFile(file: AttachedFile) {
    const existing = files.find((item) => fileKey(item) === fileKey(file));
    if (existing) {
      if (picker?.typed) return keepTyping();
      if (existing.token) remove(existing.token);
      setFiles((list) => list.filter((item) => item !== existing));
      return;
    }
    if (files.length >= MAX_ATTACHED_FILES) return;
    const token = fileToken(file.title, tokens);
    insert(token);
    setFiles((list) => [...list, { ...file, token }]);
  }

  function toggleTool(id: ToolPickId) {
    if (tools.includes(id)) {
      if (picker?.typed) return keepTyping();
      remove(toolToken(id));
      setTools((list) => list.filter((item) => item !== id));
      return;
    }
    insert(toolToken(id));
    setTools((list) => [...list, id]);
  }

  /** `@now` writes the time itself; `@agent` is a token, toggled. */
  function pickMention(id: MentionPickId) {
    if (id === "now") return insert(nowText(dateFormat));
    if (agent) {
      if (picker?.typed) return keepTyping();
      remove(AGENT_TOKEN);
      return;
    }
    insert(AGENT_TOKEN);
  }

  /** Typing over a token drops what it named. */
  function syncPicks(text: string) {
    setFiles((list) =>
      list.filter((file) => !file.token || hasToken(text, file.token)),
    );
    setTools((list) => list.filter((id) => hasToken(text, toolToken(id))));
  }

  const selection: SelectionItem[] = [
    ...(focus
      ? [
          {
            key: "focus",
            icon: focus.selected ? TextSelectIcon : FileTextIcon,
            label: focus.selected
              ? `${focus.selected.toLocaleString()} characters in ${focus.title || "Untitled"}`
              : focus.title || "Untitled",
            className:
              "border-transparent bg-primary/10 text-primary tabular-nums",
          },
        ]
      : section
        ? [
            {
              key: "section",
              icon: MapPinIcon,
              label: `On ${section}`,
              className: "border-transparent bg-muted text-muted-foreground",
            },
          ]
        : []),
    ...files.map((file) => ({
      key: fileKey(file),
      icon: fileIcon(file.kind),
      label: file.token ?? file.title,
      onRemove: () => {
        if (file.token) {
          onChange(withoutToken(value, file.token));
        }
        setFiles((list) => list.filter((item) => item !== file));
      },
    })),
    ...tools.map((id) => ({
      key: id,
      icon: TOOL_ICONS[id],
      label: toolToken(id),
      className: "border-primary/25 bg-primary/8 text-primary",
      onRemove: () => {
        onChange(withoutToken(value, toolToken(id)));
        setTools((list) => list.filter((item) => item !== id));
      },
    })),
    ...(agent
      ? [
          {
            key: "agent",
            icon: BotIcon,
            label: AGENT_TOKEN,
            className: "border-primary/25 bg-primary/8 text-primary",
            onRemove: () => onChange(withoutToken(value, AGENT_TOKEN)),
          },
        ]
      : []),
  ];

  const field =
    "px-4 pt-2.5 pb-1 text-base leading-6 whitespace-pre-wrap wrap-break-word md:text-[0.9375rem] md:leading-6";

  return (
    <>
      {picker?.kind === "/" ? (
        <FilePicker
          multiple={!picker.typed}
          selected={files}
          onToggle={toggleFile}
          onClose={closePicker}
        />
      ) : picker?.kind === "#" ? (
        <ToolPicker
          multiple={!picker.typed}
          selected={tools}
          available={unavailable}
          onToggle={toggleTool}
          onClose={closePicker}
        />
      ) : picker?.kind === "@" ? (
        <MentionPicker
          agent={agent}
          onPick={pickMention}
          onClose={closePicker}
        />
      ) : picker?.kind === "model" ? (
        <ModelPicker value={model} onPick={setModel} onClose={closePicker} />
      ) : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setDragging(false);
          }
        }}
        onDrop={(event) => {
          setDragging(false);
          const dropped = imagesIn(event.dataTransfer.files);
          if (dropped.length === 0) return;
          event.preventDefault();
          draftImages.add(dropped);
        }}
      >
        <input
          ref={pickRef}
          type="file"
          accept={IMAGE_TYPES.join(",")}
          multiple
          hidden
          onChange={(event) => {
            draftImages.add(imagesIn(event.target.files));
            event.target.value = "";
          }}
        />
        <InputGroup
          className={cn(
            "h-auto rounded-[10px] border-input bg-background transition-[border-color,box-shadow] duration-(--motion-base) dark:bg-background",
            dragging && "border-dashed border-primary ring-3 ring-primary/25",
          )}
        >
          <output
            className={
              note
                ? "block w-full px-4 pt-2.5 text-xs font-semibold text-muted-foreground"
                : "sr-only"
            }
          >
            {note}
          </output>
          {selection.length > 0 || images.length > 0 ? (
            <InputGroupAddon
              align="block-start"
              className="flex-col items-start gap-2 px-3.5 pt-3"
            >
              <ImageStrip images={images} onRemove={draftImages.remove} />
              <SelectionList items={selection} />
            </InputGroupAddon>
          ) : null}
          <div className="relative w-full">
            {/* Tokens are highlighted on a copy of the text behind the field,
              laid out the same way, since a textarea can't style its text. */}
            <div
              ref={mirrorRef}
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 overflow-hidden text-transparent",
                field,
              )}
            >
              {splitTokens(value, tokens).map((part, index) =>
                part.token ? (
                  <mark
                    // biome-ignore lint/suspicious/noArrayIndexKey: parts have no identity
                    key={index}
                    className="rounded-md bg-primary/15 text-transparent"
                  >
                    {part.text}
                  </mark>
                ) : (
                  // biome-ignore lint/suspicious/noArrayIndexKey: parts have no identity
                  <span key={index}>{part.text}</span>
                ),
              )}
              {"​"}
            </div>
            <InputGroupTextarea
              ref={inputRef}
              rows={1}
              name="message"
              autoComplete="off"
              enterKeyHint={finePointer ? "send" : "enter"}
              value={value}
              aria-label="Message the assistant"
              aria-haspopup="dialog"
              placeholder={
                dragging
                  ? "Drop images to add them"
                  : "Ask anything · / files · # tools · @ now or agent…"
              }
              onScroll={(event) => {
                if (mirrorRef.current) {
                  mirrorRef.current.scrollTop = event.currentTarget.scrollTop;
                }
              }}
              onChange={(event) => {
                const el = event.target;
                const next = el.value;
                const caret = el.selectionStart;
                const typed =
                  next.length === value.length + 1 ? next[caret - 1] : null;
                // `/`, `#` or `@` starting a word opens its picker; what is
                // picked is written into the message.
                if (
                  (typed === "/" || typed === "#" || typed === "@") &&
                  (caret === 1 || /\s/.test(next[caret - 2]))
                ) {
                  onChange(next.slice(0, caret - 1) + next.slice(caret));
                  setPicker({
                    kind: typed,
                    caret: caret - 1,
                    picked: false,
                    typed: true,
                  });
                  return;
                }
                onChange(next);
                syncPicks(next);
              }}
              onPaste={(event) => {
                const pasted = imagesIn(event.clipboardData.files);
                if (pasted.length === 0) return;
                event.preventDefault();
                draftImages.add(pasted);
              }}
              onKeyDown={(event) => {
                // With a mouse or keyboard Enter sends and Shift+Enter breaks the
                // line; on a phone Enter breaks the line and Send sends.
                // Ctrl or ⌘ with Enter sends either way (a tablet's keyboard).
                if (
                  event.key === "Enter" &&
                  (event.ctrlKey ||
                    event.metaKey ||
                    (finePointer && !event.shiftKey)) &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  submit();
                }
              }}
              className={cn("relative max-h-40 min-h-12", field)}
            />
          </div>
          <InputGroupAddon align="block-end" className="gap-0.5 px-2 pb-2">
            <ToolbarToggle
              trigger
              icon={PaperclipIcon}
              pressed={picker?.kind === "/"}
              title="Add notes and docs (/)"
              onClick={() => (picker ? closePicker() : openPicker("/"))}
            />
            <ToolbarToggle
              trigger
              icon={HashIcon}
              pressed={picker?.kind === "#"}
              title="Choose tools (#)"
              onClick={() => (picker ? closePicker() : openPicker("#"))}
            />
            <ToolbarToggle
              trigger
              icon={AtSignIcon}
              pressed={picker?.kind === "@"}
              title="Date and time or agent mode (@)"
              onClick={() => (picker ? closePicker() : openPicker("@"))}
            />
            <ToolbarToggle
              icon={ImageIcon}
              pressed={false}
              title="Add images (or paste them)"
              disabled={images.length >= MAX_IMAGES}
              onClick={() => pickRef.current?.click()}
            />
            <WebSearchToggle />
            {focus ? (
              <ToolbarToggle
                icon={EyeIcon}
                pressed={edits.mode === "review"}
                title="Review each edit before it's applied"
                onClick={() => {
                  const review = edits.mode !== "review";
                  edits.setMode(review ? "review" : "live");
                  // Turning review off applies what was waiting for it.
                  if (!review) onReviewOff();
                }}
              />
            ) : null}
            <div className="ml-auto flex min-w-0 items-center gap-1">
              <InputGroupButton
                data-picker-trigger=""
                aria-haspopup="dialog"
                aria-expanded={picker?.kind === "model"}
                title={
                  model
                    ? `${PROVIDER_LABELS[model.provider]} · ${model.model}`
                    : "Model from AI settings"
                }
                onClick={() => (picker ? closePicker() : openPicker("model"))}
                className={cn(
                  "h-10 min-w-0 rounded-full px-2.5 text-xs font-semibold text-muted-foreground md:h-8",
                  picker?.kind === "model" && "bg-muted text-foreground",
                )}
              >
                <span className="max-w-28 truncate">
                  {model ? shortModel(model.model) : "Default model"}
                </span>
                <ChevronDownIcon className="shrink-0" />
              </InputGroupButton>
              {busy || stoppable ? (
                <InputGroupButton
                  size="icon-sm"
                  variant="default"
                  className="relative size-10 shrink-0 rounded-full bg-foreground text-background hover:bg-foreground/85 md:size-9"
                  aria-label="Stop"
                  title="Stop"
                  onClick={onStop}
                >
                  {/* A turning arc around the stop square says it's working. */}
                  {busy ? (
                    <span
                      aria-hidden="true"
                      className="absolute -inset-1 animate-spin rounded-full border-2 border-primary/25 border-t-primary [animation-duration:1.2s]"
                    />
                  ) : null}
                  <span className="size-3 rounded-[3px] bg-current" />
                </InputGroupButton>
              ) : (
                <InputGroupButton
                  type="submit"
                  size="icon-sm"
                  variant="default"
                  className="pressable size-10 shrink-0 rounded-[6px] md:size-7 [&_svg]:size-4"
                  aria-label="Send"
                  title={finePointer ? "Send (Enter)" : "Send (Ctrl Enter)"}
                >
                  <ArrowUpIcon />
                </InputGroupButton>
              )}
            </div>
          </InputGroupAddon>
        </InputGroup>
      </form>
    </>
  );
}

/** A round icon button in the composer's toolbar; tinted while on. */
function ToolbarToggle({
  trigger,
  icon: Icon,
  pressed,
  title,
  disabled,
  onClick,
}: {
  /** Opens a picker, which leaves it to this button to close it. */
  trigger?: boolean;
  icon: LucideIcon;
  pressed: boolean;
  title: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <InputGroupButton
      size="icon-sm"
      data-picker-trigger={trigger ? "" : undefined}
      aria-haspopup={trigger ? "dialog" : undefined}
      aria-pressed={pressed}
      aria-label={title}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "size-10 shrink-0 rounded-full text-muted-foreground md:size-8",
        pressed &&
          "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary",
      )}
    >
      <Icon />
    </InputGroupButton>
  );
}

const SUGGESTIONS: Record<
  "page" | "workspace",
  { icon: LucideIcon; text: string }[]
> = {
  page: [
    { icon: AlignLeftIcon, text: "Summarize this page" },
    { icon: LightbulbIcon, text: "What's missing from this?" },
    { icon: ListChecksIcon, text: "Turn this into action items" },
  ],
  workspace: [
    { icon: ClockIcon, text: "What did I write about recently?" },
    { icon: FolderTreeIcon, text: "Suggest how to organize my docs" },
    { icon: FilesIcon, text: "Summarize my notes from this week" },
  ],
};

/** The assistant's face: an accent tile with its spark, breathing as it works. */
function AssistantMark({
  busy = false,
  size = "md",
}: {
  busy?: boolean;
  size?: "sm" | "md";
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid shrink-0 place-items-center bg-primary text-primary-foreground",
        size === "md"
          ? "size-8 rounded-lg [&_svg]:size-4"
          : "size-7 rounded-full [&_svg]:size-3.5",
      )}
    >
      {busy ? (
        <span className="absolute inset-0 animate-ping rounded-[inherit] bg-primary/35 [animation-duration:1.8s]" />
      ) : null}
      <SparklesIcon className="relative" />
    </span>
  );
}

function EmptyState({
  focus,
  ready,
  onPick,
}: {
  focus: EditorFocus | null;
  ready: boolean | null;
  onPick: (text: string) => void;
}) {
  const items = focus ? SUGGESTIONS.page : SUGGESTIONS.workspace;
  return (
    <div className="flex min-h-full flex-1 flex-col justify-center gap-6 py-2">
      <div className="flex animate-rise flex-col items-center gap-2 text-center">
        <Illustration kind="assistant" className="h-24 sm:h-28" />
        <h3 className="text-xl font-extrabold tracking-tight text-balance">
          {ready === false
            ? "Set up your assistant"
            : focus
              ? "Want a hand with this page?"
              : "What would you like to work on?"}
        </h3>
        <p className="mx-auto max-w-xs text-sm text-balance text-muted-foreground">
          {ready === false
            ? "Connect a model and you can ask about, write and tidy your notes from anywhere."
            : "Ask about your notes, docs and revisions. Type / to add pages, # to pick tools."}
        </p>
      </div>
      {ready === false ? (
        <div className="flex animate-rise flex-col items-center gap-3 rounded-lg border border-warning/35 bg-background p-4 text-center text-sm [animation-delay:80ms]">
          <StatusPill tone="warning" icon={CircleAlertIcon}>
            No model connected
          </StatusPill>
          <p className="text-muted-foreground">
            Add an API key in AI settings to start chatting.
          </p>
          <Button
            className="max-md:h-10"
            render={<Link href="/app/v1/settings/ai" />}
            nativeButton={false}
          >
            <Settings2Icon data-icon="inline-start" />
            Open AI settings
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="px-1 text-center text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
            Try asking
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {items.map(({ icon: Icon, text }, index) => (
              <button
                key={text}
                type="button"
                onClick={() => onPick(text)}
                style={{ animationDelay: `${80 + index * 60}ms` }}
                className="group/suggestion pressable flex min-h-10 animate-rise items-center gap-2 rounded-lg border bg-background py-1.5 pr-3 pl-1.5 text-left text-sm font-medium outline-none hover:border-primary/40 hover:bg-primary/5 md:text-[0.8125rem] focus-visible:ring-3 focus-visible:ring-ring/40 md:min-h-9"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary md:size-6">
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0">{text}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

type ReplyState = "streaming" | "stopped" | "complete" | "error";

/** Three dots taking turns, for a reply on its way. */
function TypingDots({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex items-center gap-1", className)}
    >
      {[0, 160, 320].map((delay) => (
        <span
          key={delay}
          style={{ animationDelay: `${delay}ms` }}
          className="size-1.5 animate-pulse rounded-full bg-primary [animation-duration:1.1s]"
        />
      ))}
    </span>
  );
}

/** Waiting on the first part of a reply. */
function Thinking() {
  return (
    <Message className="animate-fade">
      <AssistantMark size="sm" />
      <MessageContent className="justify-center">
        <span className="flex h-7 w-fit items-center gap-2 text-sm font-semibold text-muted-foreground">
          Thinking…
          <TypingDots />
        </span>
      </MessageContent>
    </Message>
  );
}

/** Rejects where the clipboard is blocked or missing (an insecure origin). */
async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}

function CopyReply({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timeout);
  }, [copied]);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className={cn("max-md:size-10", copied && "text-success")}
        aria-label={copied ? "Copied" : "Copy"}
        title="Copy"
        onClick={() => {
          setFailed(false);
          copyText(text).then(
            () => setCopied(true),
            () => setFailed(true),
          );
        }}
      >
        {copied ? <CheckIcon className="animate-check" /> : <CopyIcon />}
      </Button>
      <output className="sr-only">{copied ? "Copied" : ""}</output>
      <InlineError
        message={
          failed ? "Couldn't copy. Select the text and copy it yourself." : null
        }
        className="text-xs"
      />
    </>
  );
}

function ChatMessage({
  message,
  state,
  error,
  onRetry,
  fresh,
}: {
  message: UIMessage;
  state: ReplyState;
  error?: string;
  onRetry: () => void;
  /** New since the chat appeared: rises in once. */
  fresh: boolean;
}) {
  if (message.role === "user") {
    const text = message.parts
      .filter(isTextUIPart)
      .map((part) => part.text)
      .join("\n");
    const {
      files = [],
      tools = [],
      agent = false,
    } = readMetadata(message.metadata);
    const pictures = message.parts.filter(
      (part): part is FileUIPart =>
        part.type === "file" && part.mediaType.startsWith("image/"),
    );
    const tokens = [
      ...files.flatMap((file) => (file.token ? [file.token] : [])),
      ...tools.map(toolToken),
      ...(agent ? [AGENT_TOKEN] : []),
    ];
    return (
      <Message align="end" className={cn(fresh && "animate-rise")}>
        <MessageContent className="gap-1.5">
          <SelectionList
            className="max-w-[85%] justify-end self-end"
            items={[
              ...files.map((file) => ({
                key: fileKey(file),
                icon: fileIcon(file.kind),
                label: file.title || "Untitled",
              })),
              ...tools.map((id) => ({
                key: id,
                icon: TOOL_ICONS[id],
                label: TOOL_PICKS.find((pick) => pick.id === id)?.label ?? id,
              })),
              ...(agent
                ? [{ key: "agent", icon: BotIcon, label: "Agent mode" }]
                : []),
            ]}
          />
          {pictures.length > 0 ? (
            <div className="flex max-w-[85%] flex-wrap justify-end gap-2 self-end">
              {pictures.map((picture) => (
                <a
                  key={picture.url}
                  href={picture.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="overflow-hidden rounded-lg border bg-background outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {/* biome-ignore lint/performance/noImgElement: a private upload, served as is */}
                  <img
                    src={picture.url}
                    alt={picture.filename ?? "Attached image"}
                    // Not the real size: it only gives the browser a ratio to
                    // hold space with; the classes size the loaded image.
                    width={160}
                    height={160}
                    loading="lazy"
                    decoding="async"
                    className="block h-auto max-h-40 w-auto max-w-full object-cover"
                  />
                </a>
              ))}
            </div>
          ) : null}
          {text ? (
            <Bubble align="end" className="max-w-[85%]">
              <BubbleContent className="rounded-[8px] px-3.5 py-2 text-[0.9375rem] leading-relaxed whitespace-pre-wrap md:text-[0.8125rem]">
                {splitTokens(text, tokens).map((part, index) =>
                  part.token ? (
                    <mark
                      // biome-ignore lint/suspicious/noArrayIndexKey: parts have no identity
                      key={index}
                      className="rounded-md bg-primary-foreground/20 px-1 font-bold text-primary-foreground"
                    >
                      {part.text}
                    </mark>
                  ) : (
                    part.text
                  ),
                )}
              </BubbleContent>
            </Bubble>
          ) : null}
        </MessageContent>
      </Message>
    );
  }

  const streaming = state === "streaming";
  const sources = streaming ? [] : messageSources(message);
  const text = message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("\n\n");

  // Text in order; neighbouring tool calls share one trace, edits get their
  // own card.
  const blocks: ReactNode[] = [];
  let tools: ToolPart[] = [];
  // The plan as last written; it shows once, above the reply.
  let plan: PlanPart | null = null;
  const flush = () => {
    if (tools.length === 0) return;
    blocks.push(
      <ToolActivity
        key={tools[0].toolCallId}
        parts={tools}
        settled={!streaming}
      />,
    );
    tools = [];
  };
  message.parts.forEach((part, index) => {
    if (isPlanPart(part)) {
      plan = part;
      return;
    }
    if (isQuestionPart(part)) {
      flush();
      blocks.push(<QuestionCard key={part.toolCallId} part={part} />);
      return;
    }
    if (isToolUIPart(part)) {
      if (!isEditTool(getToolName(part))) {
        tools.push(part);
        return;
      }
      flush();
      blocks.push(
        <EditCard key={part.toolCallId} part={part} settled={!streaming} />,
      );
      return;
    }
    if (isTextUIPart(part) && part.text.trim()) {
      flush();
      blocks.push(
        <ReplyMarkdown
          // biome-ignore lint/suspicious/noArrayIndexKey: message parts only ever append, so a part keeps its index
          key={`${message.id}-${index}`}
          streaming={streaming}
          sources={sources}
        >
          {part.text}
        </ReplyMarkdown>,
      );
    }
  });
  flush();
  if (streaming && blocks.length === 0 && !plan) return <Thinking />;

  return (
    <Message className={cn(fresh && "animate-fade")}>
      <AssistantMark size="sm" />
      <MessageContent className="gap-3 pt-0.5">
        {plan ? <PlanCard part={plan} settled={!streaming} /> : null}
        {blocks}
        {streaming ? (
          <TypingDots className="h-4 px-0.5" />
        ) : (
          <SourceList sources={sources} />
        )}
        {state === "error" ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-background px-3 py-2.5 text-sm text-destructive"
          >
            <CircleAlertIcon
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span className="min-w-0">
              {error ??
                "The reply was interrupted before it finished. Try again."}
            </span>
          </p>
        ) : null}
        {streaming ? null : (
          <MessageFooter className="-ml-1.5 gap-0.5 px-0">
            {state === "error" || state === "stopped" ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="max-md:h-10"
                onClick={onRetry}
              >
                <RefreshCcwIcon data-icon="inline-start" />
                Retry
              </Button>
            ) : null}
            {text ? <CopyReply text={text} /> : null}
            {state === "stopped" ? (
              <StatusPill tone="warning" icon={CircleStopIcon} className="ml-1">
                Stopped
              </StatusPill>
            ) : state === "error" ? (
              <StatusPill
                tone="destructive"
                icon={CircleAlertIcon}
                className="ml-1"
              >
                Failed
              </StatusPill>
            ) : null}
          </MessageFooter>
        )}
      </MessageContent>
    </Message>
  );
}

/** Per-chat web search; off and linking to setup until SearXNG is set. */
function WebSearchToggle() {
  const { webSearch } = useAssistant();
  if (webSearch.available === false) {
    return (
      <InputGroupButton
        size="icon-sm"
        aria-label="Set up web search"
        title="Set up web search"
        render={<Link href="/app/v1/settings/ai" />}
        nativeButton={false}
        className="size-10 shrink-0 rounded-full text-muted-foreground/60 md:size-8"
      >
        <GlobeIcon />
      </InputGroupButton>
    );
  }
  return (
    <ToolbarToggle
      icon={GlobeIcon}
      pressed={webSearch.on}
      title={webSearch.on ? "Web search on" : "Web search off"}
      disabled={webSearch.available === null}
      onClick={() => webSearch.setOn(!webSearch.on)}
    />
  );
}

/** The route's JSON `{ message }`, else the stream's own error text. */
function errorText(error: Error) {
  try {
    const body = JSON.parse(error.message) as { message?: unknown };
    if (typeof body.message === "string") return body.message;
  } catch {}
  return error.message || "Something went wrong.";
}

function ChatError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const text = errorText(error);
  const setup = /AI settings/.test(text);
  return (
    <div
      role="alert"
      className="flex animate-rise items-start gap-3 rounded-lg border border-destructive/30 bg-background p-3.5 text-sm"
    >
      <IconTile
        icon={setup ? Settings2Icon : CircleAlertIcon}
        tone={setup ? "warning" : "destructive"}
        size="sm"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <p className="font-bold">
            {setup ? "The assistant isn't set up yet" : "Something went wrong"}
          </p>
          <p className="text-muted-foreground">{text}</p>
        </div>
        {setup ? (
          <Button
            size="sm"
            className="self-start max-md:h-10"
            render={<Link href="/app/v1/settings/ai" />}
            nativeButton={false}
          >
            <Settings2Icon data-icon="inline-start" />
            Open AI settings
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="self-start max-md:h-10"
            onClick={onRetry}
          >
            <RefreshCcwIcon data-icon="inline-start" />
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}
