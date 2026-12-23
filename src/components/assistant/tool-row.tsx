"use client";

import { getToolName, type UIMessage } from "ai";
import {
  ArchiveRestoreIcon,
  ArrowUpRightIcon,
  BellIcon,
  CheckIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CloudUploadIcon,
  FilePlusIcon,
  FileTextIcon,
  FolderInputIcon,
  GlobeIcon,
  HashIcon,
  type LucideIcon,
  PencilLineIcon,
  PinIcon,
  RotateCcwIcon,
  SearchIcon,
  Share2Icon,
  TagIcon,
  Trash2Icon,
  WrenchIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { IconTile, StatusPill } from "@/components/brand/primitives";
import { type Tone, toneSoft } from "@/components/brand/tone";
import { Button } from "@/components/ui/button";
import {
  CodeBlock,
  CodeBlockContent,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Spinner } from "@/components/ui/spinner";
import { BODY_EDIT_TOOLS } from "@/lib/assistant-tool-names";
import { cn } from "@/lib/utils";
import { useAssistant } from "./assistant-provider";

export type ToolPart = Extract<
  UIMessage["parts"][number],
  { toolCallId: string }
>;

function field(value: unknown, name: string): string | null {
  if (!value || typeof value !== "object") return null;
  const found = (value as Record<string, unknown>)[name];
  return typeof found === "string" ? found : null;
}

const quoted = (title: string | null) => (title ? `"${title}"` : "it");

function records(value: unknown, name: string): Record<string, unknown>[] {
  if (!value || typeof value !== "object") return [];
  const found = (value as Record<string, unknown>)[name];
  return Array.isArray(found)
    ? found.filter((item) => item && typeof item === "object")
    : [];
}

/** What a bulk call worked on; older chats saved one `title` instead. */
function itemsOf(output: unknown) {
  const items = records(output, "items");
  if (items.length) return items;
  return field(output, "title") ? [output as Record<string, unknown>] : [];
}

/** Titles a call is about, from its result once done, else its input. */
function titlesOf(input: unknown, output: unknown): string[] {
  const done = itemsOf(output).map((item) => field(item, "title") ?? "");
  if (done.length) return done;
  const titles =
    input && typeof input === "object" && "titles" in input
      ? (input as { titles: unknown }).titles
      : null;
  if (Array.isArray(titles)) {
    return titles.filter((t): t is string => typeof t === "string");
  }
  for (const list of ["notes", "docs", "reminders"]) {
    const asked = records(input, list).map((item) => field(item, "title"));
    if (asked.length) return asked.map((t) => t ?? "");
  }
  const one = field(input, "title");
  return one ? [one] : [];
}

/** `"Roadmap"` for one item, `3 notes` for several. */
function them(titles: string[], noun: string, prefix = false) {
  if (titles.length > 1) {
    return `${titles.length} ${noun.endsWith("y") ? `${noun.slice(0, -1)}ies` : `${noun}s`}`;
  }
  const one = quoted(titles[0] || null);
  return prefix ? `${noun} ${one}` : one;
}

/** A few of a batch's titles, for a confirmation. */
function listed(titles: string[]) {
  const shown = titles.slice(0, 3).map((t) => quoted(t || null));
  const more = titles.length - shown.length;
  return more > 0 ? `${shown.join(", ")} and ${more} more` : shown.join(", ");
}

/** Calls waiting for the user's OK in the last reply. */
export function pendingApprovals(messages: UIMessage[]) {
  const last = messages[messages.length - 1];
  if (last?.role !== "assistant") return [];
  return last.parts.filter(
    (part): part is ToolPart =>
      "toolCallId" in part &&
      part.state === "approval-requested" &&
      !part.approval.isAutomatic,
  );
}

/** One line per tool call, e.g. `Read "Roadmap"`. */
function toolLabel(part: ToolPart, done: boolean): string {
  const name = getToolName(part);
  const output = "output" in part ? part.output : undefined;
  const input = "input" in part ? part.input : undefined;
  const title = field(output, "title") ?? field(input, "title");
  const titles = titlesOf(input, output);
  switch (name) {
    case "search_workspace": {
      const query = field(input, "query");
      return `${done ? "Searched" : "Searching"} for ${query ? `"${query}"` : "matches"}`;
    }
    case "list_docs":
      return done ? "Listed your docs" : "Listing your docs";
    case "list_notes":
      return done ? "Listed your notes" : "Listing your notes";
    case "list_pinned":
      return done ? "Listed your pinned pages" : "Listing your pinned pages";
    case "list_tags":
      return done ? "Listed your tags" : "Listing your tags";
    case "list_tagged": {
      const tag = field(input, "tag")?.replace(/^#/, "");
      return `${done ? "Found" : "Finding"} pages tagged ${tag ? `#${tag}` : ""}`.trim();
    }
    case "list_trash":
      return done ? "Checked Trash" : "Checking Trash";
    case "read_doc":
    case "read_note":
      return done && titles.length
        ? `Read ${them(titles, name === "read_doc" ? "doc" : "note")}`
        : "Reading";
    case "create_doc":
      return done ? `Created ${them(titles, "doc", true)}` : "Creating docs";
    case "create_note":
      return done ? `Created ${them(titles, "note", true)}` : "Creating notes";
    case "rename_doc":
    case "rename_note":
      return done ? `Renamed to ${quoted(title)}` : "Renaming";
    case "move_doc":
      return done ? `Moved ${them(titles, "doc")}` : "Moving docs";
    case "move_targets":
      return done
        ? `Checked where ${them(titles, "doc")} can go`
        : "Checking where docs can go";
    case "restore_doc":
    case "restore_note":
      return done
        ? `Restored ${them(titles, name === "restore_doc" ? "doc" : "note")}`
        : "Restoring from Trash";
    case "set_pinned": {
      const pinned =
        input && typeof input === "object" && "pinned" in input
          ? input.pinned === true
          : true;
      if (!done) return "Updating Pinned";
      return `${pinned ? "Pinned" : "Unpinned"} ${them(titles, "page")}`;
    }
    case "promote_note":
      return done
        ? `Added ${them(titles, "note")} to Docs`
        : "Adding notes to Docs";
    case "edit_doc":
    case "edit_note":
      return done ? `Edited ${quoted(title)}` : `Editing ${quoted(title)}`;
    case "trash_doc":
    case "trash_note": {
      const what = them(titles, name === "trash_doc" ? "doc" : "note");
      return done ? `Moved ${what} to Trash` : `Moving ${what} to Trash`;
    }
    case "create_reminder": {
      const items = itemsOf(output);
      const due = items.length === 1 ? field(items[0], "due") : null;
      return done
        ? `Added ${them(titles, "revision", true)}${due ? ` for ${due}` : ""}`
        : "Adding revisions";
    }
    case "list_reminders":
      return done ? "Checked your revisions" : "Checking your revisions";
    case "reminder_schedule":
      return done ? "Checked the schedule" : "Checking the schedule";
    case "reminder_calendar":
      return done ? "Checked the calendar" : "Checking the calendar";
    case "update_reminder": {
      const items = itemsOf(output);
      const due = items.length ? field(items[0], "due") : null;
      return done
        ? `Updated ${them(titles, "revision", true)}${due ? ` to ${due}` : ""}`
        : "Updating revisions";
    }
    case "complete_reminder": {
      const reopened =
        input && typeof input === "object" && "done" in input
          ? input.done === false
          : false;
      if (!done) return "Checking off revisions";
      return `${reopened ? "Reopened" : "Completed"} ${them(titles, "revision")}`;
    }
    case "delete_reminder":
      return done
        ? `Deleted ${them(titles, "revision", true)}`
        : "Deleting revisions";
    case "list_categories":
      return done ? "Checked your categories" : "Checking your categories";
    case "list_category_items":
    case "item_categories":
      return done ? "Looked up categories" : "Looking up categories";
    case "categorize_items":
      return done
        ? `Updated categories on ${them(titles, "item")}`
        : "Updating categories";
    case "create_categories":
      return done
        ? `Added ${them(titles, "category", true)}`
        : "Adding categories";
    case "update_categories":
      return done
        ? `Updated ${them(titles, "category", true)}`
        : "Updating categories";
    case "delete_categories":
      return done
        ? `Deleted ${them(titles, "category", true)}`
        : "Deleting categories";
    case "doc_sharing":
      return done
        ? `Checked who can open ${them(titles, "doc")}`
        : "Checking sharing";
    case "share_doc":
      return done
        ? `Changed sharing on ${them(titles, "doc", true)}`
        : "Changing sharing";
    case "copy_doc_to_team":
      return done
        ? `Copied ${them(titles, "doc", true)} to the team`
        : "Copying docs to the team";
    case "backup_status":
      return done ? "Checked your backups" : "Checking your backups";
    case "backup_now":
      return done ? "Started a backup to Google Drive" : "Starting a backup";
    case "restore_backup":
      return done ? "Started restoring a backup" : "Restoring a backup";
    case "delete_backups":
      return done
        ? `Deleted ${them(titles, "backup", true)}`
        : "Deleting backups";
    case "web_search": {
      const query = field(input, "query");
      return `${done ? "Searched the web" : "Searching the web"} for ${query ? `"${query}"` : "results"}`;
    }
    case "read_page": {
      const url = field(output, "url") ?? field(input, "url");
      let host = "a page";
      try {
        if (url) host = new URL(url).hostname.replace(/^www\./, "");
      } catch {}
      return done ? `Read ${host}` : `Reading ${host}`;
    }
    default:
      // A tool this list doesn't know: no raw identifier in the interface.
      return done ? "Ran a tool" : "Running a tool";
  }
}

function toolIcon(name: string): LucideIcon {
  if (
    name === "delete_reminder" ||
    name === "delete_categories" ||
    name === "delete_backups"
  ) {
    return Trash2Icon;
  }
  if (name.includes("categor")) return TagIcon;
  if (name === "doc_sharing" || name === "share_doc") return Share2Icon;
  if (name === "copy_doc_to_team") return FolderInputIcon;
  if (name.startsWith("backup_")) return CloudUploadIcon;
  if (name === "restore_backup") return ArchiveRestoreIcon;
  if (name.endsWith("_reminder") || name.endsWith("_reminders")) {
    return BellIcon;
  }
  if (name === "web_search" || name === "read_page") return GlobeIcon;
  if (name === "set_pinned" || name === "list_pinned") return PinIcon;
  if (name === "list_tags" || name === "list_tagged") return HashIcon;
  if (name.startsWith("restore_")) return RotateCcwIcon;
  if (name === "promote_note") return FolderInputIcon;
  if (name.startsWith("edit_")) return PencilLineIcon;
  if (name === "list_trash") return Trash2Icon;
  if (name.startsWith("search_")) return SearchIcon;
  if (name.startsWith("read_") || name.startsWith("list_")) return FileTextIcon;
  if (name.startsWith("create_")) return FilePlusIcon;
  if (name.startsWith("rename_")) return PencilLineIcon;
  if (name.startsWith("move_")) return FolderInputIcon;
  if (name.startsWith("trash_")) return Trash2Icon;
  return WrenchIcon;
}

type Line = {
  title: string;
  status?: "running" | "error" | "pending";
  /** What the icon's colour says: done, kept, stopped and so on. */
  tone: "running" | "done" | "error" | "stopped" | "kept";
  /** A short note after the title, e.g. "Stopped". */
  note?: string;
  error?: string;
  /** Items in a batch that didn't work, by id. */
  failures?: { id: string; error: string }[];
  /** An app page the call made or found. */
  href?: string;
};

const isBodyEdit = (name: string) =>
  (BODY_EDIT_TOOLS as readonly string[]).includes(name);

/** What an approved call is doing while it runs. */
function runningTitle(name: string, titles: string[]) {
  if (name === "delete_reminder") {
    return `Deleting ${them(titles, "revision", true)}`;
  }
  if (name === "delete_categories") {
    return `Deleting ${them(titles, "category", true)}`;
  }
  if (isBodyEdit(name)) return `Editing ${them(titles, "page")}`;
  if (name === "share_doc") {
    return `Changing sharing on ${them(titles, "doc", true)}`;
  }
  return `Moving ${them(titles, name === "trash_doc" ? "doc" : "note")} to Trash`;
}

/** A call that asked for an OK, once answered: running, or kept. */
function confirmLine(part: ToolPart): Line | null {
  const titles = titlesOf("input" in part ? part.input : undefined, null);
  const kept = `Kept ${titles.length > 1 ? `${titles.length} items` : quoted(titles[0] || null)}`;
  if (part.state === "approval-responded") {
    return part.approval.approved
      ? {
          title: runningTitle(getToolName(part), titles),
          status: "running",
          tone: "running",
        }
      : { title: kept, tone: "kept" };
  }
  if (part.state === "output-denied") {
    return { title: kept, tone: "kept" };
  }
  return null;
}

function toLine(part: ToolPart, settled: boolean): Line {
  const line = confirmLine(part);
  if (line) return line;
  const done = part.state === "output-available";
  const output = done ? part.output : undefined;
  const error =
    part.state === "output-error" ? part.errorText : field(output, "error");
  // App pages only: read_page's url is a web page, listed under Sources.
  // A batch links its page only when it touched one.
  const items = done ? itemsOf(output) : [];
  const found =
    done && !error
      ? (field(output, "url") ??
        (items.length === 1 ? field(items[0], "url") : null))
      : null;
  const title = toolLabel(part, done);
  if (error) return { title, status: "error", tone: "error", error };
  if (done) {
    const failed = records(output, "failed");
    return {
      title,
      tone: "done",
      note: failed.length ? `${failed.length} didn't work` : undefined,
      failures: failed.length
        ? failed.map((f) => ({
            id: field(f, "id") ?? "",
            error: field(f, "error") ?? "",
          }))
        : undefined,
      href: found?.startsWith("/app/") ? found : undefined,
    };
  }
  // A call still open once the reply has ended was cut off by Stop.
  return settled
    ? { title, status: "pending", tone: "stopped", note: "Stopped" }
    : { title, status: "running", tone: "running" };
}

/** The icon tile's colour for each state. */
const TONE_TILE: Record<Line["tone"], Tone> = {
  running: "violet",
  done: "success",
  error: "destructive",
  stopped: "warning",
  kept: "muted",
};

/** Where a call stands, at the end of its row. */
function LineStatus({ line }: { line: Line }) {
  switch (line.tone) {
    case "running":
      return (
        <StatusPill tone="violet" dot pulse>
          Running
        </StatusPill>
      );
    case "error":
      return (
        <StatusPill tone="destructive" icon={CircleAlertIcon}>
          Failed
        </StatusPill>
      );
    case "stopped":
      return <StatusPill tone="warning">{line.note ?? "Stopped"}</StatusPill>;
    case "kept":
      return <StatusPill tone="muted">Kept</StatusPill>;
    default:
      return line.note ? (
        <StatusPill tone="warning" icon={CircleAlertIcon}>
          {line.note}
        </StatusPill>
      ) : (
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-success/12 text-success">
          <CheckIcon className="size-3" aria-hidden="true" />
          <span className="sr-only">Done</span>
        </span>
      );
  }
}

/** A row's expanding panel, fading in and out. */
const PANEL =
  "min-w-0 overflow-hidden transition-opacity duration-(--motion-base) ease-out data-ending-style:opacity-0 data-ending-style:duration-(--motion-fast) data-starting-style:opacity-0";

function json(value: unknown) {
  if (value === undefined) return null;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function Payload({ label, value }: { label: string; value: unknown }) {
  const text = json(value);
  if (!text || text === "{}") return null;
  return (
    <CodeBlock size="sm">
      <CodeBlockHeader>
        <CodeBlockTitle>{label}</CodeBlockTitle>
      </CodeBlockHeader>
      <CodeBlockContent wrap className="max-h-48">
        {text}
      </CodeBlockContent>
    </CodeBlock>
  );
}

/** One tool call; opens to what it was given and what it returned. */
function ToolLine({ part, settled }: { part: ToolPart; settled: boolean }) {
  const line = toLine(part, settled);
  const Icon = toolIcon(getToolName(part));
  const input = "input" in part ? part.input : undefined;
  const output = part.state === "output-available" ? part.output : undefined;
  return (
    <Collapsible className="animate-rise">
      <CollapsibleTrigger className="group/tool flex min-h-12 w-full min-w-0 items-center gap-2.5 px-3 py-2 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset md:min-h-11">
        <span
          aria-hidden="true"
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-lg [&_svg]:size-3.5",
            toneSoft[TONE_TILE[line.tone]],
          )}
        >
          {line.tone === "running" ? <Spinner /> : <Icon />}
        </span>
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-sm font-semibold",
            line.tone === "kept" || line.tone === "stopped"
              ? "text-muted-foreground"
              : "text-foreground",
          )}
        >
          {line.title}
        </span>
        <LineStatus line={line} />
        <ChevronRightIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast) group-aria-expanded/tool:rotate-90"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className={PANEL}>
        <div className="flex min-w-0 flex-col gap-2 px-3 pt-1 pb-3 text-sm md:pl-12.5">
          {line.error || line.failures ? (
            <p
              role="alert"
              className="rounded-xl border border-destructive/30 px-3 py-2 whitespace-pre-wrap text-destructive"
            >
              {line.error}
              {line.failures?.map((failure, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
                <span key={index} className="block">
                  <span translate="no">{failure.id}</span>: {failure.error}
                </span>
              ))}
            </p>
          ) : null}
          {line.href ? (
            <Link
              href={line.href}
              className="inline-flex w-fit items-center gap-1 font-bold text-primary underline-offset-4 hover:underline"
            >
              Open {quoted(itemsOf(output)[0]?.title as string | null)}
              <ArrowUpRightIcon className="size-3.5" aria-hidden="true" />
            </Link>
          ) : null}
          <Payload label="Input" value={input} />
          <Payload label="Output" value={output} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** What a confirmed call asks, and its button. */
