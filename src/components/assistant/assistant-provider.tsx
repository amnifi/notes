"use client";

import { type UseChatHelpers, useChat } from "@ai-sdk/react";
import type { Editor } from "@tiptap/react";
import {
  DefaultChatTransport,
  getToolName,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  lastAssistantMessageIsCompleteWithToolCalls,
  type UIMessage,
} from "ai";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { loadAssistantChat } from "@/app/app/v1/assistant-actions";
import { refreshCategories } from "@/components/categories/category-store";
import { forgetDocTabs, pruneDocTabs } from "@/components/docs/doc-tabs-store";
import { offerPush } from "@/components/reminders/ensure-push";
import { currentHour12 } from "@/components/use-date-format";
import { useUnsavedWarning } from "@/hooks/use-unsaved-warning";
import { AI_PROVIDERS, type AiProvider } from "@/lib/ai-settings";
import { questionsStopped } from "@/lib/assistant-ask-tool";
import type { AssistantContext as PageContext } from "@/lib/assistant-context";
import {
  type EditToolInput,
  type EditToolName,
  type EditToolOutput,
  isEditTool,
} from "@/lib/assistant-edit-tools";
import type { AttachedFile, ToolPickId } from "@/lib/assistant-picks";
import {
  CONFIRMED_TOOLS,
  WORKSPACE_WRITE_TOOLS,
} from "@/lib/assistant-tool-names";
import { DEVICE_KEYS } from "@/lib/device-data";
import { inputLoadsOutside } from "@/lib/outside-content";
import {
  type AppliedEdit,
  applyEdit,
  assistantChangesPlugin,
  changesKey,
  clearAssistantHighlights,
  createEditBase,
  type EditBase,
  type EditorActions,
  editTarget,
  revertEdit,
} from "./apply-edit";
import { type EditorMeta, editorSnapshot } from "./editor-snapshot";

/** What the panel shows about the open editor, kept live. */
export type EditorFocus = {
  kind: EditorMeta["kind"];
  title: string;
  /** Characters selected, 0 for none. */
  selected: number;
};

/** Live applies edits as they come; review waits for Accept on each. */
export type EditMode = "live" | "review";

/** Where one edit tool call stands, beyond what the chat part says. */
export type EditStatus = "applied" | "reverted";

export type AssistantEdits = {
  mode: EditMode;
  setMode: (mode: EditMode) => void;
  /** Applies a proposed edit (review mode) and reports back. */
  accept: (toolCallId: string, name: EditToolName, input: unknown) => void;
  reject: (toolCallId: string, name: EditToolName) => void;
  /** Puts back what an applied edit replaced. */
  revert: (toolCallId: string) => EditToolOutput;
  status: Record<string, EditStatus>;
  /** The text an edit would replace or delete, for review. */
  target: (name: EditToolName, input: unknown) => string | null;
};

/** Web search for this chat: whether it can run, and whether it is on. */
export type WebSearchState = {
  /** null until the panel has asked the server. */
  available: boolean | null;
  on: boolean;
  setOn: (on: boolean) => void;
};

/** The full-page assistant; the launcher and window step aside there. */
export const ASSISTANT_PATH = "/app/v1/assistant";

/** A text model picked in the panel; null uses the one from settings. */
export type ModelChoice = { provider: AiProvider; model: string } | null;

/** An image pasted, dropped or picked into the composer. */
export type DraftImage = {
  id: string;
  name: string;
  mediaType: string;
  /** A local object URL, shown while it uploads. */
  preview: string;
  /** Where it's stored, once uploaded. */
  url?: string;
  state: "uploading" | "done" | "error";
  error?: string;
};

/**
 * The unsent message: its text and the notes, docs and tools going with it.
 * Kept here so it survives the window giving way to the page and back.
 */
export type AssistantDraft = {
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  files: AttachedFile[];
  setFiles: React.Dispatch<React.SetStateAction<AttachedFile[]>>;
  tools: ToolPickId[];
  setTools: React.Dispatch<React.SetStateAction<ToolPickId[]>>;
  images: DraftImage[];
  setImages: React.Dispatch<React.SetStateAction<DraftImage[]>>;
};

