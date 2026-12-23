"use client";

import {
  BellIcon,
  CornerDownLeftIcon,
  PlusIcon,
  RepeatIcon,
  XIcon,
} from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { createReminder } from "@/app/app/v1/reminders/actions";
import { failureText, InlineError } from "@/components/app/inline-error";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useDateFormat } from "@/components/use-date-format";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import { describeRepeat } from "@/lib/reminder-repeat";
import { cn } from "@/lib/utils";
import { offerPush } from "./ensure-push";
import { browserTimeZone, formatDue, parseReminder } from "./parse";
import { useNow } from "./use-now";

/**
 * One line to add a reminder: "call mom tomorrow 5pm" becomes "call mom"
 * at 17:00 tomorrow, shown as a chip before saving. On the Reminders page and
 * in the Create sheet.
 */
export function QuickAdd({
  className,
  autoFocus = false,
  onAdded,
}: {
  className?: string;
  autoFocus?: boolean;
  /** After a save; the Create sheet closes. Otherwise the cursor stays for
   * the next one. */
  onAdded?: () => void;
}) {
  const f = useDateFormat();
  const finePointer = useFinePointer();
  const errorId = useId();
  const [text, setText] = useState("");
  const [dropDate, setDropDate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  // What's in the box now, read after an await.
  const latest = useRef("");
  const parsed = text.trim() ? parseReminder(text) : null;
  const due = dropDate ? null : (parsed?.dueAt ?? null);
  const repeat = due ? (parsed?.repeat ?? null) : null;
  const now = useNow();

  function submit() {
    if (!parsed) return;
    const title = dropDate ? text.trim() : parsed.title;
    const sent = text;
    setError(null);
    startTransition(async () => {
      try {
        await createReminder({
          title,
          dueAt: due?.toISOString() ?? null,
          remind: true,
          repeat,
          timeZone: browserTimeZone(),
        });
      } catch (error) {
        setError(failureText("Couldn't add the revision", error));
        input.current?.focus();
        return;
      }
      // Something typed while saving is the next reminder: keep it, and
      // keep the box open for it.
      const typedMore = latest.current !== sent;
      setText((current) => (current === sent ? "" : current));
      setDropDate(false);
      if (due) void offerPush();
      if (onAdded && !typedMore) onAdded();
      else input.current?.focus();
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className={cn(
        "hue-reminders flex flex-col gap-1.5 rounded-2xl border bg-card p-1.5 transition-[border-color,box-shadow] duration-(--motion-fast) focus-within:border-reminders/50 focus-within:shadow-card",
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-hue-soft text-hue"
        >
          {pending ? <Spinner /> : <PlusIcon className="size-5" />}
        </span>
        <label className="min-w-0 flex-1">
          <span className="sr-only">New revision</span>
          <input
            ref={input}
            value={text}
            onChange={(event) => {
              latest.current = event.target.value;
              setText(event.target.value);
              setDropDate(false);
            }}
            // biome-ignore lint/a11y/noAutofocus: the "New reminder" shortcut opens here to type
            autoFocus={autoFocus && finePointer}
            name="revision"
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            placeholder="Add a revision, like “water plants every 2 days 8am”…"
            enterKeyHint="done"
            className="h-10 w-full bg-transparent text-base font-medium outline-none placeholder:font-normal placeholder:text-muted-foreground sm:text-sm"
          />
        </label>
        {text.trim() ? (
          <Button
            type="submit"
            size="sm"
            disabled={pending}
            className="mr-0.5 animate-pop"
          >
            Add
            <CornerDownLeftIcon data-icon="inline-end" />
          </Button>
        ) : null}
      </div>
      {parsed && (parsed.dueAt || dropDate) && now ? (
        <div className="flex animate-fade items-center gap-2 pb-1 pl-12">
          {due ? (
            <span className="flex h-7 min-w-0 items-center gap-1.5 rounded-full bg-hue-soft pr-0.5 pl-2.5 text-xs font-bold text-hue">
              <BellIcon aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="shrink-0 tabular-nums">
                {formatDue(due, now, f)}
              </span>
              {repeat ? (
                <>
                  <RepeatIcon
                    aria-hidden="true"
                    className="ml-1 size-3.5 shrink-0"
                  />
                  <span className="truncate">{describeRepeat(repeat)}</span>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => setDropDate(true)}
                aria-label="Don't set a date"
                className="grid size-6 place-items-center rounded-full outline-none hover:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <XIcon className="size-3.5" />
              </button>
            </span>
          ) : (
            <span className="text-xs font-semibold text-muted-foreground">
              No date
            </span>
          )}
        </div>
      ) : null}
      <output className="sr-only">
        {parsed && due && now
          ? `Due ${formatDue(due, now, f)}${repeat ? `, ${describeRepeat(repeat)}` : ""}`
          : ""}
      </output>
      <div id={errorId}>
        <InlineError message={error} className="pb-1 pl-12" />
      </div>
    </form>
  );
}
