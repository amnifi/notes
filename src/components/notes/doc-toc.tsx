"use client";

import type { Node as PMNode } from "@tiptap/pm/model";
import { type Editor, useEditorState } from "@tiptap/react";
import {
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  ListTreeIcon,
  PanelRightCloseIcon,
} from "lucide-react";
import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import {
  scrollHost,
  scrollMax,
  scrollPosition,
  scrollToY,
  scrollView,
} from "./scroll-host";
import { headingText, parseSource } from "./source-mirror";

/** `index` is the heading's place among headings, which survives edits to
    the text around it, so it keys the collapsed branches. */
type Heading = { index: number; pos: number; level: number; text: string };
type Entry = Heading & { children: Entry[] };

/** Room left above a heading scrolled to, under the top bar and doc bar. */
const SCROLL_OFFSET = "calc(8rem + env(safe-area-inset-top))";
let offsetPx: number | null = null;

/** What the outline reads: the editor, or the Markdown source while open. */
type OutlineProps = {
  editor: Editor;
  /** Raw Markdown in the source view; null reads the editor. */
  source: string | null;
  /** The `SourceMirror` laid over the source textarea. */
  mirror: RefObject<HTMLElement | null>;
};

/** Finds the element a heading renders as, by its `pos`. */
type Locate = (pos: number) => Element | null;