type AssistantState = {
  open: boolean;
  /** On the assistant page, where the chat is always showing. */
  onPage: boolean;
  setOpen: (open: boolean | ((open: boolean) => boolean)) => void;
  chat: UseChatHelpers<UIMessage>;
  focus: EditorFocus | null;
  edits: AssistantEdits;
  webSearch: WebSearchState;
  draft: AssistantDraft;
  model: ModelChoice;
  setModel: (model: ModelChoice) => void;
  /** Whether a text model is set up; null until known. */
  ready: boolean | null;
  /** Clears the chat and forgets its edits. */
  reset: () => void;
  /** The saved chat on screen; null until the first message. */
  chatId: string | null;
  /** Opens a saved chat; false when it is gone. */
  openChat: (id: string) => Promise<boolean>;
  /** The open note or doc's editor; returns the cleanup. */
  registerEditor: (
    editor: Editor,
    meta: EditorMeta,
    actions?: EditorActions,
  ) => () => void;
};

const AssistantContext = createContext<AssistantState | null>(null);

export function useAssistant() {
  const context = useContext(AssistantContext);
  if (!context) {
    throw new Error("useAssistant must be used within AssistantProvider");
  }
  return context;
}

/** For the editor, which also renders outside the app shell. */
export function useOptionalAssistant() {
  return useContext(AssistantContext);
}

type Registered = {
  editor: Editor;
  meta: EditorMeta;
  actions: EditorActions | null;
};

/** The chat last open in this browser, reopened with the panel. */
const LAST_CHAT_KEY = DEVICE_KEYS.lastChat;

function rememberChat(id: string | null) {
  try {
    if (id) localStorage.setItem(LAST_CHAT_KEY, id);
    else localStorage.removeItem(LAST_CHAT_KEY);
  } catch {}
}

function lastChat() {
  try {
    return localStorage.getItem(LAST_CHAT_KEY);
  } catch {
    return null;
  }
}

/** The model last picked in this browser; kept across chats. */
const MODEL_KEY = "assistant-model";

function savedModel(): ModelChoice {
  try {
    const value = JSON.parse(localStorage.getItem(MODEL_KEY) ?? "null") as {
      provider?: unknown;
      model?: unknown;
    } | null;
    return value &&
      AI_PROVIDERS.includes(value.provider as AiProvider) &&
      typeof value.model === "string" &&
      value.model
      ? { provider: value.provider as AiProvider, model: value.model }
      : null;
  } catch {
    return null;
  }
}

const REJECTED: EditToolOutput = {
  applied: false,
  reason: "The user rejected this edit.",
};

/**
 * Holds the assistant chat for the whole app shell, so it survives moving
 * between pages, and the editor it reads context from and edits. Binds
 * ⌘J / Ctrl+J.
 */
