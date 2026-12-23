"use client";

import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCommandMenu } from "@/components/app/command-menu";
import { isNotePath } from "@/components/app/nav-config";
import { OrgSwitcher } from "@/components/app/org-switcher";
import { LogoMark } from "@/components/logo";

/**
 * The phone bar on top of every app page: the logo (home) and the space
 * switcher on the left (its initial, name and a chevron), then Search and the account menu
 * (Settings, Trash, theme, sign out). Pages name themselves below it.
 * Desktop has the rail instead, so this hides from `md` up. Its height is
 * `--header-height`, which sticky bars below it offset by. An open note has
 * no header above it; it draws its own bar.
 */
export function AppHeader({ userMenu }: { userMenu: React.ReactNode }) {
  const pathname = usePathname();
  const { setOpen: openSearch } = useCommandMenu();
  if (isNotePath(pathname)) return null;

  return (
    <header className="sticky top-0 z-30 flex h-(--header-height) shrink-0 items-center gap-1 bg-background pt-[env(safe-area-inset-top)] pr-[max(--spacing(3),env(safe-area-inset-right))] pl-[max(--spacing(2),env(safe-area-inset-left))] md:hidden">
      <Link
        href="/app"
        aria-label="Notes home"
        className="grid size-10 shrink-0 place-items-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <LogoMark className="size-7" />
      </Link>
      <div className="flex min-w-0 flex-1">
        <OrgSwitcher sidebar />
      </div>
      <button
        type="button"
        onClick={() => openSearch(true)}
        aria-label="Search"
        className="pressable grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/40 [&_svg]:size-5.5"
      >
        <SearchIcon aria-hidden="true" />
      </button>
      {userMenu}
    </header>
  );
}
