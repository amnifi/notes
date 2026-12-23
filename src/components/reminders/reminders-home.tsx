"use client";

import { format } from "date-fns";
import {
  BriefcaseBusinessIcon,
  CalendarDaysIcon,
  CheckIcon,
  CircleCheckIcon,
  FolderIcon,
  HeartIcon,
  InboxIcon,
  ListIcon,
  type LucideIcon,
  PencilIcon,
  PlusIcon,
  RepeatIcon,
  RotateCcwIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  deleteReminder,
  restoreReminder,
  setReminderDone,
} from "@/app/app/v1/reminders/actions";
import { failureText, InlineError } from "@/components/app/inline-error";
import { Illustration } from "@/components/brand/illustrations";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useDateFormat } from "@/components/use-date-format";
import type { Category } from "@/lib/category";
import type { DateFormat } from "@/lib/date-format";
import type { AvatarIconName } from "@/lib/reminder-avatar";
import { REMINDERS_ALL, UNCATEGORIZED } from "@/lib/reminder-repeat";
import type { ReminderRow, SeriesScope } from "@/lib/reminders";
import { cn } from "@/lib/utils";
import { LoadMore } from "./load-more";
import {
  MonthCalendar,
  MonthCalendarSkeleton,
  monthKey,
} from "./month-calendar";
import { formatDue, formatOverdue, seriesLabel } from "./parse";
import { AVATAR_ICONS, ReminderAvatar } from "./reminder-avatar";
import {
  ReminderPanel,
  type ReminderPanelState,
  reminderPageOf,
} from "./reminder-panel";
import { sectionsOf } from "./reminder-sections";
import { useNow } from "./use-now";

type Tab = "all" | "upcoming" | "completed";

/** `?tab=`; "upcoming", the default, has no param. */
function tabOf(value: string | null): Tab {
  return value === "all" || value === "completed" ? value : "upcoming";
}

/** Past this many cards, the ones off screen skip their layout and paint. */
const LONG_LIST = 50;
const longListCard =
  "-m-1 p-1 [contain-intrinsic-size:auto_11rem] [content-visibility:auto]";

/** A picked day, `?day=2026-11-22`; anything else is none. */
function dayOf(value: string | null) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** Open, overdue and due-today counts, as the header shows. */
function countsOf(rows: ReminderRow[], now: Date | null) {
  const sections = now ? sectionsOf(rows, now) : [];
  const inSection = (id: string) =>
    sections.find((section) => section.id === id)?.items.length ?? 0;
  return {
    open: rows.length,
    overdue: inSection("overdue"),
    today: inSection("today"),
  };
}

function plural(count: number) {
  return `${count} ${count === 1 ? "revision" : "revisions"}`;
}

/** Whether a row belongs to a view: several categories, or none at all. */
function inScope(row: ReminderRow, scope: string) {
  if (scope === REMINDERS_ALL) return true;
  if (scope === UNCATEGORIZED) return row.categories.length === 0;
  return row.categories.some((c) => c.id === scope);
}

/** Its chosen icon; until one is picked, the familiar names get a fitting one. */
function categoryIcon({ name, icon }: Category): LucideIcon {
  const chosen = AVATAR_ICONS[icon as AvatarIconName];
  if (chosen) return chosen;
  const key = name.trim().toLowerCase();
  if (key === "work") return BriefcaseBusinessIcon;
  if (key === "personal") return HeartIcon;
  return FolderIcon;
}

/**
 * The reminder-first Home and the Reminders page: a row of category chips
 * that filter in place, then the reminders. Home lists what's due and what's
 * coming; the Reminders page groups them by when they're due, with tabs. The
 * filter follows `?category=`, so Back and links work; all open reminders are
 * already here, so a pick shows at once and counts always agree.
 */
