"use client";

import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { DocTile } from "@/components/app/doc-tile";
import { useItemActions } from "@/components/app/item-menu";
import { RowContextMenu, RowMenuButton } from "@/components/app/row-menu";
import { sidebarRowClass } from "@/components/app/sidebar-styles";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** A one-line message standing in for an empty list, row-height. */
export const emptyRowClass =
  "flex h-10 items-center px-2.5 text-sm text-muted-foreground md:h-7.5";

/** Square icon button on a section row: 40px on phones, compact from `md`. */
export const sectionButtonClass =
  "flex size-10 shrink-0 items-center justify-center rounded-[5px] text-muted-foreground outline-hidden hover:bg-sidebar-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring md:size-5.5 [&>svg]:size-4 md:[&>svg]:size-3.5";

/**
 * One section of the Docs column: a row linking to the section's
 * page, with a chevron that folds its second level away (a section without
 * children is a plain link, active on its whole subtree). With `heading`, the
 * entry is a quiet group label instead of a link (the Documents tree, whose
 * page the Workspace group already links). Icons stay monochrome.
 */
export function SidebarSection({
  label,
  href,
  icon: Icon,
  badge,
  actions,
  exact = false,
  defaultOpen = true,
  flush = false,
  heading = false,
  children,
}: {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: React.ReactNode;
  /** Active only on `href` itself, not its subtree (Home). */
  exact?: boolean;
  /** Whether the second level starts unfolded. */
  defaultOpen?: boolean;
  /** Second level runs full width, without the inset guide (the Docs tree
   * draws its own indent guides). */
  flush?: boolean;
  /** Buttons shown beside the chevron, e.g. "New doc". */
  actions?: React.ReactNode;
  /** A group label (with its fold chevron) instead of a link row. */
  heading?: boolean;
  children?: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(defaultOpen);
  const active =
    children || exact
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <SidebarGroup className="p-0 py-0.5">
      <SidebarMenu>
        <SidebarMenuItem className="flex items-center gap-0.5">
          {heading ? (
            <button
              type="button"
              onClick={() => children && setOpen(!open)}
              aria-expanded={children ? open : undefined}
              className="flex h-10 min-w-0 flex-1 items-center rounded-[5px] px-2.5 text-left text-[0.8125rem] font-bold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring md:h-7"
            >
              <span className="truncate">{label}</span>
            </button>
          ) : (
            <SidebarMenuButton
              isActive={active}
              tooltip={label}
              className={cn(sidebarRowClass, "flex-1")}
              render={
                <Link href={href} aria-current={active ? "page" : undefined} />
              }
            >
              <Icon />
              <span>{label}</span>
              {badge ? (
                <span className="ml-auto px-1 text-[0.6875rem] font-normal text-muted-foreground tabular-nums group-data-[collapsible=icon]:hidden">
                  {badge}
                </span>
              ) : null}
            </SidebarMenuButton>
          )}
          <span className="flex items-center group-data-[collapsible=icon]:hidden">
            {actions}
            {children ? (
              <button
                type="button"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                aria-label={`${open ? "Collapse" : "Expand"} ${label}`}
                title={open ? "Collapse" : "Expand"}
                className={sectionButtonClass}
              >
                <ChevronRightIcon
                  className={cn(
                    "transition-transform duration-(--motion-base) ease-out",
                    open && "rotate-90",
                  )}
                />
              </button>
            ) : null}
          </span>
        </SidebarMenuItem>
      </SidebarMenu>
      {children && open ? (
        <div
          className={cn(
            "mt-0.5 animate-rise [--motion-slow:240ms] group-data-[collapsible=icon]:hidden",
            !flush && "ml-3.5 border-l border-sidebar-border pl-1",
          )}
        >
          {children}
        </div>
      ) : null}
    </SidebarGroup>
  );
}

export type SidebarLink = { kind: "note" | "doc"; id: string; title: string };

function displayTitle(title: string) {
  return !title || title === "untitled" ? "Untitled" : title;
}

/**
 * The second level of Shared, Starred and Notes: one row per item, then a
 * "View all" row when the list was cut short.
 */
export function SidebarLinks({
  items,
  total,
  href,
  empty,
  starred,
}: {
  items: SidebarLink[];
  /** How many exist; more than `items.length` adds a "View all" row. */
  total: number;
  /** The section page "View all" opens. */
  href: string;
  empty: string;
  /** Every item is pinned (the Pinned section): the menu offers Unpin. */
  starred?: boolean;
}) {
  const pathname = usePathname();
  if (items.length === 0) {
    return <p className={emptyRowClass}>{empty}</p>;
  }

  return (
    <SidebarMenu className="gap-0.5">
      {items.map((item) => {
        const itemHref = `/app/${item.kind === "note" ? "notes" : "docs"}/${item.id}`;
        return (
          <SidebarLinkRow
            key={`${item.kind}:${item.id}`}
            item={item}
            href={itemHref}
            active={pathname === itemHref}
            starred={starred}
          />
        );
      })}
      {total > items.length ? (
        <SidebarMenuItem>
          <SidebarMenuButton
            className={cn(
              sidebarRowClass,
              "text-muted-foreground tabular-nums",
            )}
            render={<Link href={href} />}
          >
            View all {total}
          </SidebarMenuButton>
        </SidebarMenuItem>
      ) : null}
    </SidebarMenu>
  );
}

/** One item row; right-click or long-press opens its menu. */
function SidebarLinkRow({
  item,
  href,
  active,
  starred,
}: {
  item: SidebarLink;
  href: string;
  active: boolean;
  starred?: boolean;
}) {
  const { actions, swipe } = useItemActions({
    kind: item.kind,
    id: item.id,
    href,
    starred,
  });
  const title = displayTitle(item.title);
  return (
    <RowContextMenu
      actions={actions}
      swipe={swipe}
      render={<SidebarMenuItem />}
      className="flex items-center"
    >
      <SidebarMenuButton
        isActive={active}
        title={title}
        className={cn(sidebarRowClass, "min-w-0 flex-1")}
        render={<Link href={href} aria-current={active ? "page" : undefined} />}
      >
        <DocTile kind={item.kind} />
        <span className="truncate">{title}</span>
      </SidebarMenuButton>
      {/* Phones have no hover or right-click: the menu is always reachable. */}
      <RowMenuButton
        actions={actions}
        label={`Actions for ${title}`}
        className="md:hidden"
      />
    </RowContextMenu>
  );
}

export function SidebarLinksSkeleton() {
  return (
    <div className="flex flex-col gap-1">
      {["w-2/3", "w-1/2"].map((width) => (
        <div key={width} className="flex h-10 items-center gap-2 px-2 md:h-8">
          <Skeleton className="size-5 shrink-0 rounded-md" />
          <Skeleton className={cn("h-3.5", width)} />
        </div>
      ))}
    </div>
  );
}
