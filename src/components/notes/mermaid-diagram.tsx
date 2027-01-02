"use client";

import { Tabs } from "@base-ui/react/tabs";
import {
  CheckIcon,
  CircleAlertIcon,
  CodeIcon,
  CopyIcon,
  GitForkIcon,
  PlayIcon,
  SparkleIcon,
  Trash2Icon,
  WorkflowIcon,
} from "lucide-react";
import type { Mermaid } from "mermaid";
import { useEffect, useId, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { useTheme } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  COLOR_TOKENS,
  type DiagramColors,
  diagramLabel,
  errorLine,
  flowchartCss,
  isVertical,
  mermaidConfig,
  naturalWidth,
} from "./mermaid-config";
import { polishFlowchart } from "./mermaid-polish";

let mermaidLoad: Promise<Mermaid> | null = null;
// Keep the shared theme configuration stable during each render.
let queue: Promise<unknown> = Promise.resolve();
/** Never reused, so every SVG's markers and styles have ids of their own. */
let renders = 0;

/** Loads Mermaid the first time a diagram is shown; it's large. */
function loadMermaid() {
  mermaidLoad ??= import("mermaid").then((mod) => mod.default);
  return mermaidLoad;
}

/** The theme's colours right now, as the browser resolves them. */
function readColors(): DiagramColors {
  const probe = document.createElement("span");
  probe.style.display = "none";
  document.body.append(probe);
  const read = (token: string) => {
    probe.style.color = `var(${token})`;
    const [r, g, b] =
      getComputedStyle(probe)
        .color.match(/[\d.]+/g)
        ?.map(Number) ?? [];
    return `#${[r, g, b]
      .map((part) => Math.round(part).toString(16).padStart(2, "0"))
      .join("")}`;
  };
  const colors = Object.fromEntries(
    Object.entries(COLOR_TOKENS).map(([name, token]) => [name, read(token)]),
  ) as Omit<DiagramColors, "dark">;
  probe.remove();
  return {
    ...colors,
    dark: document.documentElement.classList.contains("dark"),
  };
}

type Drawing = { source: string; theme: string; svg: string; type: string };

/** The finished SVG. A polish that fails leaves Mermaid's drawing as it was. */
function polish(svg: string, source: string) {
  const host = document.createElement("div");
  host.style.cssText = "position:absolute;left:-9999px;width:1200px";
  host.innerHTML = svg;
  document.body.append(host);
  try {
    const element = host.querySelector("svg");
    if (!element) return svg;
    const style = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "style",
    );
    style.textContent = flowchartCss(CSS.escape(element.id));
    element.prepend(style);
    polishFlowchart(element, isVertical(source));
    return host.innerHTML;
  } catch {
    return svg;
  } finally {
    host.remove();
  }
}

/** Validates, then draws. Rejects on bad syntax, leaving nothing behind. */
function draw(id: string, source: string, theme: string) {
  const job = queue.then(async (): Promise<Drawing> => {
    const mermaid = await loadMermaid();
    const colors = readColors();
    mermaid.initialize(mermaidConfig(colors));
    const renderId = `${id}-${++renders}`;
    try {
      const { diagramType } = await mermaid.parse(source);
      const flowchart = diagramType.startsWith("flowchart");
      const { svg } = await mermaid.render(renderId, source);
      return {
        source,
        theme,
        svg: flowchart ? polish(svg, source) : svg,
        type: diagramLabel(diagramType),
      };
    } finally {
      // A failed render can leave its scratch node behind in <body>.
      document.getElementById(`d${renderId}`)?.remove();
    }
  });
  queue = job.catch(() => undefined);
  return job;
}

/**
 * A Mermaid block: the real renderer's drawing, with its source one tab away.
 * Only `code`, the document's text, is ever drawn on its own. The draft is
 * private until Apply proves it renders, so typing never redraws, a theme
 * change never publishes it, and a bad edit can't reach the note.
 */
