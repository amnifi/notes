"use client";

import { FilesIcon } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  docMoveTargets,
  type MovePlacement,
  moveDoc,
  moveDocs,
} from "@/app/app/docs/actions";
import { failureText, InlineError } from "@/components/app/inline-error";
import { TreeDocIcon, TreeFolderIcon } from "@/components/app/tree-icons";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";

/** Picker rows stop indenting past this depth. */
const MAX_DEPTH = 5;

type Targets = Awaited<ReturnType<typeof docMoveTargets>>;
/**
 * One doc, or a tree selection: `ids` (in tree order, `id` first), each one's
 * current parent in `parents` (same order) and `title` like "3 items".
 */
export type MovingDoc = {
  id: string;
  title: string;
  ids?: string[];
  parents?: (string | null)[];
};

function displayTitle(title: string) {
  return !title || title === "untitled" ? "Untitled" : title;
}

/**
 * Moves a doc and its sub-docs under another doc, or to the top level, by
 * picking from a searchable tree of its space. The keyboard and
 * touch-friendly twin of dragging. Open it with a doc; closing clears it.
 */
export function MoveDocDialog({
  doc,
  onClose,
}: {
  doc: MovingDoc | null;
  onClose: () => void;
}) {
  return (
    <CommandDialog
      open={doc !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={doc?.ids && doc.ids.length > 1 ? "Move items" : "Move doc"}
      description={
        doc?.ids && doc.ids.length > 1
          ? "Pick where these items and everything inside them should go."
          : "Pick where this doc and its sub-docs should go."
      }
    >
      {doc ? <MovePicker key={doc.id} doc={doc} onDone={onClose} /> : null}
    </CommandDialog>
  );
}

/** Reads the tree when opened, so it always matches the server. */
async function loadTargets(id: string) {
  try {
    return await docMoveTargets(id);
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

function MovePicker({ doc, onDone }: { doc: MovingDoc; onDone: () => void }) {
  const [targets, setTargets] = useState<Targets | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let live = true;
    void loadTargets(doc.id).then((found) => {
      if (live) setTargets(found);
    });
    return () => {
      live = false;
    };
  }, [doc.id]);

  // Depth-first, so each doc sits under its parent.
  const rows = useMemo(() => {
    if (!targets) return [];
    // Nothing moving can take itself or its own contents as a target.
    const parentOf = new Map(targets.nodes.map((n) => [n.id, n.parentId]));
    const moving = new Set(doc.ids ?? [doc.id]);
    const insideMoving = (id: string) => {
      const seen = new Set<string>();
      for (let cur: string | null | undefined = id; cur && !seen.has(cur); ) {
        if (moving.has(cur)) return true;
        seen.add(cur);
        cur = parentOf.get(cur);
      }
      return false;
    };
    const nodes = targets.nodes.filter((node) => !insideMoving(node.id));
    const kids = new Map<string | null, typeof nodes>();
    const ids = new Set(nodes.map((node) => node.id));
    for (const node of nodes) {
      // A parent outside the list (the moving doc itself) can't be shown.
      const parent =
        node.parentId && ids.has(node.parentId) ? node.parentId : null;
      kids.set(parent, [...(kids.get(parent) ?? []), node]);
    }
    const out: {
      id: string;
      title: string;
      depth: number;
      path: string;
      folder: boolean;
    }[] = [];
    const walk = (parent: string | null, depth: number, path: string) => {
      for (const node of kids.get(parent) ?? []) {
        const title = displayTitle(node.title);
        out.push({ id: node.id, title, depth, path, folder: node.folder });
        walk(node.id, depth + 1, path ? `${path} / ${title}` : title);
      }
    };
    walk(null, 0, "");
    return out;
  }, [targets, doc]);

  // A place is "current" only when every item already sits there; with a
  // selection, a place that's current for some still moves the others.
  const many = Boolean(doc.ids && doc.ids.length > 1);
  const isCurrent = (place: string | null) =>
    many && doc.parents
      ? doc.parents.every((parent) => parent === place)
      : place === targets?.parentId;

  function pick(target: string | null, title: string) {
    const placement: MovePlacement = target ? "inside" : "root";
    setError(null);
    startTransition(async () => {
      try {
        if (doc.ids && doc.ids.length > 1) {
          const result = await moveDocs(doc.ids, target, placement);
          if (result.moved) {
            toast.success(
              `Moved ${result.moved} ${result.moved === 1 ? "item" : "items"} to ${title}`,
            );
          }
          if (!result.errors.length) {
            if (result.moved) onDone();
          } else {
            setError(
              failureText(
                result.moved ? "Some items didn't move" : "Couldn't move those",
                result.errors.join(" "),
              ),
            );
          }
          return;
        }
        const moved = await moveDoc(doc.id, target, placement);
        if (moved.ok) {
          toast.success(`Moved to ${title}`);
          onDone();
        } else {
          setError(failureText("Couldn't move that doc", moved.error));
        }
      } catch (error) {
        unstable_rethrow(error);
        setError(failureText("Couldn't move that doc", error));
      }
    });
  }

  if (targets === undefined) {
    return (
      <div className="flex flex-col gap-2 p-3" aria-busy="true">
        <Skeleton className="h-11 rounded-xl" />
        {["a", "b", "c"].map((key) => (
          <Skeleton key={key} className="h-9 rounded-lg" />
        ))}
      </div>
    );
  }

  if (!targets || (!targets.canReparent && !many)) {
    return (
      <p className="px-5 py-8 text-center text-sm text-muted-foreground">
        {targets
          ? "Only the doc's author can move it under another doc. You can still drag it to reorder it among its siblings."
          : "You can't move this doc."}
      </p>
    );
  }

  return (
    <Command loop label="Move doc">
      <CommandInput
        name="search"
        autoComplete="off"
        spellCheck={false}
        placeholder={`Move ${doc.ids && doc.ids.length > 1 ? doc.title : `“${displayTitle(doc.title)}”`} to…`}
        className="text-base md:text-sm"
      />
      <InlineError message={error} className="px-4 pt-2" />
      <CommandList className="max-h-[min(24rem,60svh)]">
        <CommandEmpty>No docs match.</CommandEmpty>
        <CommandGroup>
          <CommandItem
            value="__root Top level"
            disabled={pending || isCurrent(null)}
            onSelect={() => pick(null, "the top level")}
            className="min-h-11 md:min-h-9"
          >
            <FilesIcon className="text-docs" />
            <span className="font-semibold">Top level</span>
            {isCurrent(null) ? (
              <span className="ml-auto text-xs text-muted-foreground">
                Current
              </span>
            ) : null}
          </CommandItem>
          {rows.map((row) => {
            const current = isCurrent(row.id);
            return (
              <CommandItem
                key={row.id}
                value={`${row.id} ${row.path} ${row.title}`}
                disabled={pending || current}
                onSelect={() => pick(row.id, row.title)}
                className="min-h-11 md:min-h-9"
                style={{
                  paddingLeft: `${0.625 + Math.min(row.depth, MAX_DEPTH) * 1}rem`,
                }}
              >
                {row.folder ? <TreeFolderIcon /> : <TreeDocIcon />}
                <span className="min-w-0 flex-1 truncate">{row.title}</span>
                {current ? (
                  <span className="text-xs text-muted-foreground">Current</span>
                ) : null}
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
