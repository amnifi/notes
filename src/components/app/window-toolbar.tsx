"use client";

import { PanelLeftIcon, PanelRightIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useShortcut } from "@/components/app/command-menu";
import { secondColumnOf } from "@/components/app/nav-config";
import { useAssistantAttention } from "@/components/assistant/assistant-panel";
import { useAssistant } from "@/components/assistant/assistant-provider";
import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

/** A compact 26px toolbar icon button (macOS window toolbar). */
export const toolbarButtonClass =
  "relative grid size-6.5 shrink-0 place-items-center rounded-[6px] text-muted-foreground outline-none transition-colors duration-(--motion-fast) hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 aria-pressed:bg-primary/10 aria-pressed:text-primary disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4";

/**
 * The 42px desktop window toolbar every page opens with: the sidebar toggle
 * and a title (or breadcrumbs) on the left, page actions and the Assistant
 * inspector toggle on the right. Phones keep their own top bar, so it shows
 * from `md` up only.
 */
export function WindowToolbar({
  leading,
  title,
  actions,
  inspector = true,
  showSidebarToggle = true,
  sticky = true,
  className,
}: {
  /** Anything left of the title, after the sidebar toggle. */
  leading?: React.ReactNode;
  /** The page or section name. */
  title?: React.ReactNode;
  actions?: React.ReactNode;
  /** Shows the Assistant inspector toggle at the right end. */
  inspector?: boolean;
  showSidebarToggle?: boolean;
  /** Sticks under `--header-height` while the page scrolls. */
  sticky?: boolean;
  className?: string;
}) {
  const hasColumn = useHasSecondColumn();
  return (
    <div
      data-window-toolbar=""
      className={cn(
        "z-30 hidden h-10.5 shrink-0 items-center gap-2 border-b border-border bg-background px-3 md:flex",
        sticky && "sticky top-(--header-height)",
        className,
      )}
    >
      {showSidebarToggle && hasColumn ? (
        <>
          <SidebarToggleButton />
          <ToolbarSeparator />
        </>
      ) : null}
      {leading}
      {title ? (
        // The page's own heading stays the h1.
        <p className="min-w-0 truncate text-[0.8125rem] font-semibold text-foreground">
          {title}
        </p>
      ) : null}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {actions}
        {inspector ? <InspectorToggleButton /> : null}
      </div>
    </div>
  );
}

/** A thin vertical divider between toolbar groups. */
export function ToolbarSeparator({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("h-3.5 w-px shrink-0 bg-border", className)}
    />
  );
}

/** Whether the page has a second column beside the rail (Docs, Notes). */
export function useHasSecondColumn() {
  return secondColumnOf(usePathname()) !== null;
}

/** Folds the second column (the Docs tree, the notes list) away and back
 * (⌘B). Pages without one don't show it. */
export function SidebarToggleButton({ className }: { className?: string }) {
  const { toggleSidebar, open } = useSidebar();
  const shortcut = useShortcut("B");
  if (!useHasSecondColumn()) return null;
  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-label={open ? "Hide side column" : "Show side column"}
      aria-expanded={open}
      title={`Toggle side column (${shortcut})`}
      className={cn(toolbarButtonClass, className)}
    >
      <PanelLeftIcon aria-hidden="true" />
    </button>
  );
}

/**
 * Docks and undocks the Assistant inspector on the right (⌘J). A dot shows
 * while a reply is coming (green) or something awaits you (amber). Hidden on
 * the Assistant page, which is the chat.
 */
export function InspectorToggleButton({ className }: { className?: string }) {
  const { open, setOpen, onPage } = useAssistant();
  const { busy, waiting } = useAssistantAttention();
  const shortcut = useShortcut("J");
  if (onPage) return null;
  const attention =
    !open && (busy || waiting > 0)
      ? waiting > 0
        ? "bg-warning"
        : "bg-success"
      : null;
  return (
    <button
      type="button"
      data-inspector-toggle=""
      onClick={() => setOpen((value) => !value)}
      aria-pressed={open}
      aria-label={open ? "Hide Assistant" : "Show Assistant"}
      title={`Assistant (${shortcut})`}
      className={cn(toolbarButtonClass, className)}
    >
      <PanelRightIcon aria-hidden="true" />
      {attention ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-1 right-1 size-1.5 rounded-full ring-1 ring-background",
            attention,
          )}
        />
      ) : null}
    </button>
  );
}
