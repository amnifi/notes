"use client";

import { getToolName, isToolUIPart, type UIMessage } from "ai";
import {
  CheckIcon,
  CircleSlashIcon,
  PencilIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { Streamdown } from "streamdown";
import { IconTile, StatusPill } from "@/components/brand/primitives";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  type EditToolName,
  type EditToolOutput,
  isEditTool,
} from "@/lib/assistant-edit-tools";
import { inputLoadsOutside } from "@/lib/outside-content";
import { cn } from "@/lib/utils";
import { useAssistant } from "./assistant-provider";
import { safeMedia } from "./safe-media";

type ToolPart = Extract<UIMessage["parts"][number], { toolCallId: string }>;

/** Edit calls in the last reply still waiting for Accept or Reject. */
export function pendingEdits(messages: UIMessage[]) {
  const last = messages[messages.length - 1];
  if (last?.role !== "assistant") return [];
  return last.parts.filter(
    (part): part is ToolPart =>
      isToolUIPart(part) &&
      isEditTool(getToolName(part)) &&
      part.state === "input-available",
  );
}

function num(value: unknown, name: string) {
  const found =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)[name]
      : undefined;
  return typeof found === "number" ? found : null;
}

function text(value: unknown, name: string) {
  const found =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)[name]
      : undefined;
  return typeof found === "string" ? found : null;
}

function blockCount(input: unknown) {
  const from = num(input, "from");
  const to = num(input, "to");
  return from !== null && to !== null ? Math.abs(to - from) + 1 : 1;
}

/** What the edit does, in a few words. */
function editLabel(name: EditToolName, input: unknown) {
  switch (name) {
    case "replace_selection":
      return "Replace the selection";
    case "insert_at_cursor":
      return "Insert at the cursor";
    case "replace_blocks": {
      const count = blockCount(input);
      return count === 1 ? "Rewrite a block" : `Rewrite ${count} blocks`;
    }
    case "insert_blocks":
      return num(input, "after") === -1 ? "Add at the top" : "Add content";
    case "delete_blocks": {
      const count = blockCount(input);
      return count === 1 ? "Delete a block" : `Delete ${count} blocks`;
    }
    case "set_title": {
      const title = text(input, "title");
      return title ? `Rename to "${title}"` : "Rename";
    }
  }
}

const CLIP = 600;

/**
 * One edit the assistant made or proposes, with Accept/Reject or Undo.
 * `settled`: the reply is no longer streaming, so an edit still being
 * written was cut off by Stop or an error and won't arrive.
 */
export function EditCard({
  part,
  settled = false,
}: {
  part: ToolPart;
  settled?: boolean;
}) {
  const { edits } = useAssistant();
  const [undoError, setUndoError] = useState<string | null>(null);
  const name = getToolName(part) as EditToolName;
  const input = "input" in part ? part.input : undefined;
  const label = editLabel(name, input);

  if (part.state === "input-streaming") {
    return settled ? (
      <Row icon={<CircleSlashIcon className="size-3.5" />}>
        Edit stopped before it was finished
      </Row>
    ) : (
      <Row icon={<Spinner className="size-3.5" />}>Writing an edit…</Row>
    );
  }

  if (part.state === "input-available") {
    // Live mode applies it on arrival; this shows only for a moment.
    // One that would load something from another site waits even then.
    if (
      edits.mode === "live" &&
      !edits.status[part.toolCallId] &&
      !inputLoadsOutside(input)
    ) {
      return settled ? (
        <Row icon={<CircleSlashIcon className="size-3.5" />}>
          {label}: stopped, not applied
        </Row>
      ) : (
        <Row icon={<Spinner className="size-3.5" />}>{label}…</Row>
      );
    }
    const markdown = text(input, "markdown");
    const target = edits.target(name, input);
    return (
      <section
        aria-label={label}
        className="flex animate-rise flex-col gap-3 rounded-[9px] border border-primary/30 bg-background p-3.5 shadow-card"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile icon={PencilIcon} tone="violet" size="xs" />
          <p className="min-w-0 flex-1 truncate text-sm font-bold">{label}</p>
          <StatusPill tone="warning" dot pulse>
            Review
          </StatusPill>
        </div>
        {target ? (
          <p className="line-clamp-4 border-l-2 border-destructive/50 pl-3 text-sm text-muted-foreground line-through decoration-destructive/60">
            <span className="sr-only">Text removed: </span>
            {target.slice(0, CLIP)}
          </p>
        ) : null}
        {markdown ? (
          <div className="max-h-60 overflow-y-auto overscroll-contain border-l-2 border-success/60 pl-3 text-sm">
            <span className="sr-only">Text added: </span>
            <Streamdown
              mode="static"
              components={safeMedia}
              className="min-w-0"
            >
              {markdown}
            </Streamdown>
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            className="max-sm:h-10 max-sm:flex-1"
            onClick={() => edits.accept(part.toolCallId, name, input)}
          >
            <CheckIcon data-icon="inline-start" />
            Accept
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="max-sm:h-10 max-sm:flex-1"
            onClick={() => edits.reject(part.toolCallId, name)}
          >
            <XIcon data-icon="inline-start" />
            Reject
          </Button>
        </div>
      </section>
    );
  }

  if (part.state === "output-error") {
    return (
      <Row icon={<CircleSlashIcon className="size-3.5" />} tone="destructive">
        {label}: {part.errorText}
      </Row>
    );
  }

  if (part.state !== "output-available") return null;
  const output = part.output as EditToolOutput | undefined;
  if (!output?.applied) {
    return (
      <Row icon={<CircleSlashIcon className="size-3.5" />}>
        {label}: not applied
        {output && "reason" in output ? ` (${output.reason})` : ""}
      </Row>
    );
  }

  const status = edits.status[part.toolCallId];
  return (
    <Row
      icon={<CheckIcon className="size-3.5" />}
      tone={status === "reverted" ? undefined : "success"}
    >
      <span className={cn("min-w-0 flex-1", !undoError && "truncate")}>
        {status === "reverted" ? `${label}: undone` : label}
        {undoError ? (
          <span role="alert" className="font-normal text-destructive">
            {" "}
            ({undoError})
          </span>
        ) : null}
      </span>
      {status === "applied" && name !== "set_title" ? (
        <Button
          variant="ghost"
          size="xs"
          className="-my-1 max-md:h-10"
          onClick={() => {
            const result = edits.revert(part.toolCallId);
            setUndoError(result.applied ? null : result.reason);
          }}
        >
          <Undo2Icon data-icon="inline-start" />
          Undo
        </Button>
      ) : null}
    </Row>
  );
}

const ROW_TONE = {
  muted: "text-muted-foreground [&>[data-row-icon]]:bg-muted",
  success:
    "text-foreground [&>[data-row-icon]]:bg-success/12 [&>[data-row-icon]]:text-success",
  destructive:
    "text-destructive [&>[data-row-icon]]:bg-destructive/12 [&>[data-row-icon]]:text-destructive",
} as const;

function Row({
  icon,
  tone = "muted",
  children,
}: {
  icon: React.ReactNode;
  tone?: keyof typeof ROW_TONE;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-h-8 animate-rise items-center gap-2 text-sm font-semibold",
        ROW_TONE[tone],
      )}
    >
      <span
        data-row-icon=""
        className="grid size-6 shrink-0 place-items-center rounded-full"
        aria-hidden="true"
      >
        {icon}
      </span>
      {children}
    </div>
  );
}