export function MermaidDiagram({
  code,
  editable,
  filename,
  focusSource,
  languagePicker,
  onApply,
  onDelete,
}: {
  /** The source saved in the document. */
  code: string;
  editable: boolean;
  /** Only what the fence names; a block without one shows none. */
  filename: string | null;
  /** Put the cursor in the source on mount, for a block just inserted. */
  focusSource: boolean;
  /** Turns the block back into a code block, or another language. */
  languagePicker: React.ReactNode;
  onApply: (source: string) => void;
  onDelete: () => void;
}) {
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`;
  const { theme } = useTheme();
  const applied = code.trim();
  const [view, setView] = useState<"diagram" | "source">(
    applied ? "diagram" : "source",
  );
  const [draft, setDraft] = useState(code);
  const [synced, setSynced] = useState(code);
  /** The last drawing that worked; it stays through any later failure. */
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  /** Why the document's own source can't be drawn. */
  const [drawError, setDrawError] = useState<string | null>(null);
  /** Why the draft wasn't applied. */
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const applyRun = useRef(0);

  const dirty = draft.trim() !== applied;

  // Undo or the assistant changed the document: an untouched draft follows.
  if (code !== synced) {
    setSynced(code);
    if (draft.trim() === synced.trim()) setDraft(code);
  }

  useEffect(() => {
    if (focusSource) textarea.current?.focus();
  }, [focusSource]);

  const current =
    drawing?.source === applied && drawing.theme === theme ? drawing : null;
  useEffect(() => {
    if (!applied || current) return;
    let live = true;
    draw(id, applied, theme).then(
      (next) => {
        if (!live) return;
        setDrawing(next);
        setDrawError(null);
      },
      (error: unknown) => live && setDrawError(errorLine(error)),
    );
    return () => {
      live = false;
    };
  }, [id, applied, theme, current]);

  async function apply() {
    const source = draft.trim();
    if (!source) {
      setApplyError("Add Mermaid source before applying changes.");
      return;
    }
    const run = ++applyRun.current;
    setApplying(true);
    setApplyError(null);
    try {
      const next = await draw(id, source, theme);
      if (run !== applyRun.current) return;
      setDrawing(next);
      setDrawError(null);
      onApply(draft.trimEnd());
      setView("diagram");
    } catch (error) {
      if (run === applyRun.current) setApplyError(errorLine(error));
    } finally {
      if (run === applyRun.current) setApplying(false);
    }
  }

  function discard() {
    applyRun.current++;
    setApplying(false);
    setApplyError(null);
    setDraft(code);
    if (applied) setView("diagram");
  }

  // Emptied by undo or the assistant: an old drawing no longer stands for it.
  const shown = applied ? drawing : null;
  const type = shown?.type ?? "Diagram";
  const stale = applied !== "" && drawError !== null;
  const panelId = `${id}-source`;
  const errorId = `${id}-source-error`;
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <Tabs.Root
      value={view}
      onValueChange={(next) => setView(next)}
      contentEditable={false}
      className="select-none"
    >
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="relative grid size-8 shrink-0 place-items-center rounded-lg bg-(--diagram-soft) text-primary"
          >
            <GitForkIcon className="size-4" />
            <SparkleIcon className="absolute -top-1.5 -right-1.5 size-3.5 fill-current text-table-spark" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[0.8125rem] font-extrabold text-foreground">
              Mermaid diagram
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {type}
            </span>
          </span>
        </div>
        <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
          <Tabs.List
            aria-label="Diagram view"
            className="flex items-center gap-0.5 rounded-lg border bg-background p-0.5"
          >
            {(
              [
                ["diagram", "Diagram", WorkflowIcon],
                ["source", "Source", CodeIcon],
              ] as const
            ).map(([value, label, Icon]) => (
              <Tabs.Tab
                key={value}
                value={value}
                className="flex h-10 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-bold text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 data-active:bg-(--diagram-soft) data-active:text-primary sm:h-7.5 sm:px-2.5"
              >
                <Icon aria-hidden="true" className="size-3.5" />
                {label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-10 rounded-lg text-muted-foreground hover:text-primary sm:size-8"
            aria-label="Copy Mermaid source"
            title="Copy Mermaid source"
            onClick={() =>
              void toast.copied(
                view === "source" ? draft : code,
                "Mermaid source copied",
              )
            }
          >
            <CopyIcon />
          </Button>
        </div>
      </header>

      {/* Stays mounted, so the Source tab never costs a redraw. */}
      <Tabs.Panel value="diagram" keepMounted className="select-text">
        {stale && view === "diagram" ? (
          <p
            role="alert"
            className="mx-4 mt-4 border-l-2 border-destructive py-1 pl-3 text-sm [overflow-wrap:anywhere] text-destructive"
          >
            Couldn't draw this source
            {shown ? "; showing the last working diagram" : ""}: {drawError}
          </p>
        ) : null}
        {shown ? (
          <section
            aria-label={`${type} preview`}
            // Wide diagrams scroll, so keyboards have to be able to reach it.
            // biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll region.
            tabIndex={0}
            className="mermaid-canvas overflow-auto overscroll-contain px-2 py-6 outline-none focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset sm:px-4"
          >
            <div
              role="img"
              aria-label={`${type}. The Source tab has its full text.`}
              className="mx-auto"
              style={{
                minWidth: (naturalWidth(shown.svg) ?? 0) * 0.75,
              }}
              // Mermaid output, sanitised by its "strict" security level.
              // biome-ignore lint/security/noDangerouslySetInnerHtml: rendered SVG
              dangerouslySetInnerHTML={{ __html: shown.svg }}
            />
          </section>
        ) : applied && !stale ? (
          <div
            aria-hidden="true"
            className="skeleton-sweep m-4 h-40 rounded-xl bg-muted"
          />
        ) : !applied ? (
          <p className="p-4 text-sm text-muted-foreground">
            {editable
              ? "Write Mermaid in the Source tab to draw a diagram."
              : "This diagram is empty."}
          </p>
        ) : null}
      </Tabs.Panel>

      <Tabs.Panel value="source" keepMounted className="select-text">
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-3 px-3 pt-2 text-xs text-muted-foreground sm:px-4">
          {languagePicker}
          {filename ? <span className="truncate">{filename}</span> : null}
        </div>
        <label htmlFor={panelId} className="sr-only">
          Mermaid diagram source
        </label>
        <textarea
          ref={textarea}
          id={panelId}
          name="mermaid-source"
          value={draft}
          readOnly={!editable}
          onChange={(event) => {
            setDraft(event.target.value);
            setApplyError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              if (editable && dirty) void apply();
            }
          }}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          placeholder={"flowchart TD\n  A[Start] --> B{Decide}"}
          aria-invalid={applyError !== null}
          aria-describedby={applyError ? errorId : undefined}
          className="block min-h-56 w-full resize-y bg-background px-3 py-2 text-base/7 text-foreground outline-none [tab-size:2] placeholder:text-muted-foreground/60 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset sm:px-4 sm:text-sm/7"
        />
        {applyError ? (
          <p
            id={errorId}
            role="alert"
            className="mx-3 mb-3 border-l-2 border-destructive py-1 pl-3 text-sm [overflow-wrap:anywhere] text-destructive sm:mx-4"
          >
            This source couldn't be drawn, so the last working diagram stays:{" "}
            {applyError}
          </p>
        ) : null}
        {editable ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t px-3 py-2.5 sm:px-4">
            <output className="me-auto text-xs text-muted-foreground max-sm:w-full">
              {applying
                ? "Rendering preview…"
                : dirty
                  ? "Changes not applied"
                  : "Source matches preview"}
            </output>
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-10 text-muted-foreground hover:bg-destructive/10 hover:text-destructive sm:size-8"
              aria-label="Delete diagram"
              title="Delete diagram"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2Icon />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-10 sm:h-8"
              disabled={!dirty && !applyError}
              onClick={discard}
            >
              Discard
            </Button>
            <Button
              size="sm"
              className="h-10 sm:h-8"
              disabled={!dirty || applying}
              aria-busy={applying}
              onClick={() => void apply()}
            >
              {applying ? <Spinner /> : <PlayIcon data-icon="inline-start" />}
              Apply changes
            </Button>
          </div>
        ) : null}
      </Tabs.Panel>

      <footer className="flex min-h-10 flex-wrap items-center justify-between gap-x-3 border-t px-3 py-2 text-xs text-muted-foreground sm:px-4">
        <span className="flex min-w-0 items-center gap-1.5">
          <GitForkIcon aria-hidden="true" className="size-3 shrink-0" />
          Mermaid
          <span aria-hidden="true" className="text-border">
            /
          </span>
          <span className="truncate">{type}</span>
        </span>
        <span
          className={cn(
            "flex items-center gap-1.5 [&_svg]:size-3",
            stale && "text-destructive",
          )}
        >
          {stale ? (
            <CircleAlertIcon aria-hidden="true" />
          ) : (
            <CheckIcon aria-hidden="true" className="text-success" />
          )}
          {stale
            ? "Can't draw source"
            : dirty
              ? "Draft not applied"
              : "Source synced"}
        </span>
      </footer>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this diagram?"
        description="The diagram and its source will be removed from the page. With a keyboard, Ctrl+Z brings it back."
        confirmLabel="Delete diagram"
        onConfirm={async () => {
          onDelete();
          return undefined;
        }}
      />
    </Tabs.Root>
  );
}