/** The changes a share_doc call asks for, in words. */
function shareDetail(input: unknown) {
  const changes: string[] = [];
  const added = records(input, "add");
  if (added.length) {
    changes.push(
      `Share with ${added
        .map(
          (p) =>
            `${field(p, "email") ?? "someone"} (${field(p, "role") === "edit" ? "can edit" : "can view"})`,
        )
        .join(", ")}.`,
    );
  }
  const removed =
    input && typeof input === "object" && "remove" in input
      ? (input as { remove: unknown }).remove
      : null;
  if (Array.isArray(removed) && removed.length) {
    changes.push(`Stop sharing with ${removed.join(", ")}.`);
  }
  const team = field(input, "teamAccess");
  if (team) {
    changes.push(
      team === "none"
        ? "Close it to the team."
        : `Let the team ${team === "edit" ? "edit" : "view"} it.`,
    );
  }
  const link =
    input && typeof input === "object" && "publicLink" in input
      ? (input as { publicLink: unknown }).publicLink
      : undefined;
  if (link === true) changes.push("Turn on a public link anyone can view.");
  if (link === false) changes.push("Turn off the public link.");
  return changes.join(" ");
}

function confirmCopy(
  name: string,
  input: unknown,
): {
  question: string;
  detail: string;
  action: string;
  /** What the "no" button says, when "Keep" doesn't fit. */
  cancel?: string;
} {
  if (name === "read_page") {
    return {
      question: "Open this web page?",
      detail: `The assistant put this address together itself, so check that it holds nothing private: ${field(input, "url") ?? ""}`,
      action: "Open page",
      cancel: "Don't open",
    };
  }
  if (name === "create_doc" || name === "create_note") {
    return {
      question: `Create this ${name === "create_doc" ? "doc" : "note"}?`,
      detail:
        "It has an image or embed from another website, which would be contacted whenever the page is opened.",
      action: "Create",
      cancel: "Don't create",
    };
  }
  const titles = titlesOf(input, null);
  const title = titles[0] || null;
  const many = titles.length > 1;
  if (isBodyEdit(name)) {
    const rewrite = field(input, "action") === "replace_all";
    return {
      question: rewrite
        ? `Rewrite all of ${quoted(title)}?`
        : `Edit ${quoted(title)}?`,
      detail: rewrite
        ? "Its whole body is replaced. It isn't open, so there's no undo."
        : "It isn't open, so the change saves straight away.",
      action: rewrite ? "Rewrite" : "Edit",
    };
  }
  if (name === "delete_reminder") {
    const scope = field(input, "scope");
    const reach =
      scope === "following"
        ? " This time and every later one in the series go."
        : scope === "all"
          ? " The whole series goes."
          : "";
    return {
      question: `Delete ${them(titles, "revision", true)}?`,
      detail: `${
        many
          ? `${listed(titles)} leave Revise and won't notify you.`
          : "It leaves Revise and won't notify you."
      }${reach}`,
      action: "Delete",
    };
  }
  if (name === "share_doc") {
    return {
      question: `Change who can open ${them(titles, "doc", true)}?`,
      detail: `${shareDetail(input)} Sub-docs follow ${many ? "their" : "its"} sharing.`,
      action: "Change sharing",
    };
  }
  if (name === "delete_backups") {
    return {
      question: `Delete ${them(titles, "backup", true)}?`,
      detail: `${
        many ? `${listed(titles)} go` : "It goes"
      } to the trash in your Google Drive, where Google keeps ${many ? "them" : "it"} for 30 days. Notes can't restore from the trash.`,
      action: "Delete",
    };
  }
  if (name === "restore_backup") {
    return {
      question: `Restore the backup from ${title ?? "Google Drive"}?`,
      detail:
        "Notes, docs, revisions and categories in it go back to how they were then, in or out of Trash. Anything made since stays. Your notes are backed up first, so you can undo this by restoring that backup.",
      action: "Restore",
    };
  }
  if (name === "delete_categories") {
    return {
      question: `Delete ${them(titles, "category", true)}?`,
      detail: `${
        many ? "Their" : "Its"
      } notes, docs and revisions stay; they just leave ${many ? "these categories" : "the category"}. There's no undo.`,
      action: "Delete",
    };
  }
  const kind = name === "trash_doc" ? "doc" : "note";
  const subDocs =
    kind === "doc"
      ? many
        ? "Their sub-docs go with them. "
        : "Its sub-docs go with it. "
      : "";
  return {
    question: `Move ${them(titles, kind, true)} to Trash?`,
    detail: many
      ? `${listed(titles)}. ${subDocs}You can restore them from Trash.`
      : `${subDocs}You can restore it from Trash.`,
    action: "Move to Trash",
  };
}

