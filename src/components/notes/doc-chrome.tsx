"use client";

import { format } from "date-fns";
import {
  CloudAlertIcon,
  CloudCheckIcon,
  CloudOffIcon,
  CloudUploadIcon,
  EyeIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { countWords } from "@/components/notes/doc-style";
import { useDateFormat } from "@/components/use-date-format";
import { cn } from "@/lib/utils";

export { countWords };

export type SaveStatus = "saved" | "unsaved" | "saving" | "error";

/** "12 min ago", computed after mount so server and client markup agree. */
export function useRelativeTime(iso: string | null | undefined) {
  const f = useDateFormat();
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!iso) return;
    const render = () => {
      const seconds = Math.max(
        0,
        (Date.now() - new Date(iso).getTime()) / 1000,
      );
      if (seconds < 60) return "just now";
      const minutes = Math.floor(seconds / 60);
      if (minutes < 60) return `${minutes} min ago`;
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return `${hours} h ago`;
      const days = Math.floor(hours / 24);
      if (days < 7) return `${days} d ago`;
      return format(new Date(iso), f.dayMonthYear);
    };
    setText(render());
    const timer = window.setInterval(() => setText(render()), 30_000);
    return () => window.clearInterval(timer);
  }, [iso, f]);
  return text;
}

/** True once the browser reports it is offline. */
export function useOffline() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  return offline;
}

/** What the save state says, wherever it shows. */
function saveView(status: SaveStatus, offline: boolean, readOnly: boolean) {
  if (readOnly) {
    return {
      label: "View only",
      detail: "View only",
      tone: "text-muted-foreground",
      icon: <EyeIcon />,
    };
  }
  if (status === "error") {
    return {
      label: "Couldn't save",
      detail: "Couldn't save",
      tone: "text-destructive",
      icon: <CloudAlertIcon />,
    };
  }
  if (offline) {
    return {
      label: "Offline",
      detail: "Offline — changes pending",
      tone: "text-warning",
      icon: <CloudOffIcon />,
    };
  }
  if (status === "saving" || status === "unsaved") {
    return {
      label: "Saving…",
      detail: "Saving…",
      tone: "text-muted-foreground",
      icon: <CloudUploadIcon />,
    };
  }
  return {
    label: "Saved",
    detail: "All changes saved",
    tone: "text-success",
    icon: <CloudCheckIcon />,
  };
}

/**
 * Saved / Saving… / Offline / Couldn't save. Icon-only on phones; a quiet
 * coloured dot and label on desktop. It changes colour and icon only, never
 * moves, so typing stays calm.
 */
export function SavePill({
  status,
  offline,
  readOnly,
}: {
  status: SaveStatus;
  offline: boolean;
  readOnly: boolean;
}) {
  const view = saveView(status, offline, readOnly);
  return (
    <output
      title={view.label}
      className={cn(
        "inline-flex h-7 shrink-0 items-center justify-center gap-1.5 text-xs font-bold transition-colors duration-(--motion-base) md:h-6 md:gap-1.5 md:text-[0.6875rem] md:font-medium [&_svg]:size-3.5",
        "w-7 sm:w-26 sm:justify-end md:w-auto",
        readOnly && "w-auto sm:w-auto",
        view.tone,
      )}
    >
      <span className="contents md:hidden">{view.icon}</span>
      {/* Desktop: a quiet status dot in the state's colour. */}
      <span
        aria-hidden="true"
        className="hidden size-1.5 shrink-0 rounded-full bg-current md:block"
      />
      <span
        className={cn(
          !readOnly && "sr-only sm:not-sr-only",
          view.tone !== "text-destructive" && "md:text-muted-foreground",
        )}
      >
        {view.label}
      </span>
    </output>
  );
}

/** The footer's save line, with a way to retry a failed save. */
export function SaveLine({
  status,
  offline,
  readOnly,
  onRetry,
}: {
  status: SaveStatus;
  offline: boolean;
  readOnly: boolean;
  onRetry: () => void;
}) {
  const view = saveView(status, offline, readOnly);
  return (
    <span
      className={cn(
        "flex min-h-10 min-w-0 items-center gap-1.5 transition-colors duration-(--motion-base) md:min-h-6 [&_svg]:size-3.5 [&_svg]:shrink-0",
        view.tone,
      )}
    >
      {view.icon}
      <span className="truncate">{view.detail}</span>
      {!readOnly && status === "error" ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-full px-2 py-1 font-bold text-primary outline-none hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          Retry
        </button>
      ) : null}
    </span>
  );
}

/** A remembered yes/no for this browser; starts at `initial` to match the server. */
export function useRememberedFlag(key: string, initial: boolean) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null) setValue(stored === "1");
    } catch {
      // Storage blocked: the default stands.
    }
  }, [key]);
  function set(next: boolean) {
    setValue(next);
    try {
      window.localStorage.setItem(key, next ? "1" : "0");
    } catch {
      // Storage blocked: it lasts until the page closes.
    }
  }
  return [value, set] as const;
}
