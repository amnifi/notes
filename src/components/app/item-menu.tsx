"use client";

import {
  ExternalLinkIcon,
  FileUpIcon,
  LinkIcon,
  PanelTopOpenIcon,
  PinIcon,
  PinOffIcon,
  Trash2Icon,
} from "lucide-react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { type ReactNode, useTransition } from "react";
import { restoreDoc, trashDoc } from "@/app/app/docs/actions";
import { deleteNote, promoteNote, restoreNote } from "@/app/app/notes/actions";
import { toggleStar } from "@/app/app/v1/actions";
import {
  type MenuAction,
  RowContextMenu,
  RowMenuButton,
} from "@/components/app/row-menu";
import type { SwipeAction } from "@/components/app/swipe-row";
import { trashWithTab } from "@/components/docs/doc-tabs-store";
import { toast } from "@/components/ui/toast";

type ItemMenuProps = {
  kind: "note" | "doc";
  id: string;
  href: string;
  /** Pinned or not; leave out where it isn't known to skip Pin. */
  starred?: boolean;
  /** Offer "Move to Trash" (items the viewer owns). */
  trashable?: boolean;
};

/**
 * What can be done to a note or doc from a list: open, pin, copy its link,
 * turn a note into a doc and (for items you own) move it to Trash.
 */
export function useItemActions({
  kind,
  id,
  href,
  starred,
  trashable = false,
}: ItemMenuProps): {
  actions: MenuAction[];
  swipe: { leading: SwipeAction[]; trailing: SwipeAction[] };
} {
  const router = useRouter();
  const [, startTransition] = useTransition();

  function star() {
    return toast.starred({
      kind,
      wasStarred: Boolean(starred),
      toggle: () => toggleStar(kind, id),
    });
  }

  async function promote() {
    // promoteNote redirects to the new doc; it only returns when it fails.
    try {
      await promoteNote(id);
    } catch (error) {
      unstable_rethrow(error);
      toast.failed("Couldn't add to Docs", error);
    }
  }

  function moveToTrash() {
    return toast.trashed({
      kind,
      trash: () =>
        kind === "note" ? deleteNote(id) : trashWithTab([id], trashDoc(id)),
      restore: () => (kind === "note" ? restoreNote(id) : restoreDoc(id)),
    });
  }

  const pin = {
    label: starred ? "Unpin" : "Pin",
    icon: starred ? <PinOffIcon /> : <PinIcon />,
    run: () => startTransition(() => star()),
  };
  const copyLink = {
    label: "Copy link",
    icon: <LinkIcon />,
    run: () => void toast.copied(`${location.origin}${href}`, "Link copied"),
  };
  const trash = {
    label: "Move to Trash",
    icon: <Trash2Icon />,
    run: () => startTransition(() => moveToTrash()),
  };

  const actions: MenuAction[] = [
    {
      label: "Open",
      icon: <ExternalLinkIcon />,
      run: () => router.push(href),
    },
    {
      label: "Open in new tab",
      icon: <PanelTopOpenIcon />,
      run: () => window.open(href, "_blank", "noopener"),
    },
  ];
  if (starred !== undefined) actions.push(pin);
  actions.push(copyLink);
  if (kind === "note") {
    actions.push({
      label: "Add to Docs",
      icon: <FileUpIcon />,
      run: () => startTransition(() => promote()),
    });
  }
  if (trashable) actions.push({ ...trash, destructive: true });

  // On touch screens: swipe right to pin, left to trash or copy the link.
  const swipe = {
    leading:
      starred !== undefined ? [{ ...pin, tone: "warning" as const }] : [],
    trailing: [
      ...(trashable
        ? [{ ...trash, label: "Trash", tone: "destructive" as const }]
        : []),
      { ...copyLink, label: "Link", tone: "info" as const },
    ],
  };
  return { actions, swipe };
}

/**
 * A list row for a note or doc: right-click (or long-press) and its ⋯ button
 * open the same menu, and on touch screens it swipes to pin or trash.
 * `children` is the row's link; `className` lays it out (match the open
 * menu with `in-data-popup-open:`).
 */
export function ItemRow({
  title,
  className,
  menuClassName,
  children,
  ...item
}: ItemMenuProps & {
  title: string;
  className?: string;
  menuClassName?: string;
  children: ReactNode;
}) {
  const { actions, swipe } = useItemActions(item);
  return (
    <RowContextMenu
      actions={actions}
      swipe={swipe}
      render={<li />}
      className={className}
    >
      {children}
      <RowMenuButton
        actions={actions}
        label={`Actions for ${title}`}
        className={menuClassName}
      />
    </RowContextMenu>
  );
}