export function RemindersHome({
  open,
  done,
  doneMore,
  categories,
  home,
  calendar,
}: {
  /** Every open reminder; a series as its earliest open time. */
  open: ReminderRow[];
  /** The latest completed ones in the view. */
  done: ReminderRow[];
  doneMore: boolean;
  /** All the user's categories, empty ones too. */
  categories: Category[];
  /** Home lists Due and Upcoming; the Reminders page has tabs. */
  home: boolean;
  /** The month calendar instead: its month and every time around it. */
  calendar?: { month: string; rows: ReminderRow[] };
}) {
  const now = useNow();
  const f = useDateFormat();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [navigating, startNavigating] = useTransition();
  const [picked, pick] = useOptimistic(params.get("category") ?? REMINDERS_ALL);
  const tab = tabOf(params.get("tab"));
  const [panel, setPanel] = useState<ReminderPanelState | null>(null);
  // Rows checked off, reopened or deleted before the server answers.
  const [toggled, toggle] = useOptimistic(
    new Set<string>(),
    (current: Set<string>, id: string) => new Set(current).add(id),
  );
  const [, startTransition] = useTransition();
  const [failure, setFailure] = useState<CardFailure>(null);

  const scope =
    picked === UNCATEGORIZED || categories.some((c) => c.id === picked)
      ? picked
      : REMINDERS_ALL;
  const name =
    scope === REMINDERS_ALL
      ? "All revisions"
      : scope === UNCATEGORIZED
        ? "Uncategorized"
        : (categories.find((c) => c.id === scope)?.name ?? "Revise");

  const openRows = useMemo(
    () => open.filter((row) => !toggled.has(row.id)),
    [open, toggled],
  );
  const scoped = openRows.filter((row) => inScope(row, scope));
  const shownDone = done.filter((row) => !toggled.has(row.id));
  const counts = countsOf(scoped, now);

  // The app icon's "New revision" shortcut; ?add=revision from older links
  // starts one with spaced reviews. The param goes once it has opened the
  // panel, so Back doesn't open it again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the URL's params change.
  useEffect(() => {
    const add = params.get("add");
    if (add === "1") setPanel({ view: "new", categories: [] });
    else if (add === "revision") {
      setPanel({ view: "new", categories: [], revise: true });
    } else return;
    showView({});
  }, [params]);

  // The calendar's default month is the server's (UTC); the viewer's own
  // clock may be in another one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once the clock is known.
  useEffect(() => {
    if (!calendar || !now || params.get("month")) return;
    const local = monthKey(now);
    if (local !== calendar.month) navigate({ month: local }, true);
  }, [now]);

  function urlWith(changes: Record<string, string | null>) {
    const query = new URLSearchParams(params);
    query.delete("add");
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) query.delete(key);
      else query.set(key, value);
    }
    const search = query.toString();
    return search ? `${pathname}?${search}` : pathname;
  }

  /** Goes to these search params on this page, keeping the rest. */
  function navigate(changes: Record<string, string | null>, replace = false) {
    if (replace) router.replace(urlWith(changes), { scroll: false });
    else router.push(urlWith(changes), { scroll: false });
  }

  /** Same, for a view of what's already loaded (tab, day): nothing to fetch,
   * and Back needn't step through it. */
  function showView(changes: Record<string, string | null>) {
    window.history.replaceState(null, "", urlWith(changes));
  }

  function show(next: string) {
    if (next === scope) return;
    startNavigating(() => {
      pick(next);
      navigate({
        category: next === REMINDERS_ALL ? null : next,
        tab: null,
        day: null,
      });
    });
  }

  function setDone(row: ReminderRow, doneNow: boolean) {
    setPanel(null);
    setFailure(null);
    startTransition(async () => {
      toggle(row.id);
      try {
        await setReminderDone(row.id, doneNow);
      } catch (error) {
        setFailure({
          id: row.id,
          message: failureText("Couldn't update the revision", error),
        });
        return;
      }
      if (doneNow) {
        toast.undoable(`Completed “${row.title}”`, {
          onUndo: () =>
            void setReminderDone(row.id, false).catch((error) =>
              toast.failed("Couldn't undo", error),
            ),
        });
      } else toast.success("Revision reopened");
    });
  }

  function remove(row: ReminderRow, scope?: SeriesScope) {
    setFailure(null);
    startTransition(async () => {
      toggle(row.id);
      let undo: Awaited<ReturnType<typeof deleteReminder>>;
      try {
        undo = await deleteReminder(row.id, scope);
      } catch (error) {
        setFailure({
          id: row.id,
          message: failureText("Couldn't delete the revision", error),
        });
        return;
      }
      toast.undoable(
        scope === "all"
          ? "Series deleted"
          : scope === "following"
            ? "Revisions deleted"
            : "Revision deleted",
        {
          onUndo: () =>
            void (
              undo &&
              restoreReminder(undo).catch((error) =>
                toast.failed("Couldn't undo", error),
              )
            ),
        },
      );
    });
  }

  /** Where the calendar's "List" goes back to: Home if it was opened there. */
  const fromHome = home || params.get("from") === "home";
  const calendarQuery = new URLSearchParams();
  if (scope !== REMINDERS_ALL) calendarQuery.set("category", scope);
  if (!calendar && home) calendarQuery.set("from", "home");
  const listQuery = new URLSearchParams();
  if (scope !== REMINDERS_ALL) listQuery.set("category", scope);
  const withQuery = (path: string, query: URLSearchParams) =>
    query.size ? `${path}?${query}` : path;
  const newCategories = categories.filter((c) => c.id === scope);
  const editable = newCategories[0];
  const onOpen = (row: ReminderRow) => setPanel({ view: "actions", row });
  const onSchedule = (row: ReminderRow) => setPanel({ view: "schedule", row });
  const onToggle = (row: ReminderRow) => setDone(row, row.completedAt === null);
  const onNew = () => setPanel({ view: "new", categories: newCategories });

  return (
    <div className="hue-reminders flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex min-h-10 items-center justify-between gap-2">
          <p className="text-xs font-semibold text-muted-foreground tabular-nums">
            {now ? format(now, f.longDay) : null}
          </p>
          <Button
            variant="ghost"
            className="-mr-3 h-10 text-primary hover:text-primary"
            render={
              <Link
                href={
                  calendar
                    ? withQuery(fromHome ? "/app" : "/app/reminders", listQuery)
                    : withQuery("/app/reminders/calendar", calendarQuery)
                }
              />
            }
            nativeButton={false}
          >
            {calendar ? (
              <ListIcon data-icon="inline-start" />
            ) : (
              <CalendarDaysIcon data-icon="inline-start" />
            )}
            {calendar ? "List" : "Calendar"}
          </Button>
        </div>
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[0.625rem] font-extrabold tracking-wide text-muted-foreground uppercase">
              <CircleCheckIcon
                aria-hidden="true"
                className="size-3.5 text-hue"
              />
              Your day
            </p>
            <h1 className="mt-1 text-[1.75rem]/tight font-extrabold tracking-tight wrap-anywhere sm:text-[2.5rem]/tight">
              {name}
            </h1>
            <output className="mt-1.5 block text-sm text-muted-foreground tabular-nums">
              {plural(counts.open)}
              {now
                ? ` · ${counts.overdue} overdue · ${counts.today} today`
                : null}
            </output>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {editable ? (
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                aria-label={`Edit ${editable.name}`}
                onClick={() =>
                  setPanel({ view: "category", category: editable })
                }
              >
                <PencilIcon />
              </Button>
            ) : null}
            <Button type="button" size="lg" onClick={onNew}>
              <PlusIcon data-icon="inline-start" />
              <span className="sm:hidden">New</span>
              <span className="max-sm:hidden">New revision</span>
            </Button>
          </div>
        </header>
      </div>

      <CategoryChips
        categories={categories}
        rows={openRows}
        scope={scope}
        onPick={show}
        onNewCategory={() => setPanel({ view: "category" })}
      />

      <CardFailureContext value={failure}>
        {calendar ? (
          <MonthCalendar
            month={calendar.month}
            rows={calendar.rows.filter(
              (row) => inScope(row, scope) && !toggled.has(row.id),
            )}
            now={now}
            f={f}
            loading={navigating}
            day={dayOf(params.get("day"))}
            onDay={(day) => showView({ day })}
            onMonth={(month) =>
              startNavigating(() => navigate({ month, day: null }))
            }
            onNew={onNew}
            renderCard={(row, overdue) => (
              <ReminderCard
                row={row}
                now={now}
                f={f}
                overdue={overdue}
                onOpen={() => onOpen(row)}
                onSchedule={() => onSchedule(row)}
                onToggle={() => onToggle(row)}
              />
            )}
          />
        ) : home ? (
          <HomeLists
            rows={scoped}
            now={now}
            f={f}
            scopeName={name}
            onOpen={onOpen}
            onSchedule={onSchedule}
            onToggle={onToggle}
            onNew={onNew}
          />
        ) : (
          <Agenda
            rows={scoped}
            done={shownDone}
            doneMore={doneMore}
            doneLoading={navigating}
            tab={tab}
            onTab={(next) =>
              showView({ tab: next === "upcoming" ? null : next })
            }
            now={now}
            f={f}
            scopeName={name}
            onOpen={onOpen}
            onSchedule={onSchedule}
            onToggle={onToggle}
            onNew={onNew}
          />
        )}
      </CardFailureContext>

      <ReminderPanel
        state={panel}
        eyebrow={name}
        onChange={setPanel}
        onComplete={(row) => setDone(row, row.completedAt === null)}
        onDelete={remove}
        onCategoryDeleted={() => show(REMINDERS_ALL)}
      />
    </div>
  );
}