/** A trash or delete call asking for the user's OK before it runs. */
function Approval({ part }: { part: ToolPart }) {
  const { chat } = useAssistant();
  if (part.state !== "approval-requested") return null;
  const { approval } = part;
  const input = "input" in part ? part.input : undefined;
  const name = getToolName(part);
  const copy = confirmCopy(name, input);
  const Icon = isBodyEdit(name)
    ? PencilLineIcon
    : name === "share_doc"
      ? Share2Icon
      : name === "restore_backup"
        ? ArchiveRestoreIcon
        : Trash2Icon;
  return (
    <section
      aria-label={copy.question}
      className="flex animate-rise flex-col gap-3 rounded-[9px] border border-destructive/40 bg-background p-3.5 shadow-card ring-4 ring-destructive/8"
    >
      <div className="flex min-w-0 gap-3">
        <IconTile icon={Icon} tone="destructive" size="sm" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <StatusPill tone="warning" dot pulse className="self-start">
            Needs your OK
          </StatusPill>
          <p className="line-clamp-2 text-[0.9375rem] font-bold">
            {copy.question}
          </p>
          <p className="text-sm wrap-anywhere text-muted-foreground">
            {copy.detail}
          </p>
        </div>
      </div>
      <div className="flex gap-2 sm:justify-end">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="max-sm:h-10 max-sm:flex-1"
          onClick={() =>
            chat.addToolApprovalResponse({
              id: approval.id,
              approved: false,
              reason: copy.cancel
                ? "The user said no."
                : "The user chose to keep it.",
            })
          }
        >
          {copy.cancel ?? "Keep"}
        </Button>
        <Button
          type="button"
          size="sm"
          className="bg-destructive text-background shadow-none hover:bg-destructive/90 hover:shadow-none focus-visible:ring-destructive/30 max-sm:h-10 max-sm:flex-1"
          onClick={() =>
            chat.addToolApprovalResponse({ id: approval.id, approved: true })
          }
        >
          <Icon data-icon="inline-start" />
          {copy.action}
        </Button>
      </div>
    </section>
  );
}

