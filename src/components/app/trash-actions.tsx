"use client";

import { RotateCcwIcon, Trash2Icon } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { purgeDoc, restoreDoc } from "@/app/app/docs/actions";
import { purgeNote, restoreNote } from "@/app/app/notes/actions";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { failureText, InlineError } from "@/components/app/inline-error";
import { type MenuAction, RowContextMenu } from "@/components/app/row-menu";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";

/**
 * A row in Trash: `children` (icon and title), then Restore and Delete
 * forever, which right-click or long-press also offer.
 */
export function TrashRow({
  kind,
  id,
  title,
  nested,
  className,
  children,
}: {
  kind: "note" | "doc";
  id: string;
  title: string;
  nested: number;
  className?: string;
  children: ReactNode;
}) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function restore() {
    setError(null);
    try {
      const result = await (kind === "doc" ? restoreDoc(id) : restoreNote(id));
      if (result === false) {
        setError(`Couldn't restore. This ${kind} is no longer in Trash.`);
        return;
      }
      toast.success("Restored", { description: `"${title}" is back.` });
    } catch (error) {
      unstable_rethrow(error);
      setError(failureText("Couldn't restore", error));
    }
  }
  const actions: MenuAction[] = [
    {
      label: "Restore",
      icon: <RotateCcwIcon />,
      run: () => startTransition(() => restore()),
    },
    {
      label: "Delete forever",
      icon: <Trash2Icon />,
      destructive: true,
      run: () => setConfirm(true),
    },
  ];
  return (
    <>
      <RowContextMenu
        actions={actions}
        swipe={{
          leading: [
            {
              label: "Restore",
              icon: <RotateCcwIcon />,
              run: () => startTransition(() => restore()),
              tone: "success",
            },
          ],
          trailing: [
            {
              label: "Delete",
              icon: <Trash2Icon />,
              run: () => setConfirm(true),
              tone: "destructive",
            },
          ],
        }}
        render={<li />}
        className={className}
      >
        {children}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
          <InlineError
            message={error}
            className="max-w-40 basis-full text-right text-xs"
          />
          <Button
            variant="outline"
            size="sm"
            className="h-10 md:h-8"
            disabled={pending}
            onClick={() => startTransition(() => restore())}
          >
            {pending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RotateCcwIcon data-icon="inline-start" />
            )}
            Restore
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-10 text-destructive hover:bg-destructive/10 hover:text-destructive md:size-8"
            aria-label={`Delete ${title} forever`}
            onClick={() => setConfirm(true)}
          >
            <Trash2Icon />
          </Button>
        </div>
      </RowContextMenu>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete forever?"
        icon={Trash2Icon}
        description={`"${title}"${nested ? ` and its ${nested} sub-${nested === 1 ? "doc" : "docs"}` : ""} will be deleted for good. This can't be undone.`}
        confirmLabel="Delete forever"
        onConfirm={async () => {
          try {
            const result = await (kind === "doc"
              ? purgeDoc(id)
              : purgeNote(id));
            if (result === false) {
              return `Couldn't delete this ${kind}. It may already be gone.`;
            }
          } catch {
            return `Couldn't delete this ${kind}. Try again.`;
          }
          toast.success("Deleted forever", {
            description: `"${title}" is gone for good.`,
          });
          return undefined;
        }}
      />
    </>
  );
}

/** Deletes every item in Trash for good, after a confirmation. */
export function EmptyTrashButton({
  items,
}: {
  items: { kind: "note" | "doc"; id: string }[];
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <Button
        variant="destructive"
        className="h-10 md:h-9"
        onClick={() => setConfirm(true)}
      >
        <Trash2Icon data-icon="inline-start" />
        Empty trash
      </Button>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Empty trash?"
        icon={Trash2Icon}
        description={`${items.length} ${items.length === 1 ? "item" : "items"} will be deleted for good. This can't be undone.`}
        confirmLabel="Empty trash"
        onConfirm={async () => {
          emptyTrash(items);
          return undefined;
        }}
      />
    </>
  );
}

const plural = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

/** Purges every item one by one behind a progress toast; a partial failure
 * ends as a warning instead of a success. */
function emptyTrash(items: { kind: "note" | "doc"; id: string }[]) {
  const run = (async () => {
    let failed = 0;
    for (const item of items) {
      try {
        const result = await (item.kind === "doc"
          ? purgeDoc(item.id)
          : purgeNote(item.id));
        if (result === false) failed++;
      } catch {
        failed++;
      }
    }
    if (failed === items.length) throw new Error("Nothing was deleted.");
    return { deleted: items.length - failed, failed };
  })();
  // A promise toast can't turn into a warning, so on a partial failure it
  // stays loading until it's swapped for one.
  const settled = new Promise<number>((resolve, reject) => {
    run.then(({ deleted, failed }) => {
      if (!failed) resolve(deleted);
    }, reject);
  });
  const toastId = toast.promise(settled, {
    loading: "Emptying Trash…",
    success: (deleted) => `Deleted ${plural(deleted)}`,
    error: "Couldn't empty Trash",
    // Give both outcomes a description: without one the settled toast
    // keeps the loading phase's infinite duration.
    description: {
      success: "Trash is empty.",
      error: "Nothing was deleted. Try again.",
    },
  });
  run.then(
    ({ deleted, failed }) => {
      if (!failed) return;
      toast.dismiss(toastId);
      toast.warning(`Deleted ${deleted} of ${plural(items.length)}`, {
        description: `${plural(failed)} couldn't be deleted and ${failed === 1 ? "is" : "are"} still in Trash.`,
      });
    },
    () => {},
  );
}
