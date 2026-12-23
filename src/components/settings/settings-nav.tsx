"use client";

import { ChevronLeftIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  adminItems,
  type NavItem,
  settingsItems,
} from "@/components/app/nav-config";
import { sidebarRowClass } from "@/components/app/sidebar-styles";
import {
  ToolbarSeparator,
  toolbarButtonClass,
} from "@/components/app/window-toolbar";
import { lastAppPathOr } from "@/lib/last-app-path";
import { cn } from "@/lib/utils";

/** The one Settings area: General, Account, AI, Team and Backup. */
export function SettingsShell({ children }: { children: React.ReactNode }) {
  return (
    <SectionShell label="Settings" items={settingsItems}>
      {children}
    </SectionShell>
  );
}

/** The Admin area: Users, Server AI and Backups. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <SectionShell label="Admin" items={adminItems}>
      {children}
    </SectionShell>
  );
}

/**
 * A macOS System Settings window. Desktop: a Whisper sidebar listing the
 * area's pages (the current one in the accent), then the page under a 42px
 * toolbar with Back and the page's name. Phones: the area's name and a row
 * of tabs above the page, scrolling sideways.
 */
function SectionShell({
  label,
  items,
  children,
}: {
  label: string;
  items: NavItem[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const active = items.find((item) => item.match(pathname));

  return (
    <div className="flex w-full min-w-0 flex-1 flex-col md:min-h-svh md:flex-row">
      <aside
        aria-label={label}
        className="sticky top-0 hidden h-svh w-52 shrink-0 flex-col border-r bg-sidebar md:flex"
      >
        <div className="flex h-10.5 shrink-0 items-center px-3">
          <p className="text-[0.8125rem] font-semibold">{label}</p>
        </div>
        <nav className="flex flex-col gap-0.5 px-2 py-1">
          {items.map((item) => {
            const current = item.href === active?.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={current ? "page" : undefined}
                data-active={current ? "" : undefined}
                className={cn(
                  sidebarRowClass,
                  "flex items-center outline-none focus-visible:ring-2 focus-visible:ring-ring/40 [&>svg]:text-muted-foreground data-active:[&>svg]:text-primary",
                )}
              >
                <item.icon aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 hidden h-10.5 shrink-0 items-center gap-2 border-b bg-background px-3 md:flex">
          <BackButton />
          <ToolbarSeparator />
          <h2 className="truncate text-[0.8125rem] font-semibold">
            {active?.label ?? label}
          </h2>
        </div>
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 pt-6 pb-10 sm:px-6 md:max-w-3xl md:py-6">
          <div className="flex flex-col gap-3 md:hidden">
            <p className="text-sm font-semibold text-muted-foreground">
              {label}
            </p>
            <SectionTabs label={label} items={items} />
          </div>
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** Back to the page open before Settings (or Admin), however many of its
 * tabs were visited, or to Notes when it opened directly. */
function BackButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="Back"
      title="Back"
      onClick={() => router.push(lastAppPathOr("/app/notes"))}
      className={toolbarButtonClass}
    >
      <ChevronLeftIcon aria-hidden="true" />
    </button>
  );
}

/** Phones: a row of tabs above an area's pages; a fill slides to the
 * current tab and the row scrolls sideways. */
function SectionTabs({ label, items }: { label: string; items: NavItem[] }) {
  const pathname = usePathname();
  const activeHref = items.find((item) => item.match(pathname))?.href;

  return (
    <nav
      aria-label={label}
      className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0"
    >
      {items.map((item) => {
        const active = item.href === activeHref;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "pressable relative flex h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 text-sm whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/40 [&_svg]:size-4 [&_svg]:shrink-0",
              active
                ? "font-semibold text-primary-foreground"
                : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {active ? (
              <motion.span
                layoutId={`${label}-tab`}
                aria-hidden="true"
                className="absolute inset-0 z-0 rounded-lg bg-primary"
              />
            ) : null}
            <item.icon className="relative" />
            <span className="relative">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
