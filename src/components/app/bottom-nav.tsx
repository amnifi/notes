"use client";

import { CirclePlusIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CreateSheet } from "@/components/app/create-sheet";
import {
  assistantItem,
  bottomNavItems,
  hueClass,
  isEditorPath,
  type NavItem,
} from "@/components/app/nav-config";
import { useAssistantAttention } from "@/components/assistant/assistant-panel";
import { useAssistant } from "@/components/assistant/assistant-provider";
import { cn } from "@/lib/utils";

const tabClass =
  "pressable group/tab relative flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[0.6875rem] outline-none focus-visible:ring-3 focus-visible:ring-ring/40";

/**
 * Phone tab bar: Home (and Revise while it's shown) and Notes, the Create button in the middle, then Docs
 * and the Assistant (opened as a drawer over the page). Bare icons: the
 * current tab's icon and label take its section colour. Spaces, Trash and
 * Settings live in the account menu at the top right. An open note or doc
 * fills the screen with its own bars, so the bar steps aside there.
 */
export function BottomNav({
  badges = {},
}: {
  /** Count badges streamed in by the layout, by tab href. */
  badges?: Partial<Record<string, React.ReactNode>>;
}) {
  const pathname = usePathname();
  const [creating, setCreating] = useState(false);
  const inEditor = isEditorPath(pathname);

  return (
    <>
      <nav
        data-slot="bottom-nav"
        aria-label="Main"
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 border-t bg-background pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:hidden",
          inEditor && "hidden",
        )}
      >
        <div className="mx-auto flex h-16 max-w-md items-center gap-1 px-2">
          {bottomNavItems.left.map((item) => (
            <Tab
              key={item.href}
              item={item}
              active={item.match(pathname)}
              badge={badges[item.href]}
            />
          ))}
          <button
            type="button"
            onClick={() => setCreating(true)}
            aria-label="Create"
            aria-haspopup="dialog"
            className="pressable grid size-14 shrink-0 place-items-center rounded-full text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/40 [&_svg]:size-9"
          >
            <CirclePlusIcon
              aria-hidden="true"
              strokeWidth={1.6}
              className={cn(
                "transition-transform duration-(--motion-base) ease-spring",
                creating && "rotate-45",
              )}
            />
          </button>
          {bottomNavItems.right.map((item) =>
            item.href === assistantItem.href ? (
              <AssistantTab key={item.href} item={item} />
            ) : (
              <Tab
                key={item.href}
                item={item}
                active={item.match(pathname)}
                badge={badges[item.href]}
              />
            ),
          )}
        </div>
      </nav>
      <CreateSheet open={creating} onOpenChange={setCreating} />
    </>
  );
}

function Tab({
  item,
  active,
  badge,
}: {
  item: NavItem;
  active: boolean;
  badge?: React.ReactNode;
}) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        tabClass,
        hueClass[item.hue ?? "primary"],
        active ? "font-semibold text-hue" : "font-medium text-muted-foreground",
      )}
    >
      <TabIcon icon={item.icon} active={active} badge={badge} />
      <span className="max-w-full truncate">
        {item.shortLabel ?? item.label}
      </span>
    </Link>
  );
}

/** Opens the assistant drawer over the current page rather than leaving it.
 * On the assistant page itself the chat is already there. */
function AssistantTab({ item }: { item: NavItem }) {
  const { open, setOpen, onPage } = useAssistant();
  const { busy, waiting } = useAssistantAttention();
  const active = open || onPage;
  // Shows when a reply is coming or something awaits you.
  const attention =
    !open && (busy || waiting > 0)
      ? waiting > 0
        ? "bg-warning"
        : "bg-success"
      : null;
  return (
    <button
      type="button"
      onClick={() => {
        if (!onPage) setOpen(true);
      }}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-current={onPage ? "page" : undefined}
      className={cn(
        tabClass,
        hueClass[item.hue ?? "primary"],
        active ? "font-semibold text-hue" : "font-medium text-muted-foreground",
      )}
    >
      <TabIcon icon={item.icon} active={active} />
      {attention ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-2 ml-6 size-2.5 animate-pop rounded-full ring-2 ring-background",
            attention,
          )}
        />
      ) : null}
      <span className="max-w-full truncate">
        {item.shortLabel ?? item.label}
      </span>
    </button>
  );
}

function TabIcon({
  icon: Icon,
  active,
  badge,
}: {
  icon: NavItem["icon"];
  active: boolean;
  badge?: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "relative grid h-7 w-12 place-items-center [&_svg]:size-6",
        !active && "group-active/tab:scale-90",
      )}
    >
      <Icon aria-hidden="true" strokeWidth={active ? 2.2 : 1.8} />
      {badge}
    </span>
  );
}