export function AssistantProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState<EditorFocus | null>(null);
  const [mode, setMode] = useState<EditMode>("live");
  const [status, setStatus] = useState<Record<string, EditStatus>>({});
  const [ready, setReady] = useState<boolean | null>(null);
  const [searchAvailable, setSearchAvailable] = useState<boolean | null>(null);
  /** The chat's own choice; null follows the setting (on when set up). */
  const [searchChoice, setSearchChoice] = useState<boolean | null>(null);
  const searchOn =
    (searchChoice ?? searchAvailable ?? false) && !!searchAvailable;
  const searchRef = useRef({ on: searchOn, choice: searchChoice });
  useEffect(() => {
    searchRef.current = { on: searchOn, choice: searchChoice };
  }, [searchOn, searchChoice]);
  const [chatId, setChatId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [files, setFiles] = useState<AttachedFile[]>([]);
  const [tools, setTools] = useState<ToolPickId[]>([]);
  const [images, setImages] = useState<DraftImage[]>([]);
  // Warns before a reload or tab close loses an unsent message or images.
  useUnsavedWarning(input.trim().length > 0 || images.length > 0);
  const draft = useMemo<AssistantDraft>(
    () => ({
      input,
      setInput,
      files,
      setFiles,
      tools,
      setTools,
      images,
      setImages,
    }),
    [input, files, tools, images],
  );
  const [model, setModelState] = useState<ModelChoice>(null);
  const modelRef = useRef<ModelChoice>(null);
  useEffect(() => {
    const saved = savedModel();
    modelRef.current = saved;
    setModelState(saved);
  }, []);
  const setModel = useCallback((next: ModelChoice) => {
    modelRef.current = next;
    setModelState(next);
    try {
      if (next) localStorage.setItem(MODEL_KEY, JSON.stringify(next));
      else localStorage.removeItem(MODEL_KEY);
    } catch {}
  }, []);
  const chatIdRef = useRef<string | null>(null);
  const pathname = usePathname();
  const onPage = pathname === ASSISTANT_PATH;
  /** The chat is on screen: the panel is open or this is its page. */
  const showing = open || onPage;
  // The page takes over from the window; leaving it doesn't pop it back up.
  if (onPage && open) setOpen(false);

  // What the panel can offer, asked each time it shows so a change in AI
  // settings shows up without a reload.
  useEffect(() => {
    if (!showing) return;
    let live = true;
    fetch("/api/ai/status", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { text?: boolean; webSearch?: boolean } | null) => {
        if (!live || !body) return;
        setReady(!!body.text);
        setSearchAvailable(!!body.webSearch);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [showing]);
  const router = useRouter();
  /** Workspace tool calls whose result the page already caught up with. */
  const synced = useRef(new Set<string>());
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  const registered = useRef<Registered | null>(null);
  /** Editors the user has clicked into; others report no cursor. */
  const focused = useRef(new WeakSet<Editor>());
  /** The editor as the latest request saw it; edit tools map from it. */
  const base = useRef<EditBase | null>(null);
  /** The chat `base` was taken for. */
  const baseChat = useRef<string | null>(null);
  const applied = useRef(new Map<string, AppliedEdit>());

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/ai/chat",
        prepareSendMessagesRequest: ({ messages }) => {
          const current = registered.current;
          const live = current && !current.editor.isDestroyed ? current : null;
          const isFocused = !!live && focused.current.has(live.editor);
          base.current?.tracker.dispose();
          base.current = live
            ? createEditBase(live.editor, live.meta, live.actions, isFocused)
            : null;
          const context: PageContext = {
            path: pathRef.current,
            editor: live
              ? editorSnapshot(live.editor, live.meta, isFocused)
              : null,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            hour12: currentHour12(),
          };
          // A chat gets its id, and is saved, from its first message.
          if (!chatIdRef.current) {
            const id = crypto.randomUUID();
            chatIdRef.current = id;
            setChatId(id);
            rememberChat(id);
          }
          baseChat.current = chatIdRef.current;
          return {
            body: {
              messages,
              context,
              chatId: chatIdRef.current,
              editMode: modeRef.current,
              webSearch: searchRef.current.on,
              webSearchChoice: searchRef.current.choice,
              model: modelRef.current,
            },
          };
        },
      }),
    [],
  );

  /** Runs an edit, remembers it for undo, and says how it went. */
  const run = useCallback(
    (toolCallId: string, name: EditToolName, input: unknown) => {
      // The snapshot belongs to the request that proposed the edit; an edit
      // left over from another chat (or a reopened one) has none.
      const snapshot =
        base.current && baseChat.current === chatIdRef.current
          ? base.current
          : null;
      if (!snapshot) {
        return {
          applied: false,
          reason: "This edit is from an earlier session; ask again to redo it.",
        } as EditToolOutput;
      }
      const result = applyEdit(snapshot, name, input as EditToolInput);
      if (!result.ok) {
        return { applied: false, reason: result.reason } as EditToolOutput;
      }
      if (result.applied) applied.current.set(toolCallId, result.applied);
      setStatus((prev) => ({ ...prev, [toolCallId]: "applied" }));
      return { applied: true } as EditToolOutput;
    },
    [],
  );

  const chatRef = useRef<UseChatHelpers<UIMessage> | null>(null);
  // A fixed id: a random one would be drawn while prerendering the shell.
  const chat = useChat({
    id: "assistant",
    transport,
    // Edits run here and trash waits for an OK; either way the answer then
    // goes back to the model on its own.
    // Questions the user stopped end the turn instead.
    sendAutomaticallyWhen: (options) =>
      !questionsStopped(options.messages.at(-1)) &&
      (lastAssistantMessageIsCompleteWithToolCalls(options) ||
        lastAssistantMessageIsCompleteWithApprovalResponses(options)),
    // Created, changed, moved or trashed something: refresh the sidebar and
    // lists, and leave a page that went to Trash.
    onFinish: ({ message }) => {
      let changed = false;
      let leaveTo: string | null = null;
      const trashedDocs: string[] = [];
      for (const part of message.parts) {
        if (!isToolUIPart(part) || part.state !== "output-available") continue;
        const name = getToolName(part);
        if (!WORKSPACE_WRITE_TOOLS.includes(name)) continue;
        if (synced.current.has(part.toolCallId)) continue;
        synced.current.add(part.toolCallId);
        type Touched = { id?: string; parentUrl?: string; notifies?: boolean };
        const output = part.output as (Touched & { items?: Touched[] }) | null;
        // Bulk tools list what they touched; older chats saved one item.
        const touched = output?.items ?? (output?.id ? [output] : []);
        if (!touched.length) continue;
        if (name === "trash_doc") {
          for (const item of touched) if (item.id) trashedDocs.push(item.id);
        }
        // A reminder that will notify: offer push for this device, as the
        // Reminders page does after saving one.
        if (touched.some((item) => item.notifies)) void offerPush();
        changed = true;
        const open = registered.current?.meta.id;
        const left = touched.find((item) => item.id && item.id === open);
        if (
          (CONFIRMED_TOOLS as readonly string[]).includes(name) &&
          left?.parentUrl
        ) {
          leaveTo = left.parentUrl;
        }
      }
      if (trashedDocs.length) {
        // Close their tabs; sub-docs that went with them only the server knows.
        forgetDocTabs(trashedDocs);
        void pruneDocTabs();
      }
      if (changed) refreshCategories();
      if (leaveTo) router.push(leaveTo);
      else if (changed) router.refresh();
    },
    onToolCall: ({ toolCall }) => {
      if (toolCall.dynamic || !isEditTool(toolCall.toolName)) return;
      // Review: the panel shows the edit and waits for Accept or Reject.
      if (modeRef.current === "review") return;
      // So does an edit that would load something from another site.
      if (inputLoadsOutside(toolCall.input)) return;
      const output = run(
        toolCall.toolCallId,
        toolCall.toolName,
        toolCall.input,
      );
      chatRef.current?.addToolOutput({
        tool: toolCall.toolName,
        toolCallId: toolCall.toolCallId,
        output,
      });
    },
  });
  useEffect(() => {
    chatRef.current = chat;
  });

  const edits = useMemo<AssistantEdits>(
    () => ({
      mode,
      setMode,
      status,
      accept: (toolCallId, name, input) => {
        chat.addToolOutput({
          tool: name,
          toolCallId,
          output: run(toolCallId, name, input),
        });
      },
      reject: (toolCallId, name) => {
        chat.addToolOutput({ tool: name, toolCallId, output: REJECTED });
      },
      revert: (toolCallId) => {
        const edit = applied.current.get(toolCallId);
        if (!edit) return { applied: false, reason: "Nothing to undo." };
        const result = revertEdit(edit);
        if (result.applied) {
          applied.current.delete(toolCallId);
          setStatus((prev) => ({ ...prev, [toolCallId]: "reverted" }));
        }
        return result;
      },
      target: (name, input) =>
        baseChat.current === chatIdRef.current
          ? editTarget(base.current, name, input as EditToolInput)
          : null,
    }),
    [mode, status, chat, run],
  );

  /** Drops what belongs to the chat on screen: edits, toggles, its id. */
  const clear = useCallback(() => {
    const current = chatRef.current;
    void current?.stop();
    current?.clearError();
    for (const edit of applied.current.values()) edit.tracker.dispose();
    applied.current.clear();
    setStatus({});
    // A snapshot only fits the chat it was taken for.
    base.current?.tracker.dispose();
    base.current = null;
    baseChat.current = null;
    const editor = registered.current?.editor;
    if (editor) clearAssistantHighlights(editor);
  }, []);

  const reset = useCallback(() => {
    clear();
    chatRef.current?.setMessages([]);
    setSearchChoice(null);
    setMode("live");
    chatIdRef.current = null;
    setChatId(null);
    rememberChat(null);
  }, [clear]);

  const openChat = useCallback(
    async (id: string) => {
      const saved = await loadAssistantChat(id);
      if (!saved) {
        if (chatIdRef.current === null) rememberChat(null);
        return false;
      }
      clear();
      chatRef.current?.setMessages(saved.messages);
      setMode(saved.editMode);
      setSearchChoice(saved.webSearch);
      chatIdRef.current = saved.id;
      setChatId(saved.id);
      rememberChat(saved.id);
      return true;
    },
    [clear],
  );

  // The first time the chat shows, pick up the one left open last time.
  const restored = useRef(false);
  useEffect(() => {
    if (!showing || restored.current) return;
    restored.current = true;
    const id = lastChat();
    if (id && !chatIdRef.current && !chatRef.current?.messages.length) {
      void openChat(id);
    }
  }, [showing, openChat]);

  const registerEditor = useCallback(
    (editor: Editor, meta: EditorMeta, actions?: EditorActions) => {
      const entry = { editor, meta, actions: actions ?? null };
      registered.current = entry;
      if (!changesKey.get(editor.state)) {
        editor.registerPlugin(assistantChangesPlugin);
      }
      const sync = () => {
        const { from, to, empty } = editor.state.selection;
        const selected =
          focused.current.has(editor) && !empty
            ? editor.state.doc.textBetween(from, to, " ").length
            : 0;
        setFocus((prev) =>
          prev?.kind === meta.kind &&
          prev.title === meta.title &&
          prev.selected === selected
            ? prev
            : { kind: meta.kind, title: meta.title, selected },
        );
      };
      const onFocus = () => {
        focused.current.add(editor);
        sync();
      };
      if (editor.isFocused) focused.current.add(editor);
      sync();
      editor.on("focus", onFocus);
      editor.on("selectionUpdate", sync);
      return () => {
        editor.off("focus", onFocus);
        editor.off("selectionUpdate", sync);
        if (registered.current === entry) {
          registered.current = null;
          setFocus(null);
        }
      };
    },
    [],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.key?.toLowerCase() === "j" &&
        (event.metaKey || event.ctrlKey)
      ) {
        event.preventDefault();
        // The page already shows the chat; the shortcut goes to its field.
        if (pathRef.current === ASSISTANT_PATH) {
          document
            .querySelector<HTMLTextAreaElement>(
              "[data-assistant-chat] textarea",
            )
            ?.focus();
          return;
        }
        setOpen((value) => !value);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const webSearch = useMemo<WebSearchState>(
    () => ({
      available: searchAvailable,
      on: searchOn,
      setOn: setSearchChoice,
    }),
    [searchAvailable, searchOn],
  );

  const value = useMemo(
    () => ({
      open,
      onPage,
      setOpen,
      chat,
      focus,
      edits,
      webSearch,
      draft,
      model,
      setModel,
      ready,
      reset,
      chatId,
      openChat,
      registerEditor,
    }),
    [
      open,
      onPage,
      chat,
      focus,
      edits,
      webSearch,
      draft,
      model,
      setModel,
      ready,
      reset,
      chatId,
      openChat,
      registerEditor,
    ],
  );

  return <AssistantContext value={value}>{children}</AssistantContext>;
}