/**
 * All, each category (its icon in its colour) and Uncategorized as filter
 * chips, with New category at the end; scrolls sideways on phones.
 */
function CategoryChips({
  categories,
  rows,
  scope,
  onPick,
  onNewCategory,
}: {
  categories: Category[];
  rows: ReminderRow[];
  scope: string;
  onPick: (id: string) => void;
  onNewCategory: () => void;
}) {
  const list = useRef<HTMLElement>(null);
  // Keep the picked chip in view, e.g. when a link opens on a later one.
  useEffect(() => {
    list.current
      ?.querySelector<HTMLElement>(`[data-chip="${CSS.escape(scope)}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [scope]);
  const uncategorized = rows.filter((row) => row.categories.length === 0);
  const chips: {
    id: string;
    name: string;
    color: string | null;
    icon: LucideIcon | null;
    count: number;
  }[] = [
    {
      id: REMINDERS_ALL,
      name: "All",
      color: null,
      icon: null,
      count: rows.length,
    },
    ...categories.map((category) => ({
      id: category.id,
      name: category.name,
      color: category.color,
      icon: categoryIcon(category),
      count: rows.filter((row) => inScope(row, category.id)).length,
    })),
    ...(uncategorized.length > 0 || scope === UNCATEGORIZED
      ? [
          {
            id: UNCATEGORIZED,
            name: "Uncategorized",
            color: null,
            icon: InboxIcon,
            count: uncategorized.length,
          },
        ]
      : []),
  ];
  return (
    <nav
      ref={list}
      aria-label="Filter by category"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
    >
      {chips.map(({ id, name, color, icon: Icon, count }) => {
        const active = id === scope;
        return (
          <button
            key={id}
            type="button"
            data-chip={id}
            aria-pressed={active}
            onClick={() => onPick(id)}
            className={cn(
              "pressable flex h-10 max-w-56 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-bold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40",
              active
                ? "border-primary/30 bg-primary/10 text-primary"
                : "bg-background hover:bg-muted",
            )}
          >
            {Icon ? (
              <Icon
                aria-hidden="true"
                className={cn("size-4 shrink-0", !color && "text-hue")}
                style={color ? { color } : undefined}
              />
            ) : null}
            <span className="truncate">{name}</span>
            <span
              className={cn(
                "text-xs font-extrabold tabular-nums",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              {count}
            </span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onNewCategory}
        className="pressable flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-dashed border-primary/40 px-4 text-sm font-bold text-primary outline-none transition-colors hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <PlusIcon aria-hidden="true" className="size-4" />
        New category
      </button>
    </nav>
  );
}

/** Home's list: what's due now (overdue and today), then what's coming. */
function HomeLists({
  rows,
  now,
  f,
  scopeName,
  onOpen,
  onSchedule,
  onToggle,
  onNew,
}: {
  rows: ReminderRow[];
  now: Date | null;
  f: DateFormat;
  scopeName: string;
  onOpen: (row: ReminderRow) => void;
  onSchedule: (row: ReminderRow) => void;
  onToggle: (row: ReminderRow) => void;
  onNew: () => void;
}) {
  if (now === null) return <AgendaSkeleton />;
  const sections = sectionsOf(rows, now);
  const overdue = new Set(
    sections.find((section) => section.id === "overdue")?.items ?? [],
  );
  const due = sections
    .filter((section) => section.id === "overdue" || section.id === "today")
    .flatMap((section) => section.items);
  const upcoming = sections
    .filter((section) => section.id !== "overdue" && section.id !== "today")
    .flatMap((section) => section.items);
  const long = rows.length > LONG_LIST;
  const card = (row: ReminderRow) => (
    <motion.div
      key={row.id}
      layout="position"
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.16 } }}
      className={cn("min-w-0", long && longListCard)}
    >
      <ReminderCard
        row={row}
        now={now}
        f={f}
        overdue={overdue.has(row)}
        onOpen={() => onOpen(row)}
        onSchedule={() => onSchedule(row)}
        onToggle={() => onToggle(row)}
      />
    </motion.div>
  );
  if (rows.length === 0) {
    return (
      <div className="flex animate-rise flex-col items-center gap-3 rounded-3xl border border-dashed px-6 py-10 text-center">
        <Illustration kind="done" />
        <p className="text-lg font-extrabold tracking-tight">All clear</p>
        <p className="max-w-xs text-sm text-balance text-muted-foreground">
          {`No open revisions in ${scopeName}.`}
        </p>
        <Button type="button" size="lg" onClick={onNew}>
          <PlusIcon data-icon="inline-start" />
          New revision
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-7">
      <Group
        title="Due"
        hint="Overdue and due today"
        count={due.length}
        danger={overdue.size > 0}
        aside={format(now, f.longDay)}
      >
        {due.length > 0 ? (
          <AnimatePresence initial={false} mode="popLayout">
            {due.map(card)}
          </AnimatePresence>
        ) : (
          <p className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground lg:col-span-2">
            Nothing due today.
          </p>
        )}
      </Group>
      {upcoming.length > 0 ? (
        <Group
          title="Upcoming"
          count={upcoming.length}
          hint="Everything coming up later"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {upcoming.map(card)}
          </AnimatePresence>
        </Group>
      ) : null}
    </div>
  );
}

const GROUP_LABELS: Record<string, string> = { today: "Due today" };

function Agenda({
  rows,
  done,
  doneMore,
  doneLoading,
  tab,
  onTab,
  now,
  f,
  scopeName,
  onOpen,
  onSchedule,
  onToggle,
  onNew,
}: {
  rows: ReminderRow[];
  done: ReminderRow[];
  doneMore: boolean;
  doneLoading: boolean;
  tab: Tab;
  onTab: (tab: Tab) => void;
  now: Date | null;
  f: DateFormat;
  scopeName: string | null;
  onOpen: (row: ReminderRow) => void;
  onSchedule: (row: ReminderRow) => void;
  onToggle: (row: ReminderRow) => void;
  onNew: () => void;
}) {
  const showOpen = tab !== "completed";
  const showDone = tab !== "upcoming";
  const nothing =
    now !== null &&
    !doneLoading &&
    (showOpen ? rows.length : 0) + (showDone ? done.length : 0) === 0;
  const long = rows.length + done.length > LONG_LIST;
  const card = (row: ReminderRow, overdue = false) => (
    <motion.div
      key={row.id}
      layout="position"
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.16 } }}
      className={cn("min-w-0", long && longListCard)}
    >
      <ReminderCard
        row={row}
        now={now}
        f={f}
        overdue={overdue}
        onOpen={() => onOpen(row)}
        onSchedule={() => onSchedule(row)}
        onToggle={() => onToggle(row)}
      />
    </motion.div>
  );
  return (
    <div className="flex flex-col gap-7">
      <Tabs
        value={tab}
        onValueChange={(next) => onTab(next as Tab)}
        className="gap-7"
      >
        <TabsList className="grid h-13! w-full grid-cols-3 sm:inline-grid sm:w-fit">
          <TabsTrigger value="all" className="px-4">
            All
          </TabsTrigger>
          <TabsTrigger value="upcoming" className="gap-1.5 px-4">
            Upcoming
            {rows.length > 0 ? (
              <span className="text-xs font-extrabold text-hue tabular-nums">
                {rows.length}
              </span>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="completed" className="px-4">
            Completed
          </TabsTrigger>
        </TabsList>
        <TabsContent value={tab} className="text-base">
          {now === null ? (
            <AgendaSkeleton />
          ) : (
            <div className="flex flex-col gap-7">
              {showOpen
                ? sectionsOf(rows, now).map((section) => (
                    <Group
                      key={section.id}
                      title={GROUP_LABELS[section.id] ?? section.label}
                      count={section.items.length}
                      danger={section.id === "overdue"}
                      aside={
                        section.id === "today"
                          ? format(now, f.longDay)
                          : undefined
                      }
                    >
                      <AnimatePresence initial={false} mode="popLayout">
                        {section.items.map((row) =>
                          card(row, section.id === "overdue"),
                        )}
                      </AnimatePresence>
                    </Group>
                  ))
                : null}
              {showDone && doneLoading ? <AgendaSkeleton /> : null}
              {showDone && !doneLoading && done.length > 0 ? (
                <Group title="Completed" count={done.length}>
                  <AnimatePresence initial={false} mode="popLayout">
                    {done.map((row) => card(row))}
                  </AnimatePresence>
                </Group>
              ) : null}
              {showDone && doneMore && !doneLoading ? (
                <LoadMore key={done.length} param="done" />
              ) : null}
              {nothing ? (
                <div className="flex animate-rise flex-col items-center gap-3 rounded-3xl border border-dashed px-6 py-10 text-center">
                  <Illustration
                    kind={tab === "completed" ? "reminders" : "done"}
                  />
                  <p className="text-lg font-extrabold tracking-tight">
                    {tab === "completed"
                      ? "Nothing completed yet"
                      : "All clear"}
                  </p>
                  <p className="max-w-xs text-sm text-balance text-muted-foreground">
                    {tab === "completed"
                      ? "Completed revisions will appear here."
                      : `No open revisions in ${scopeName ?? "this category"}.`}
                  </p>
                  {tab === "completed" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => onTab("upcoming")}
                    >
                      See upcoming
                    </Button>
                  ) : (
                    <Button type="button" size="lg" onClick={onNew}>
                      <PlusIcon data-icon="inline-start" />
                      New revision
                    </Button>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Group({
  title,
  count,
  danger = false,
  aside,
  hint,
  children,
}: {
  title: string;
  count: number;
  danger?: boolean;
  aside?: string;
  /** A line under the title saying what the group holds. */
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <header className={cn("flex items-center gap-2", !hint && "mb-3")}>
        <h2
          className={cn(
            "text-base font-extrabold tracking-tight",
            danger && "text-destructive",
          )}
        >
          {title}
        </h2>
        <span className="rounded-full bg-muted px-2 py-0.5 text-[0.6875rem] font-bold text-muted-foreground tabular-nums">
          {count}
        </span>
        {aside ? (
          <p className="ml-auto truncate text-[0.6875rem] text-muted-foreground tabular-nums">
            {aside}
          </p>
        ) : null}
      </header>
      {hint ? (
        <p className="mt-0.5 mb-3 text-xs text-muted-foreground">{hint}</p>
      ) : null}
      <div className="grid gap-3 lg:grid-cols-2">{children}</div>
    </section>
  );
}

/** The last change to a revision that failed; its card says why. */
type CardFailure = { id: string; message: string } | null;
const CardFailureContext = createContext<CardFailure>(null);

function ReminderCard({
  row,
  now,
  f,
  overdue,
  onOpen,
  onSchedule,
  onToggle,
}: {
  row: ReminderRow;
  now: Date | null;
  f: DateFormat;
  overdue: boolean;
  onOpen: () => void;
  onSchedule: () => void;
  onToggle: () => void;
}) {
  const failure = useContext(CardFailureContext);
  const done = row.completedAt !== null;
  const progress = done ? null : row.progress;
  const page = reminderPageOf(row);
  const due = row.dueAt ? new Date(row.dueAt) : null;
  const dueText = done
    ? "Completed"
    : !due
      ? "No date"
      : now
        ? overdue
          ? `Overdue · ${formatOverdue(due, now, f)}`
          : formatDue(due, now, f)
        : "";
  const place = [
    row.categories.map((c) => c.name).join(", ") || "Uncategorized",
    page ? (page.title === "untitled" ? "Untitled" : page.title) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <article className="flex h-full min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 transition-colors hover:border-input">
      <div className="flex min-w-0 items-start gap-2">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open ${row.title}`}
          className="flex min-h-11 min-w-0 flex-1 items-start gap-3 rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <ReminderAvatar
            avatar={row.avatar}
            color={row.avatarColor}
            fallback={page?.Icon}
            className={cn(
              "size-11 rounded-2xl bg-hue-soft text-hue [&_svg]:size-5",
              done && "opacity-50",
            )}
          />
          <span className="flex min-w-0 flex-col gap-1 pt-0.5">
            <span
              className={cn(
                "text-[0.9375rem]/snug font-extrabold wrap-anywhere",
                done && "text-muted-foreground line-through",
              )}
            >
              {row.title}
              {progress ? (
                <span className="ml-1.5 inline-flex h-5 items-center rounded-full bg-hue-soft px-1.5 align-[0.0625rem] text-[0.6875rem] font-extrabold text-hue tabular-nums">
                  {progress.done}/{progress.total}
                </span>
              ) : null}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {place}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={onToggle}
          aria-label={`${done ? "Reopen" : "Complete"} ${row.title}`}
          className={cn(
            "pressable grid size-11 shrink-0 place-items-center rounded-xl border border-input text-primary outline-none hover:border-primary hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/40 [&_svg]:size-5",
            done && "border-transparent bg-secondary",
          )}
        >
          {done ? (
            <RotateCcwIcon aria-hidden="true" />
          ) : (
            <CheckIcon aria-hidden="true" />
          )}
        </button>
      </div>
      {row.notes ? (
        <p className="line-clamp-2 text-xs/relaxed wrap-anywhere text-muted-foreground">
          {row.notes}
        </p>
      ) : null}
      {progress ? (
        <div
          role="progressbar"
          aria-label={`${row.title} reviews`}
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.done}
          aria-valuetext={`${progress.done} of ${progress.total} reviews done`}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="size-full rounded-full bg-primary transition-transform duration-(--motion-base)"
            style={{
              transform: `translateX(${(progress.done / progress.total) * 100 - 100}%)`,
            }}
          />
        </div>
      ) : null}
      {failure?.id === row.id ? (
        <InlineError message={failure.message} className="text-xs" />
      ) : null}
      <footer className="mt-auto flex min-h-11 min-w-0 items-center justify-between gap-2">
        <span
          className={cn(
            "min-w-0 truncate rounded-full bg-muted px-2.5 py-1 text-[0.6875rem] font-bold text-muted-foreground tabular-nums",
            overdue && "bg-destructive/10 text-destructive",
          )}
        >
          {dueText}
        </span>
        <button
          type="button"
          onClick={onSchedule}
          aria-label={`Schedule for ${row.title}`}
          className="flex min-h-11 min-w-0 shrink items-center gap-1 rounded-lg text-[0.6875rem] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          {row.repeat ? (
            <RepeatIcon aria-hidden="true" className="size-3.5 shrink-0" />
          ) : (
            <CalendarDaysIcon
              aria-hidden="true"
              className="size-3.5 shrink-0"
            />
          )}
          <span className="truncate tabular-nums">
            {row.repeat && now ? seriesLabel(row, now, f) : "Schedule"}
          </span>
        </button>
      </footer>
    </article>
  );
}

