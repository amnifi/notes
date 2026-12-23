"use client";

import { Command as CommandPrimitive } from "cmdk";
import { formatDistanceToNowStrict } from "date-fns";
import {
  CornerDownLeftIcon,
  FilesIcon,
  HistoryIcon,
  MoonIcon,
  NotebookPenIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SearchXIcon,
  SunIcon,
  XIcon,
} from "lucide-react";
import { unstable_rethrow, useRouter } from "next/navigation";
import {
  createContext,
  startTransition,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createRootDoc } from "@/app/app/docs/actions";
import {
  captureNote,
  createNote,
  createTitledNote,
} from "@/app/app/notes/actions";
import { searchAction } from "@/app/app/v1/actions";
import type { SearchResult } from "@/app/app/v1/search/data";
import { useInBrowser } from "@/components/ago";
import { Highlight } from "@/components/app/highlight";
import { displayTitle } from "@/components/app/item-list";
import { hueClass } from "@/components/app/nav-config";
import {
  type Recent,
  readRecent,
  rememberRecent,
} from "@/components/app/recent-picks";
import { useNavItems } from "@/components/app/use-nav";
import { useTheme } from "@/components/theme-toggle";
import { CommandDialog } from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useSession } from "@/lib/auth-client";
import { REVISE_ENABLED } from "@/lib/features";
import { cn } from "@/lib/utils";

type CommandMenuState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Opens the palette. */
  show: () => void;
};

const CommandMenuContext = createContext<CommandMenuState | null>(null);

export function useCommandMenu() {
  const context = useContext(CommandMenuContext);
  if (!context) {
    throw new Error("useCommandMenu must be used within CommandMenuProvider");
  }
  return context;
}

/** Holds the palette's open state so the top bar, sidebar and bottom nav can
 * all open it, and binds the app-wide keys: ⌘K / Ctrl+K (search), ⌘O /
 * Ctrl+O (jump to a page, Obsidian's quick switcher), ⌘⌥N / Ctrl+Alt+N (new
 * note), ⌘⌥D / Ctrl+Alt+D (new doc) and ⌘⌥T / Ctrl+Alt+T (Reminders, while
 * Revise is shown). Browsers keep Ctrl+N and Ctrl+T for themselves, hence
 * Alt. */
export function CommandMenuProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey) return;
      // `code`, not `key`: Alt changes the typed character on a Mac.
      const code = event.code;
      if (!event.altKey && code === "Comma") {
        // ⌘, opens Settings, as in any Mac app; not while typing.
        const target = event.target as HTMLElement | null;
        if (
          target?.isContentEditable ||
          target?.closest("input, textarea, select")
        )
          return;
        event.preventDefault();
        setOpen(false);
        router.push("/app/v1/settings");
      } else if (!event.altKey && (code === "KeyK" || code === "KeyO")) {
        event.preventDefault();
        setOpen((value) => (code === "KeyO" ? true : !value));
      } else if (event.altKey && code === "KeyN") {
        event.preventDefault();
        setOpen(false);
        startTransition(() => createNote());
      } else if (event.altKey && code === "KeyD") {
        event.preventDefault();
        setOpen(false);
        startTransition(() => createRootDoc());
      } else if (REVISE_ENABLED && event.altKey && code === "KeyT") {
        event.preventDefault();
        setOpen(false);
        router.push("/app/reminders");
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [router]);

  const value = useMemo(
    () => ({ open, setOpen, show: () => setOpen(true) }),
    [open],
  );

  return (
    <CommandMenuContext value={value}>
      {children}
      <CommandMenu />
    </CommandMenuContext>
  );
}

