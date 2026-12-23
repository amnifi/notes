"use client";

import { CirclePlusIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCommandMenu, useShortcut } from "@/components/app/command-menu";
import { CreateSheet } from "@/components/app/create-sheet";
import {
  adminHome,
  hueClass,
  type NavItem,
  railItems,
  settingsHome,
  trashItem,
} from "@/components/app/nav-config";
import { OrgSwitcher } from "@/components/app/org-switcher";
import { useIsAdmin } from "@/components/app/use-nav";
import { LogoMark } from "@/components/logo";
import { Kbd } from "@/components/ui/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { REVISE_ENABLED } from "@/lib/features";
import { cn } from "@/lib/utils";

/** A 40px icon button on the rail: a bare glyph, never inside a tile. */
const railButtonClass =
  "relative grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none transition-colors duration-(--motion-fast) hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 [&_svg]:size-5";

/** Shortcuts shown in a rail item's tooltip, by href. */
const railShortcuts: Partial<Record<string, string>> = {
  "/app/v1/assistant": "J",
  "/app/v1/settings": ",",
};

/**
 * The desktop icon rail, always on the far left. Top: the app logo (home),
 * the space switcher,
 * Search (⌘K) and New. Then the places you work in (Home, Notes, Docs, the
 * Assistant; Revise while it's shown): grey glyphs that take their section's
 * colour, with a thin bar on the left edge, on the current section. Foot:
 * Trash, Admin (admins only), Settings and the account. Every icon names
 * itself in a tooltip. Docs and Notes bring a second column beside it.
 */
export function AppRail({
  badges,
  userMenu,
}: {
  /** Little badges streamed in by the layout, by section href. */
  badges: Partial<Record<string, React.ReactNode>>;
  /** The account menu, `UserMenu variant="rail"`. */
  userMenu: React.ReactNode;
}) {
  const pathname = usePathname();
  const [creating, setCreating] = useState(false);
  const { setOpen: openSearch } = useCommandMenu();
  const admin = useIsAdmin();
  const searchShortcut = useShortcut("K");

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed inset-y-0 left-0 z-20 hidden w-(--rail-width) flex-col items-center gap-1 border-r bg-sidebar pt-[max(--spacing(3.5),env(safe-area-inset-top))] pb-[max(--spacing(3),env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] md:flex"
      >
        <Link
          href="/app"
          aria-label="Notes home"
          className="mb-3 grid shrink-0 place-items-center rounded-[9px] outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <LogoMark className="size-8" />
        </Link>
        <OrgSwitcher rail />
        <RailTip label="Search" shortcut={searchShortcut}>
          <button
            type="button"
            onClick={() => openSearch(true)}
            aria-label="Search"
            className={railButtonClass}
          >
            <SearchIcon aria-hidden="true" />
          </button>
        </RailTip>
        <RailTip
          label={
            REVISE_ENABLED ? "New note, doc or revision" : "New note or doc"
          }
        >
          <button
            type="button"
            onClick={() => setCreating(true)}
            aria-label="New"
            aria-haspopup="dialog"
            className={cn(railButtonClass, "text-primary hover:text-primary")}
          >
            <CirclePlusIcon aria-hidden="true" />
          </button>
        </RailTip>

        <div
          aria-hidden="true"
          className="my-1.5 h-px w-6 shrink-0 bg-border"
        />

        <div className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto overscroll-contain [scrollbar-width:none]">
          {railItems.map((item) => (
            <RailLink
              key={item.href}
              item={item}
              active={item.match(pathname)}
              badge={badges[item.href]}
            />
          ))}
        </div>

        <RailLink item={trashItem} active={trashItem.match(pathname)} small />
        {admin ? (
          <RailLink item={adminHome} active={adminHome.match(pathname)} small />
        ) : null}
        <RailLink
          item={settingsHome}
          active={settingsHome.match(pathname)}
          small
        />
        <div className="mt-1.5">{userMenu}</div>
      </nav>
      <CreateSheet open={creating} onOpenChange={setCreating} />
    </>
  );
}

function RailLink({
  item,
  active,
  badge,
  small = false,
}: {
  item: NavItem;
  active: boolean;
  badge?: React.ReactNode;
  /** The foot's utilities: a smaller glyph, no colour. */
  small?: boolean;
}) {
  const key = railShortcuts[item.href];
  const shortcut = useShortcut(key ?? "");
  return (
    <RailTip label={item.label} shortcut={key ? shortcut : undefined}>
      <Link
        href={item.href}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        className={cn(
          railButtonClass,
          hueClass[item.hue ?? "primary"],
          small && "[&_svg]:size-4.5",
          active &&
            (small
              ? "text-foreground"
              : "text-hue before:absolute before:top-2.5 before:-left-3 before:h-5 before:w-[3px] before:rounded-r-full before:bg-hue hover:text-hue"),
          !small && "hover:text-hue",
        )}
      >
        <item.icon aria-hidden="true" strokeWidth={active ? 2.2 : 1.9} />
        {badge}
      </Link>
    </RailTip>
  );
}

/** Names a rail icon (and its shortcut) to the right of it. */
function RailTip({
  label,
  shortcut,
  children,
}: {
  label: string;
  shortcut?: string;
  children: React.ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="right" sideOffset={8}>
        {label}
        {shortcut ? <Kbd>{shortcut}</Kbd> : null}
      </TooltipContent>
    </Tooltip>
  );
}