/** Nested table of contents in the rail beside the paper, from `md` up. */
export function DocToc({
  onHide,
  ...props
}: OutlineProps & { onHide: () => void }) {
  const { headings, locate } = useOutline(props);
  const { active, pin, unpin } = useActiveHeading(locate, headings);
  const tree = useTree(headings);

  return (
    <nav aria-label="Table of contents" className="flex flex-col gap-3">
      <div className="flex min-h-7 items-center gap-0.5">
        <span className="me-auto text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
          On this page
        </span>
        {tree.branches.length > 0 ? (
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-7 text-muted-foreground"
            aria-label={tree.allCollapsed ? "Expand all" : "Collapse all"}
            title={tree.allCollapsed ? "Expand all" : "Collapse all"}
            onClick={tree.toggleAll}
          >
            {tree.allCollapsed ? (
              <ChevronsUpDownIcon />
            ) : (
              <ChevronsDownUpIcon />
            )}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-7 text-muted-foreground"
          aria-label="Hide outline"
          title="Hide outline"
          onClick={onHide}
        >
          <PanelRightCloseIcon />
        </Button>
      </div>
      {headings.length > 0 ? (
        <>
          <TocList
            entries={tree.entries}
            active={active}
            collapsed={tree.collapsed}
            onToggle={tree.toggle}
            onSelect={(pos) => {
              pin(pos);
              scrollToHeading(locate(pos));
            }}
          />
          <button
            type="button"
            onClick={() => {
              unpin();
              scrollToTop(locate(headings[0]?.pos ?? -1));
            }}
            className="flex w-fit items-center gap-1.5 rounded-full text-xs font-semibold text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <ArrowUpIcon aria-hidden="true" className="size-3.5" />
            Back to top
          </button>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          Headings you add show up here.
        </p>
      )}
    </nav>
  );
}

/** The same contents in a bottom drawer, for screens without the rail. */
export function DocTocSheet({
  className,
  open: controlledOpen,
  onOpenChange,
  ...props
}: OutlineProps & {
  className?: string;
  /** Optional control, so other buttons (the phone action bar) can open it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const { headings, locate } = useOutline(props);
  const { active, pin } = useActiveHeading(locate, headings);
  const tree = useTree(headings);
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = (next: boolean) => {
    setInnerOpen(next);
    onOpenChange?.(next);
  };
  // Scroll once the sheet is gone, so its scroll lock can't undo the jump.
  const target = useRef<number | null>(null);

  return (
    <Drawer
      showSwipeHandle
      open={open}
      onOpenChange={setOpen}
      onOpenChangeComplete={(isOpen) => {
        if (isOpen || target.current === null) return;
        pin(target.current);
        scrollToHeading(locate(target.current));
        target.current = null;
      }}
    >
      <DrawerTrigger
        render={
          <Button
            variant="ghost"
            size="icon-lg"
            className={cn("size-10 text-muted-foreground md:size-8", className)}
            aria-label="Table of contents"
            title="Table of contents"
          />
        }
      >
        <ListTreeIcon />
      </DrawerTrigger>
      <DrawerContent className="max-h-[80svh] rounded-t-3xl pb-safe">
        <DrawerHeader className="text-left">
          <DrawerTitle>Contents</DrawerTitle>
          <DrawerDescription className="sr-only">
            Jump to a heading in this doc.
          </DrawerDescription>
        </DrawerHeader>
        <nav
          aria-label="Table of contents"
          className="min-h-0 overflow-y-auto overscroll-contain px-2 pt-2 pb-4"
        >
          {headings.length > 0 ? (
            <TocList
              entries={tree.entries}
              active={active}
              collapsed={tree.collapsed}
              onToggle={tree.toggle}
              touch
              onSelect={(pos) => {
                target.current = pos;
                setOpen(false);
              }}
            />
          ) : (
            <p className="px-2 text-sm text-muted-foreground">
              Headings you add show up here.
            </p>
          )}
        </nav>
      </DrawerContent>
    </Drawer>
  );
}

/** Indent per nesting depth; deeper levels share the last step. */
const INDENT = ["pl-3", "pl-6", "pl-9", "pl-12"];
const TOUCH_INDENT = ["pl-4", "pl-8", "pl-12", "pl-16"];

/**
 * Headings on a single rail: depth shows as indent, the current heading as a
 * primary bar on the rail. Branches fold with a trailing chevron, and a
 * folded branch holding the active heading stands in for it.
 */
function TocList({
  entries,
  active,
  collapsed,
  touch = false,
  depth = 0,
  onToggle,
  onSelect,
}: {
  entries: Entry[];
  active: number | null;
  collapsed: ReadonlySet<number>;
  /** Taller rows for the phone sheet. */
  touch?: boolean;
  depth?: number;
  onToggle: (index: number) => void;
  onSelect: (pos: number) => void;
}) {
  const indent = (touch ? TOUCH_INDENT : INDENT)[Math.min(depth, 3)];
  return (
    <ul
      className={cn("flex flex-col", depth === 0 && "border-l border-border")}
    >
      {entries.map((entry) => {
        const branch = entry.children.length > 0;
        const open = branch && !collapsed.has(entry.index);
        const current =
          entry.pos === active ||
          (branch && !open && active !== null && holds(entry, active));
        return (
          <li key={entry.index} className="flex flex-col">
            <div
              className={cn(
                "group relative flex items-start text-muted-foreground transition-colors hover:text-foreground",
                depth === 0 && "text-foreground/80",
                current &&
                  "text-primary before:absolute before:inset-y-1 before:-left-px before:w-0.5 before:rounded-full before:bg-primary hover:text-primary",
              )}
            >
              <button
                type="button"
                aria-current={entry.pos === active ? "location" : undefined}
                title={entry.text}
                onClick={() => onSelect(entry.pos)}
                className={cn(
                  "min-w-0 flex-1 rounded-lg pr-1 text-left leading-snug break-words outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                  indent,
                  touch
                    ? "min-h-10 py-2.5 text-base"
                    : "py-1.5 text-[0.8125rem]",
                  current && "font-bold",
                )}
              >
                {/* Clamped inside the padding, so a third line can't show
                    through it. */}
                <span className="line-clamp-2">{entry.text}</span>
              </button>
              {branch ? (
                <button
                  type="button"
                  aria-expanded={open}
                  aria-label={`${open ? "Collapse" : "Expand"} ${entry.text}`}
                  onClick={() => onToggle(entry.index)}
                  className={cn(
                    "flex shrink-0 items-center justify-center rounded-full text-muted-foreground transition-opacity outline-none hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/40",
                    touch
                      ? "size-10"
                      : "mt-0.5 size-6 opacity-0 group-hover:opacity-100",
                    !open && "opacity-100",
                  )}
                >
                  <ChevronDownIcon
                    aria-hidden="true"
                    className={cn(
                      "size-3.5 transition-transform",
                      !open && "-rotate-90",
                    )}
                  />
                </button>
              ) : null}
            </div>
            {open ? (
              <TocList
                entries={entry.children}
                active={active}
                collapsed={collapsed}
                touch={touch}
                depth={depth + 1}
                onToggle={onToggle}
                onSelect={onSelect}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Whether `pos` is a heading somewhere under `entry`. */
function holds(entry: Entry, pos: number): boolean {
  return entry.children.some((child) => child.pos === pos || holds(child, pos));
}

/** The nested headings and which branches are closed; all start open. */
function useTree(headings: Heading[]) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<number>>(new Set());
  const entries = nest(headings);
  const branches: number[] = [];
  const walk = (list: Entry[]) => {
    for (const entry of list) {
      if (entry.children.length === 0) continue;
      branches.push(entry.index);
      walk(entry.children);
    }
  };
  walk(entries);
  const allCollapsed =
    branches.length > 0 && branches.every((index) => collapsed.has(index));

  return {
    entries,
    collapsed,
    branches,
    allCollapsed,
    toggle(index: number) {
      setCollapsed((prev) => {
        const next = new Set(prev);
        if (!next.delete(index)) next.add(index);
        return next;
      });
    },
    toggleAll() {
      setCollapsed(allCollapsed ? new Set() : new Set(branches));
    },
  };
}

/**
 * Headings and where they render. In the source view a heading's `pos` is its
 * line number in the Markdown, found in the mirror.
 */
function useOutline({ editor, source, mirror }: OutlineProps) {
  const fromEditor = useHeadings(editor);
  const fromSource = useMemo(
    () => (source === null ? null : sourceHeadings(source)),
    [source],
  );
  const locate: Locate = (pos) =>
    fromSource
      ? (mirror.current?.querySelector(`[data-line="${pos}"]`) ?? null)
      : editor.isDestroyed || pos < 0
        ? null
        : (editor.view.nodeDOM(pos) as Element | null);
  return { headings: fromSource ?? fromEditor, locate };
}

function sourceHeadings(source: string) {
  const headings: Heading[] = [];
  for (const [pos, line] of parseSource(source).entries()) {
    const text = line.heading === null ? "" : headingText(line.text);
    if (line.heading !== null && text) {
      headings.push({ index: headings.length, pos, level: line.heading, text });
    }
  }
  return headings;
}

/** Headings in the doc, in order, re-read only when one of them changes. */
function useHeadings(editor: Editor) {
  return useEditorState({
    editor,
    selector: ({ editor }) => (editor ? collect(editor.state.doc) : []),
    equalityFn: (a, b) =>
      !!b &&
      a.length === b.length &&
      a.every(
        (h, i) =>
          h.pos === b[i].pos && h.level === b[i].level && h.text === b[i].text,
      ),
  });
}

/**
 * The last heading scrolled past the top of the view; at the bottom of the
 * page, the last one in view, since those can never reach the top. `pin`
 * holds a picked heading until the reader scrolls on their own, so a jump
 * that can't land it at the top still marks it.
 */
function useActiveHeading(locate: Locate, headings: Heading[]) {
  const [active, setActive] = useState<number | null>(null);
  // The latest lookup, without re-subscribing on every render.
  const locateNow = useEffectEvent((pos: number) => locate(pos));
  const pinned = useRef(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      if (pinned.current) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const host = scrollHost(
          headings[0] ? locateNow(headings[0].pos) : null,
        );
        const view = scrollView(host);
        const limit = view.top + scrollOffset() + 8;
        const end = view.top + view.height;
        const bottom = scrollPosition(host) >= scrollMax(host) - 2;
        let current: number | null = null;
        for (const heading of headings) {
          const dom = locateNow(heading.pos);
          if (!dom) continue;
          const top = dom.getBoundingClientRect().top;
          if (top > (bottom ? end : limit)) break;
          current = heading.pos;
        }
        setActive(current);
      });
    };
    // The reader taking over the scroll releases a pinned heading.
    const release = () => {
      if (!pinned.current) return;
      pinned.current = false;
      update();
    };
    // Rotating a phone changes the safe area, and with it the offset.
    const resize = () => {
      offsetPx = null;
      update();
    };
    update();
    // Capture: a pane's scroll doesn't bubble up to the window.
    window.addEventListener("scroll", update, { passive: true, capture: true });
    window.addEventListener("resize", resize);
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("touchmove", release, { passive: true });
    window.addEventListener("keydown", release);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", resize);
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchmove", release);
      window.removeEventListener("keydown", release);
    };
  }, [headings]);

  return {
    active,
    pin(pos: number) {
      pinned.current = true;
      setActive(pos);
    },
    /** Hands the highlight back to the scroll position, before a jump. */
    unpin() {
      pinned.current = false;
    },
  };
}

function collect(doc: PMNode) {
  const headings: Heading[] = [];
  doc.forEach((node, pos) => {
    if (node.type.name !== "heading") return;
    const text = node.textContent.trim();
    if (text) {
      headings.push({
        index: headings.length,
        pos,
        level: node.attrs.level,
        text,
      });
    }
  });
  return headings;
}

/** Nests each heading under the closest higher-level one before it. */
function nest(headings: Heading[]) {
  const root: Entry[] = [];
  const stack: Entry[] = [];
  for (const heading of headings) {
    const entry: Entry = { ...heading, children: [] };
    while (stack.length > 0 && (stack.at(-1)?.level ?? 0) >= entry.level) {
      stack.pop();
    }
    (stack.at(-1)?.children ?? root).push(entry);
    stack.push(entry);
  }
  return root;
}

function scrollToHeading(dom: Element | null) {
  if (!dom) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const host = scrollHost(dom);
  const top =
    dom.getBoundingClientRect().top -
    scrollView(host).top +
    scrollPosition(host) -
    scrollOffset();
  scrollToY(host, top, reduce ? "auto" : "smooth");
}

function scrollToTop(dom: Element | null) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  scrollToY(scrollHost(dom), 0, reduce ? "auto" : "smooth");
}

/** `SCROLL_OFFSET` in px, resolved through a probe so `env()` is honoured. */
function scrollOffset() {
  if (offsetPx !== null) return offsetPx;
  const probe = document.createElement("div");
  probe.style.cssText = `position:fixed;visibility:hidden;top:${SCROLL_OFFSET}`;
  document.body.append(probe);
  offsetPx = probe.getBoundingClientRect().top;
  probe.remove();
  return offsetPx;
}