const FILTERS = [
  { value: "all", label: "All" },
  { value: "note", label: "Notes" },
  { value: "doc", label: "Docs" },
  { value: "shared", label: "Shared with me" },
  { value: "starred", label: "Pinned" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const rowClass =
  "group/row flex min-h-12 cursor-default items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-sm outline-none select-none data-selected:bg-primary/10 md:min-h-8 md:py-1.5 md:text-[0.8125rem]";
const groupClass =
  "px-1 pb-1 **:[[cmdk-group-heading]]:px-2.5 **:[[cmdk-group-heading]]:pt-3 **:[[cmdk-group-heading]]:pb-1.5 **:[[cmdk-group-heading]]:text-[11px] **:[[cmdk-group-heading]]:font-extrabold **:[[cmdk-group-heading]]:tracking-wide **:[[cmdk-group-heading]]:text-muted-foreground **:[[cmdk-group-heading]]:uppercase";
/** A calm monochrome icon slot (the `hue-*` beside it is ignored). */
const tileClass =
  "grid size-6 shrink-0 place-items-center text-muted-foreground [&_svg]:size-4 group-data-selected/row:text-foreground";

function EnterHint() {
  return (
    <Kbd className="hidden group-data-selected/row:sm:inline-flex">
      <CornerDownLeftIcon />
    </Kbd>
  );
}

function KindTile({ kind }: { kind: "note" | "doc" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(tileClass, kind === "note" ? "hue-notes" : "hue-docs")}
    >
      {kind === "note" ? <NotebookPenIcon /> : <FilesIcon />}
    </span>
  );
}

const NOTHING_FOUND: { q: string; hits: SearchResult[] } = { q: "", hits: [] };

function CommandMenu() {
  const router = useRouter();
  const { open, setOpen } = useCommandMenu();
  const { theme, setTheme } = useTheme();
  const navItems = useNavItems();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  // The last search that came back, and what it was for.
  const [found, setFound] = useState(NOTHING_FOUND);
  const [active, setActive] = useState("");
  const [recent, setRecent] = useState<Recent[]>([]);
  const userId = useSession().data?.user.id;

  // Recent picks, read fresh each time the palette opens, for whoever is
  // signed in now.
  useEffect(() => {
    if (open) setRecent(readRecent(userId));
  }, [open, userId]);

  // Look up notes and docs as the user types, once they pause.
  const q = query.trim();
  useEffect(() => {
    if (!q) return;
    let stale = false;
    const timer = window.setTimeout(async () => {
      const hits = await searchAction(q).catch(() => []);
      if (!stale) setFound({ q, hits });
    }, 200);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [q]);

  // Earlier hits stay up while the next search runs.
  if (!q && found !== NOTHING_FOUND) setFound(NOTHING_FOUND);
  const hits = found.hits;
  const searching = Boolean(q) && found.q !== q;
  const shown = useMemo(
    () =>
      hits.filter(
        (hit) =>
          filter === "all" ||
          (filter === "shared"
            ? hit.shared
            : filter === "starred"
              ? hit.starred
              : hit.kind === filter),
      ),
    [hits, filter],
  );
  const docs = shown.filter((hit) => hit.kind === "doc");
  const notes = shown.filter((hit) => hit.kind === "note");
  const recents =
    !q && (filter === "all" || filter === "note" || filter === "doc")
      ? recent.filter((r) => filter === "all" || r.kind === filter)
      : [];

  const needle = q.toLowerCase();
  const pages = navItems.filter(
    (item) => !needle || item.label.toLowerCase().includes(needle),
  );
  const themeLabel = `Switch to ${theme === "dark" ? "light" : "dark"} theme`;
  const showActions = filter === "all";
  const actionDefs = [
    ...(q ? [{ id: "create-q", label: `Create note “${q}”` }] : []),
    { id: "new-note", label: "New note" },
    { id: "new-doc", label: "New doc" },
    { id: "theme", label: themeLabel },
  ].filter(
    (a) =>
      !needle || a.id === "create-q" || a.label.toLowerCase().includes(needle),
  );

  const hitValue = (hit: SearchResult) => `hit:${hit.kind}:${hit.id}`;
  const recentValue = (r: Recent) => `recent:${r.kind}:${r.id}`;
  const order = [
    ...recents.map(recentValue),
    ...docs.map(hitValue),
    ...notes.map(hitValue),
    ...(showActions ? actionDefs.map((a) => `act:${a.id}`) : []),
    ...(filter === "all" ? pages.map((p) => `page:${p.href}`) : []),
  ];
  const orderKey = order.join("|");
  const [seenOrder, setSeenOrder] = useState("");
  // Only a changed list moves the highlight back to its first row.
  if (seenOrder !== orderKey) {
    setSeenOrder(orderKey);
    setActive(order[0] ?? "");
  }

  const activeHit = shown.find((hit) => hitValue(hit) === active);
  const noResults = Boolean(q) && !searching && shown.length === 0;

  function run(action: () => void) {
    setOpen(false);
    action();
  }
  const hrefOf = (item: { kind: "note" | "doc"; id: string }) =>
    `/app/${item.kind === "note" ? "notes" : "docs"}/${item.id}`;

  function openItem(item: Recent) {
    rememberRecent(userId, item);
    run(() => router.push(hrefOf(item)));
  }

  function hitRow(hit: SearchResult) {
    return (
      <CommandPrimitive.Item
        key={hitValue(hit)}
        value={hitValue(hit)}
        onSelect={() =>
          openItem({ kind: hit.kind, id: hit.id, title: hit.title })
        }
        className={rowClass}
      >
        <KindTile kind={hit.kind} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">
            <Highlight text={displayTitle(hit.title)} query={q} />
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {hit.snippet ? (
              <Highlight text={hit.snippet} query={q} />
            ) : hit.shared ? (
              "Shared with you"
            ) : hit.team ? (
              "Team doc"
            ) : (
              formatDistanceToNowStrict(hit.updatedAt, { addSuffix: true })
            )}
          </span>
        </span>
        {hit.starred ? (
          <PinIcon
            role="img"
            aria-label="Pinned"
            className="size-3.5 shrink-0 fill-notes/25 text-notes"
          />
        ) : null}
        <EnterHint />
      </CommandPrimitive.Item>
    );
  }

  const actionIcon = (id: string) =>
    id === "theme" ? (
      theme === "dark" ? (
        <SunIcon />
      ) : (
        <MoonIcon />
      )
    ) : id === "new-doc" ? (
      <FilesIcon />
    ) : (
      <PlusIcon />
    );

  function runAction(id: string) {
    run(() => {
      if (id === "create-q") {
        const data = new FormData();
        data.set("text", q);
        data.set("kind", "note");
        startTransition(async () => {
          try {
            await captureNote(data);
          } catch (error) {
            unstable_rethrow(error);
            toast.failed("Couldn't save note", error);
            return;
          }
          toast.success("Note saved");
          router.push("/app/notes");
        });
      } else if (id === "new-note") startTransition(() => createNote());
      else if (id === "new-doc") startTransition(() => createRootDoc());
      else setTheme(theme === "dark" ? "light" : "dark");
    });
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery("");
          setFilter("all");
        }
      }}
      title="Search"
      description="Search notes and docs, jump to a page or run an action"
      className="top-3 h-[min(36rem,calc(100dvh-1.5rem))] gap-0 rounded-xl! p-0 shadow-float sm:top-20 sm:max-w-4xl lg:top-24"
    >
      <CommandPrimitive
        shouldFilter={false}
        loop
        value={active}
        onValueChange={setActive}
        onKeyDown={(event) => {
          // Shift+Enter opens a new note named after what was typed.
          if (event.key === "Enter" && event.shiftKey && q) {
            event.preventDefault();
            run(() => startTransition(() => createTitledNote(q)));
          }
        }}
        label="Search"
        className="flex size-full min-h-0 flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground"
      >
        <div className="flex h-15 shrink-0 items-center gap-3 border-b px-4 sm:h-16 sm:px-5">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
          >
            {searching ? (
              <Spinner className="size-4" />
            ) : (
              <SearchIcon className="size-4" />
            )}
          </span>
          <CommandPrimitive.Input
            value={query}
            onValueChange={setQuery}
            name="search"
            autoComplete="off"
            spellCheck={false}
            placeholder="Search notes, docs and actions…"
            className="min-w-0 flex-1 bg-transparent text-base font-semibold outline-none placeholder:font-medium placeholder:text-muted-foreground sm:text-lg"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 md:size-8"
            >
              <XIcon className="size-4" />
            </button>
          ) : null}
          <Kbd className="hidden sm:inline-flex">Esc</Kbd>
        </div>
        <fieldset
          aria-label="Filter results"
          className="m-0 flex min-w-0 shrink-0 gap-1.5 overflow-x-auto border-b px-4 py-2.5 sm:px-5"
        >
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={cn(
                "h-9 shrink-0 rounded-full border px-3.5 text-xs font-bold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40 md:h-8",
                filter === f.value
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </fieldset>
        <output className="sr-only">
          {q && !searching
            ? `${shown.length} ${shown.length === 1 ? "result" : "results"}`
            : ""}
        </output>
        <div className="flex min-h-0 flex-1">
          <CommandPrimitive.List className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-2 outline-none lg:max-w-[27.5rem] lg:border-r">
            {noResults ? (
              <div className="flex animate-fade flex-col items-center gap-1.5 px-4 pt-8 pb-4 text-center">
                <span className="grid size-11 place-items-center rounded-[9px] bg-muted text-muted-foreground">
                  <SearchXIcon className="size-5" />
                </span>
                <p className="mt-1 text-sm font-bold">
                  No matches for “{q.length > 32 ? `${q.slice(0, 31)}…` : q}”
                </p>
                <p className="max-w-64 text-xs text-balance text-muted-foreground">
                  Try fewer words or another filter. Shift+Enter makes a note
                  with this title.
                </p>
              </div>
            ) : null}
            {!order.length && !noResults ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {searching ? "Searching…" : "Nothing here yet."}
              </p>
            ) : null}
            {recents.length ? (
              <CommandPrimitive.Group heading="Recent" className={groupClass}>
                {recents.map((r) => (
                  <CommandPrimitive.Item
                    key={recentValue(r)}
                    value={recentValue(r)}
                    onSelect={() => openItem(r)}
                    className={rowClass}
                  >
                    <KindTile kind={r.kind} />
                    <span className="min-w-0 flex-1 truncate font-bold">
                      {displayTitle(r.title)}
                    </span>
                    <HistoryIcon
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-muted-foreground"
                    />
                    <EnterHint />
                  </CommandPrimitive.Item>
                ))}
              </CommandPrimitive.Group>
            ) : null}
            {docs.length ? (
              <CommandPrimitive.Group heading="Docs" className={groupClass}>
                {docs.map(hitRow)}
              </CommandPrimitive.Group>
            ) : null}
            {notes.length ? (
              <CommandPrimitive.Group heading="Notes" className={groupClass}>
                {notes.map(hitRow)}
              </CommandPrimitive.Group>
            ) : null}
            {showActions && actionDefs.length ? (
              <CommandPrimitive.Group heading="Actions" className={groupClass}>
                {actionDefs.map((a) => (
                  <CommandPrimitive.Item
                    key={a.id}
                    value={`act:${a.id}`}
                    onSelect={() => runAction(a.id)}
                    className={rowClass}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(tileClass, "hue-primary")}
                    >
                      {actionIcon(a.id)}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-bold">
                      {a.label}
                    </span>
                    {a.id === "new-note" ? (
                      <Shortcut keys={["⌥", "N"]} />
                    ) : a.id === "new-doc" ? (
                      <Shortcut keys={["⌥", "D"]} />
                    ) : null}
                    <EnterHint />
                  </CommandPrimitive.Item>
                ))}
              </CommandPrimitive.Group>
            ) : null}
            {filter === "all" && pages.length ? (
              <CommandPrimitive.Group heading="Go to" className={groupClass}>
                {pages.map((item) => (
                  <CommandPrimitive.Item
                    key={item.href}
                    value={`page:${item.href}`}
                    onSelect={() => run(() => router.push(item.href))}
                    className={rowClass}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(tileClass, hueClass[item.hue ?? "muted"])}
                    >
                      <item.icon />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-bold">
                      {item.label}
                    </span>
                    {item.href === "/app/reminders" ? (
                      <Shortcut keys={["⌥", "T"]} />
                    ) : null}
                    <EnterHint />
                  </CommandPrimitive.Item>
                ))}
              </CommandPrimitive.Group>
            ) : null}
          </CommandPrimitive.List>
          <aside
            aria-label="Preview"
            className="hidden min-w-0 flex-1 flex-col gap-4 overflow-hidden px-6 py-5 lg:flex"
          >
            {activeHit ? (
              <>
                <div
                  className={cn(
                    "flex items-center gap-3",
                    activeHit.kind === "note" ? "hue-notes" : "hue-docs",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-lg bg-sidebar text-muted-foreground ring-1 ring-border ring-inset [&_svg]:size-5"
                  >
                    {activeHit.kind === "note" ? (
                      <NotebookPenIcon />
                    ) : (
                      <FilesIcon />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-lg font-extrabold tracking-tight">
                      {displayTitle(activeHit.title)}
                    </p>
                    <p className="truncate text-xs text-muted-foreground tabular-nums">
                      {activeHit.kind === "note" ? "Note" : "Doc"}
                      {activeHit.shared ? " · Shared with you" : ""}
                      {activeHit.team ? " · Team" : ""}
                      {" · "}
                      {formatDistanceToNowStrict(activeHit.updatedAt, {
                        addSuffix: true,
                      })}
                    </p>
                  </div>
                </div>
                <p className="line-clamp-[12] border-l-2 pl-3 text-sm/relaxed whitespace-pre-line text-muted-foreground">
                  <Highlight text={activeHit.preview || "Empty."} query={q} />
                </p>
              </>
            ) : (
              <div className="m-auto flex max-w-60 flex-col items-center gap-3 text-center">
                <span className="grid size-10 place-items-center rounded-lg bg-sidebar text-muted-foreground ring-1 ring-border ring-inset">
                  <SearchIcon className="size-5" />
                </span>
                <p className="text-sm text-balance text-muted-foreground">
                  {q
                    ? "Move to a note or doc to preview it here."
                    : "Search titles and text across notes and docs, or jump straight to a page."}
                </p>
              </div>
            )}
          </aside>
        </div>
        <div className="hidden shrink-0 items-center gap-4 border-t px-5 py-2.5 text-xs font-medium text-muted-foreground sm:flex">
          <span className="flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            Navigate
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>↵</Kbd>
            Open
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>Esc</Kbd>
            Close
          </span>
          {q ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <Kbd>⇧</Kbd>
              <Kbd>↵</Kbd>
              <span className="truncate">
                New note “{q.length > 24 ? `${q.slice(0, 23)}…` : q}”
              </span>
            </span>
          ) : null}
          {q && !searching ? (
            <span className="ml-auto shrink-0 tabular-nums">
              {shown.length} {shown.length === 1 ? "result" : "results"}
            </span>
          ) : null}
        </div>
      </CommandPrimitive>
    </CommandDialog>
  );
}

/** A keyboard shortcut beside a palette row, from `md` up. */
function Shortcut({ keys }: { keys: string[] }) {
  return (
    <span className="hidden items-center gap-0.5 group-data-selected/row:hidden md:flex">
      <Kbd>{useModKey()}</Kbd>
      {keys.map((key) => (
        <Kbd key={key}>{key}</Kbd>
      ))}
    </span>
  );
}

const onApple = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** ⌘ on Apple devices, Ctrl elsewhere. */
function useModKey() {
  return useInBrowser() && onApple() ? "⌘" : "Ctrl";
}

/** The label of a ⌘ / Ctrl shortcut: "⌘K" on Apple devices, "Ctrl K" elsewhere. */
export function useShortcut(key: string) {
  return useInBrowser() && onApple() ? `⌘${key}` : `Ctrl ${key}`;
}

function useShortcutLabel() {
  return useShortcut("K");
}

/** Search field look-alike that opens the palette. `wide` shows the
 * placeholder text at every width, as the sidebar does; otherwise it is an
 * icon button on phones and grows from `sm` up. */
export function CommandMenuTrigger({
  wide = false,
  className,
}: {
  wide?: boolean;
  className?: string;
}) {
  const { setOpen } = useCommandMenu();
  const shortcut = useShortcutLabel();

  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label="Search"
      className={cn(
        "pressable flex h-10 items-center gap-2 rounded-full border bg-background text-sm font-medium text-muted-foreground transition-colors outline-none hover:border-primary/30 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 md:h-9",
        wide
          ? "w-full px-3.5"
          : "w-10 justify-center sm:w-56 sm:justify-start sm:px-3.5 md:w-64",
        className,
      )}
    >
      <SearchIcon className="size-4 shrink-0" />
      <span className={cn("flex-1 text-left", !wide && "hidden sm:block")}>
        Search…
      </span>
      <Kbd className={cn(!wide && "hidden sm:inline-flex")}>{shortcut}</Kbd>
    </button>
  );
}