function AgendaSkeleton() {
  return (
    <div className="grid gap-3 lg:grid-cols-2" aria-hidden="true">
      {["a", "b", "c", "d"].map((key) => (
        <Skeleton key={key} className="h-40 rounded-2xl" />
      ))}
    </div>
  );
}

/** Home and Reminders while the data streams in; chips, then cards. */
export function RemindersHomeSkeleton({
  calendar = false,
}: {
  /** Shaped like the month calendar instead of the lists. */
  calendar?: boolean;
} = {}) {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex flex-col gap-3">
        <div className="flex h-10 items-center justify-between">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-20" />
        </div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-9 w-44 sm:h-11" />
            <Skeleton className="h-4 w-48" />
          </div>
          <Skeleton className="h-11 w-24 rounded-full sm:w-40" />
        </div>
      </div>
      <div className="flex gap-2 overflow-hidden">
        <Skeleton className="h-10 w-20 shrink-0 rounded-full" />
        <Skeleton className="h-10 w-28 shrink-0 rounded-full" />
        <Skeleton className="h-10 w-24 shrink-0 rounded-full" />
        <Skeleton className="h-10 w-36 shrink-0 rounded-full" />
      </div>
      {calendar ? (
        <MonthCalendarSkeleton />
      ) : (
        <div>
          <Skeleton className="mb-3 h-5 w-24" />
          <AgendaSkeleton />
        </div>
      )}
    </div>
  );
}
