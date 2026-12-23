"use client";

import { format } from "date-fns";
import {
  FilePlusIcon,
  MoonIcon,
  NotebookPenIcon,
  SearchIcon,
  SparklesIcon,
  SunIcon,
  SunriseIcon,
} from "lucide-react";
import { createRootDoc } from "@/app/app/docs/actions";
import { createNote } from "@/app/app/notes/actions";
import { useCommandMenu, useShortcut } from "@/components/app/command-menu";
import { useAssistant } from "@/components/assistant/assistant-provider";
import { useNow } from "@/components/reminders/use-now";
import { cn } from "@/lib/utils";

function partOfDay(hour: number) {
  if (hour < 5 || hour >= 18) return "evening" as const;
  return hour < 12 ? ("morning" as const) : ("afternoon" as const);
}

const dayIcon = {
  morning: SunriseIcon,
  afternoon: SunIcon,
  evening: MoonIcon,
};

/**
 * Home's opening (airy): today's date, a greeting for the time of day in
 * the viewer's own clock, and quick actions as plain coloured links. The
 * clock is the browser's, so the server renders a neutral greeting.
 */
export function HomeGreeting({ name }: { name: string }) {
  const now = useNow();
  const part = now ? partOfDay(now.getHours()) : null;
  const Icon = part ? dayIcon[part] : SunIcon;
  const first = name.trim().split(/\s+/)[0] ?? "";

  return (
    <header className="flex animate-rise flex-col gap-1">
      <p className="h-5 text-[0.8125rem] font-medium text-muted-foreground">
        {now ? format(now, "EEEE, d MMMM") : null}
      </p>
      <h1 className="flex items-center gap-3 text-[1.75rem]/tight font-bold tracking-tight sm:text-[2rem]/tight">
        <Icon
          aria-hidden="true"
          strokeWidth={2.2}
          className={cn(
            "size-7 shrink-0",
            part === "evening" ? "text-primary" : "text-warning",
          )}
        />
        <span className="min-w-0">
          {part ? `Good ${part}` : "Welcome back"}
          {first ? `, ${first}` : ""}
        </span>
      </h1>
      <p className="text-[0.9375rem] text-muted-foreground">
        Pick up where you left off, or start something new.
      </p>
      <QuickActions />
    </header>
  );
}

const actionClass =
  "flex h-10 shrink-0 items-center gap-1.5 rounded-lg text-[0.9375rem] font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/40 md:h-8 md:text-sm [&>svg]:size-4.5";

function QuickActions() {
  const { setOpen: openSearch } = useCommandMenu();
  const { setOpen: openAssistant } = useAssistant();
  const search = useShortcut("K");
  const ask = useShortcut("J");

  return (
    <nav
      aria-label="Quick actions"
      className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1"
    >
      <form action={createNote} className="flex">
        <button type="submit" className={actionClass}>
          <NotebookPenIcon aria-hidden="true" className="text-notes" />
          New note
        </button>
      </form>
      <form action={createRootDoc} className="flex">
        <button type="submit" className={actionClass}>
          <FilePlusIcon aria-hidden="true" className="text-docs" />
          New doc
        </button>
      </form>
      <button
        type="button"
        onClick={() => openAssistant(true)}
        className={actionClass}
      >
        <SparklesIcon aria-hidden="true" className="text-assistant" />
        Ask
        <span className="hidden text-xs font-normal text-muted-foreground md:inline">
          {ask}
        </span>
      </button>
      <button
        type="button"
        onClick={() => openSearch(true)}
        className={actionClass}
      >
        <SearchIcon aria-hidden="true" className="text-muted-foreground" />
        Search
        <span className="hidden text-xs font-normal text-muted-foreground md:inline">
          {search}
        </span>
      </button>
    </nav>
  );
}
