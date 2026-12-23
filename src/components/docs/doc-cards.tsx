"use client";

import {
  ChevronRightIcon,
  FilePlusIcon,
  FileTextIcon,
  FolderIcon,
  FolderInputIcon,
  PlusIcon,
} from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { createDoc, type MovePlacement, moveDoc } from "@/app/app/docs/actions";
import {
  DragGhost,
  type DropHint,
  dropHintClass,
  useDocDrag,
} from "@/components/app/doc-drag";
import { useItemActions } from "@/components/app/item-menu";
import { RowMenuButton } from "@/components/app/row-menu";
import { CategoryChips } from "@/components/categories/category-picker";
import {
  MoveDocDialog,
  type MovingDoc,
} from "@/components/docs/move-doc-dialog";
import { toast } from "@/components/ui/toast";
import type { Category } from "@/lib/category";
import { cn } from "@/lib/utils";

export type DocCardItem = {
  id: string;
  title: string;
  /** Second line, e.g. "3 sub-docs · 2 days ago". */
  meta?: string;
  categories?: Category[];
  /** A folder groups docs and has no body. */
  folder?: boolean;
};

function displayTitle(title: string) {
  return !title || title === "untitled" ? "Untitled" : title;
}

async function move(
  id: string,
  target: string | null,
  placement: MovePlacement,
) {
  try {
    const moved = await moveDoc(id, target, placement);
    if (!moved.ok) {
      toast.error("Couldn't move that doc", { description: moved.error });
    }
  } catch (error) {
    unstable_rethrow(error);
    toast.failed("Couldn't move that doc", error);
  }
}

/**
 * Doc cards that can be dragged to reorder them or dropped onto each other to
 * nest, with a mouse or a long press, and moved anywhere with "Move to…" in
 * their ⋯ menu. `top` is the Docs page (list or grid, follows `AdaptiveView`);
 * `sub` is a doc's Sub-docs block, which also offers "Add sub-doc" under
 * `parentId` when `editable`.
 */
export function DocCardList({
  items,
  variant,
  editable = true,
  parentId,
}: {
  items: DocCardItem[];
  variant: "top" | "sub";
  editable?: boolean;
  parentId?: string;
}) {
  const [moving, setMoving] = useState<MovingDoc | null>(null);
  const drag = useDocDrag({
    onMove: (id, target, placement) => void move(id, target, placement),
  });

  return (
    <>
      <ul
        data-drop-scope=""
        className={
          variant === "top"
            ? "flex animate-rise flex-col divide-y divide-border border-y group-data-[view=grid]/view:grid group-data-[view=grid]/view:gap-x-2 group-data-[view=grid]/view:gap-y-4 group-data-[view=grid]/view:divide-y-0 group-data-[view=grid]/view:border-0 group-data-[view=grid]/view:grid-cols-2 sm:group-data-[view=grid]/view:grid-cols-3 lg:group-data-[view=grid]/view:grid-cols-4 xl:group-data-[view=grid]/view:grid-cols-5"
            : "flex flex-col divide-y divide-border border-y"
        }
      >
        {items.map((item) => (
          <DocCard
            key={item.id}
            item={item}
            variant={variant}
            editable={editable}
            dragging={drag.dragging?.id === item.id}
            hint={drag.hint?.id === item.id ? drag.hint : null}
            pressProps={
              editable
                ? drag.pressProps(item.id, displayTitle(item.title))
                : undefined
            }
            onMoveTo={() => setMoving({ id: item.id, title: item.title })}
          />
        ))}
        {variant === "sub" && editable && parentId ? (
          <li>
            <form action={createDoc.bind(null, parentId)}>
              <button
                type="submit"
                className="flex min-h-14 w-full items-center gap-3 px-1 py-2 text-left text-[0.9375rem] font-medium text-primary outline-none transition-colors hover:bg-primary/8 focus-visible:ring-3 focus-visible:ring-ring/40 md:min-h-10 md:px-2 md:text-sm"
              >
                <PlusIcon aria-hidden="true" className="size-4.5 shrink-0" />
                Add sub-doc
              </button>
            </form>
          </li>
        ) : null}
      </ul>
      <DragGhost drag={drag} />
      <MoveDocDialog doc={moving} onClose={() => setMoving(null)} />
    </>
  );
}