/** Runs this long fold under one task line, open while it works. */
const TASK_MIN = 3;

/** The rows' frame: white, hairline, divided. */
const FRAME =
  "flex min-w-0 flex-col divide-y overflow-hidden rounded-[9px] border bg-background";

/**
 * A run of tool calls in a reply, with trash confirmations inline.
 * `settled`: the reply has stopped streaming.
 */
export function ToolActivity({
  parts,
  settled = false,
}: {
  parts: ToolPart[];
  settled?: boolean;
}) {
  const asking = (part: ToolPart) =>
    part.state === "approval-requested" && !part.approval.isAutomatic;
  const calls = parts.filter((part) => !asking(part));
  const approvals = parts
    .filter(asking)
    .map((part) => <Approval key={part.toolCallId} part={part} />);
  const lines = calls.map((part) => (
    <ToolLine key={part.toolCallId} part={part} settled={settled} />
  ));
  if (calls.length < TASK_MIN) {
    return (
      <div className="flex min-w-0 flex-col gap-2">
        {lines.length ? <div className={FRAME}>{lines}</div> : null}
        {approvals}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <TaskGroup calls={calls} settled={settled}>
        {lines}
      </TaskGroup>
      {approvals}
    </div>
  );
}

/** A long run under one line: open while it works, folded once done. */
function TaskGroup({
  calls,
  settled,
  children,
}: {
  calls: ToolPart[];
  settled: boolean;
  children: React.ReactNode;
}) {
  const tones = calls.map((part) => toLine(part, settled).tone);
  const failed = tones.filter((tone) => tone === "error").length;
  const running = tones.includes("running");
  const [open, setOpen] = useState(running);
  // The finished task folds away when the work ends.
  const [wasRunning, setWasRunning] = useState(running);
  if (wasRunning !== running) {
    setWasRunning(running);
    setOpen(running);
  }
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className={cn(FRAME, "animate-rise")}
    >
      <CollapsibleTrigger className="group/tool flex min-h-12 w-full min-w-0 items-center gap-2.5 px-3 py-2 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset md:min-h-11">
        <span
          aria-hidden="true"
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-lg [&_svg]:size-3.5",
            toneSoft[running ? "violet" : failed ? "destructive" : "success"],
          )}
        >
          {running ? <Spinner /> : <WrenchIcon />}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-bold tabular-nums">
          {running
            ? `Working through ${calls.length} steps`
            : `Ran ${calls.length} tools`}
        </span>
        {running ? (
          <StatusPill tone="violet" dot pulse>
            {tones.filter((tone) => tone !== "running").length}/{calls.length}
          </StatusPill>
        ) : failed ? (
          <StatusPill tone="destructive" icon={CircleAlertIcon}>
            {failed} failed
          </StatusPill>
        ) : (
          <StatusPill tone="success" icon={CheckIcon}>
            Done
          </StatusPill>
        )}
        <ChevronRightIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast) group-aria-expanded/tool:rotate-90"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className={PANEL}>
        <div className="flex flex-col divide-y border-t">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}