function DocCard({
  item,
  variant,
  editable,
  dragging,
  hint,
  pressProps,
  onMoveTo,
}: {
  item: DocCardItem;
  variant: "top" | "sub";
  editable: boolean;
  dragging: boolean;
  hint: DropHint;
  pressProps?: React.HTMLAttributes<HTMLElement>;
  onMoveTo: () => void;
}) {
  const [, startTransition] = useTransition();
  const href = `/app/docs/${item.id}`;
  const title = displayTitle(item.title);
  const { actions } = useItemActions({
    kind: "doc",
    id: item.id,
    href,
    trashable: editable,
  });
  if (editable) {
    // Before Copy link and the destructive Trash entry.
    const at = actions.findIndex((action) => action.label === "Copy link");
    actions.splice(
      at < 0 ? actions.length : at,
      0,
      {
        label: item.folder ? "New doc in folder" : "New sub-doc",
        icon: <FilePlusIcon />,
        run: () => startTransition(() => createDoc(item.id)),
      },
      { label: "Move to…", icon: <FolderInputIcon />, run: onMoveTo },
    );
  }

  return (
    <li
      data-drop-id={item.id}
      {...pressProps}
      className={cn(
        "group/card relative [-webkit-touch-callout:none]",
        dragging && "opacity-50",
        dropHintClass(hint),
      )}
    >
      {variant === "top" ? (
        <Link
          href={href}
          draggable={false}
          className={cn(
            "pressable group/doc flex min-h-16 items-center gap-3.5 py-2.5 pr-14 pl-1 outline-none transition-colors duration-(--motion-fast) ease-out hover:bg-sidebar-hover/60 focus-visible:ring-3 focus-visible:ring-ring/40 md:min-h-13 md:gap-3 md:py-2 md:pl-2 group-data-[view=grid]/view:flex-col group-data-[view=grid]/view:items-center group-data-[view=grid]/view:gap-2 group-data-[view=grid]/view:rounded-xl group-data-[view=grid]/view:px-2 group-data-[view=grid]/view:pt-4 group-data-[view=grid]/view:pb-3 group-data-[view=grid]/view:text-center",
            hint?.placement === "inside" && "bg-primary/10",
          )}
        >
          {item.folder ? (
            <FolderIcon
              aria-hidden="true"
              strokeWidth={1.5}
              className="size-5 shrink-0 fill-docs/15 text-docs group-data-[view=grid]/view:size-14"
            />
          ) : (
            <FileTextIcon
              aria-hidden="true"
              strokeWidth={1.5}
              className="size-5 shrink-0 text-docs group-data-[view=grid]/view:size-14"
            />
          )}
          <span className="min-w-0 flex-1 group-data-[view=grid]/view:w-full">
            <span className="block truncate text-base font-medium md:text-sm group-data-[view=grid]/view:line-clamp-2 group-data-[view=grid]/view:whitespace-normal">
              {title}
            </span>
            {item.meta ? (
              <span className="mt-0.5 block truncate text-[0.8125rem] text-muted-foreground group-data-[view=grid]/view:text-xs">
                {item.meta}
              </span>
            ) : null}
            {item.categories?.length ? (
              <CategoryChips
                categories={item.categories}
                size="sm"
                className="mt-1 group-data-[view=grid]/view:justify-center"
              />
            ) : null}
          </span>
          <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground/70 transition-transform duration-(--motion-base) group-hover/doc:translate-x-0.5 group-data-[view=grid]/view:hidden" />
        </Link>
      ) : (
        <Link
          href={href}
          draggable={false}
          className={cn(
            "flex min-h-14 items-center gap-3 py-2 pr-13 pl-1 text-[0.9375rem] font-medium outline-none transition-colors duration-(--motion-fast) hover:bg-sidebar-hover/60 focus-visible:ring-3 focus-visible:ring-ring/40 md:min-h-10 md:pl-2 md:text-sm",
            hint?.placement === "inside" && "bg-primary/10",
          )}
        >
          {item.folder ? (
            <FolderIcon
              aria-hidden="true"
              className="size-4.5 shrink-0 fill-docs/15 text-docs"
            />
          ) : (
            <FileTextIcon
              aria-hidden="true"
              className="size-4.5 shrink-0 text-docs"
            />
          )}
          <span className="truncate">{title}</span>
        </Link>
      )}
      <RowMenuButton
        actions={actions}
        label={`Actions for ${title}`}
        className={cn(
          "absolute right-2",
          variant === "top"
            ? "top-1/2 -translate-y-1/2 group-data-[view=grid]/view:top-2 group-data-[view=grid]/view:translate-y-0 group-data-[view=grid]/view:md:opacity-0 group-data-[view=grid]/view:md:group-hover/card:opacity-100 group-data-[view=grid]/view:md:focus-visible:opacity-100 group-data-[view=grid]/view:md:has-data-popup-open:opacity-100"
            : "top-1/2 -translate-y-1/2",
        )}
      />
    </li>
  );
}
