import {
  ArchiveRestoreIcon,
  BotMessageSquareIcon,
  CircleCheckIcon,
  CloudUploadIcon,
  FilesIcon,
  HashIcon,
  HouseIcon,
  type LucideIcon,
  NotebookPenIcon,
  PinIcon,
  SearchIcon,
  ServerCogIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  Trash2Icon,
  UserRoundIcon,
  UsersRoundIcon,
} from "lucide-react";
import { REVISE_ENABLED } from "@/lib/features";

/** Section colour: drives `hue-*` (icon, badge, empty-state tint). */
export type NavHue =
  "primary" | "notes" | "docs" | "reminders" | "assistant" | "tags" | "muted";

/** `hue-*` utility per section; spelled out so Tailwind sees them. */
export const hueClass: Record<NavHue, string> = {
  primary: "hue-primary",
  notes: "hue-notes",
  docs: "hue-docs",
  reminders: "hue-reminders",
  assistant: "hue-assistant",
  tags: "hue-tags",
  muted: "hue-muted",
};

export type NavItem = {
  href: string;
  /** Section colour; neutral when omitted. */
  hue?: NavHue;
  label: string;
  /** Fits a rail or tab-bar label; falls back to `label`. */
  shortLabel?: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
  /** Only shown to users with the app-wide `admin` role. */
  adminOnly?: boolean;
};

/** A count on a rail icon, e.g. open reminders, in the section's colour. */
export const railBadgeClass =
  "absolute -top-1 -right-1 grid h-4.5 min-w-4.5 animate-pop place-items-center rounded-full bg-hue px-1 text-[0.625rem] font-extrabold text-background tabular-nums ring-2 ring-background";

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export const homeItem: NavItem = {
  href: "/app",
  label: "Home",
  hue: "primary",
  icon: HouseIcon,
  match: (pathname) => pathname === "/app",
};

export const remindersItem: NavItem = {
  href: "/app/reminders",
  label: "Revise",
  hue: "reminders",
  icon: CircleCheckIcon,
  match: (pathname) => pathname.startsWith("/app/reminders"),
};

export const notesItem: NavItem = {
  href: "/app/notes",
  label: "Notes",
  hue: "notes",
  icon: NotebookPenIcon,
  match: (pathname) => pathname.startsWith("/app/notes"),
};

export const docsItem: NavItem = {
  href: "/app/docs",
  label: "Docs",
  hue: "docs",
  icon: FilesIcon,
  match: (pathname) => pathname.startsWith("/app/docs"),
};

export const assistantItem: NavItem = {
  href: "/app/v1/assistant",
  label: "Assistant",
  shortLabel: "Ask AI",
  hue: "assistant",
  icon: BotMessageSquareIcon,
  match: (pathname) => pathname.startsWith("/app/v1/assistant"),
};

/**
 * Admin's old address under Settings. It's rewritten to `/app/v1/admin` (old
 * permanent redirects point there), so nav reads it as the Admin path.
 */
const adminPath = (pathname: string) =>
  pathname.startsWith("/app/v1/settings/admin")
    ? pathname.replace("/app/v1/settings/admin", "/app/v1/admin")
    : pathname;

export const settingsHome: NavItem = {
  href: "/app/v1/settings",
  label: "Settings",
  icon: SettingsIcon,
  match: (pathname) => adminPath(pathname).startsWith("/app/v1/settings"),
};

/** The library: everything you keep. Pinned, Shared and Tags are filters
 * in the Docs column (and the phone Docs screen) and the notes list; Trash
 * sits at the foot of the rail and in the account menu. Their pages stay
 * for links and search. */
export const pinnedItem: NavItem = {
  href: "/app/v1/starred",
  label: "Pinned",
  hue: "notes",
  icon: PinIcon,
  match: (pathname) => pathname.startsWith("/app/v1/starred"),
};

export const tagsItem: NavItem = {
  href: "/app/v1/tags",
  label: "Tags",
  hue: "tags",
  icon: HashIcon,
  match: (pathname) => pathname.startsWith("/app/v1/tags"),
};

export const sharedItem: NavItem = {
  href: "/app/v1/shared",
  label: "Shared with me",
  shortLabel: "Shared",
  hue: "docs",
  icon: UsersRoundIcon,
  match: (pathname) => pathname.startsWith("/app/v1/shared"),
};

export const libraryItems: NavItem[] = [pinnedItem, tagsItem, sharedItem];

export const trashItem: NavItem = {
  href: "/app/v1/trash",
  label: "Trash",
  hue: "muted",
  icon: Trash2Icon,
  match: (pathname) => pathname.startsWith("/app/v1/trash"),
};

/** The rail's sections, top to bottom: the places you work in. */
export const railItems: NavItem[] = [
  homeItem,
  ...(REVISE_ENABLED ? [remindersItem] : []),
  notesItem,
  docsItem,
  assistantItem,
];

export const navGroups: NavGroup[] = [
  { label: "Workspace", items: railItems },
  { label: "Library", items: [...libraryItems, trashItem] },
];

/** Full-page search results; ⌘K and the top bar open the quick search. */
export const searchItem: NavItem = {
  href: "/app/v1/search",
  label: "Search",
  hue: "primary",
  icon: SearchIcon,
  match: (pathname) => pathname.startsWith("/app/v1/search"),
};

/** The tabs of the one Settings area, in reading order. */
export const settingsItems: NavItem[] = [
  {
    href: "/app/v1/settings",
    label: "General",
    icon: SlidersHorizontalIcon,
    match: (pathname) => pathname === "/app/v1/settings",
  },
  {
    href: "/app/v1/settings/account",
    label: "Account",
    icon: UserRoundIcon,
    match: (pathname) => pathname.startsWith("/app/v1/settings/account"),
  },
  {
    href: "/app/v1/settings/ai",
    label: "AI",
    icon: SparklesIcon,
    match: (pathname) => pathname.startsWith("/app/v1/settings/ai"),
  },
  {
    href: "/app/v1/settings/team",
    label: "Team",
    icon: UsersRoundIcon,
    match: (pathname) => pathname.startsWith("/app/v1/settings/team"),
  },
  {
    href: "/app/v1/settings/backup",
    label: "Backup",
    icon: CloudUploadIcon,
    match: (pathname) => pathname.startsWith("/app/v1/settings/backup"),
  },
];

/** The Admin area, for users with the app-wide `admin` role. */
export const adminHome: NavItem = {
  href: "/app/v1/admin",
  label: "Admin",
  icon: ShieldCheckIcon,
  match: (pathname) => adminPath(pathname).startsWith("/app/v1/admin"),
  adminOnly: true,
};

/** The tabs of the Admin area, in reading order. */
export const adminItems: NavItem[] = [
  {
    href: "/app/v1/admin",
    label: "Users",
    icon: ShieldCheckIcon,
    match: (pathname) => adminPath(pathname) === "/app/v1/admin",
    adminOnly: true,
  },
  {
    href: "/app/v1/admin/ai",
    label: "Server AI",
    icon: ServerCogIcon,
    match: (pathname) => adminPath(pathname).startsWith("/app/v1/admin/ai"),
    adminOnly: true,
  },
  {
    href: "/app/v1/admin/backups",
    label: "Backups",
    icon: ArchiveRestoreIcon,
    match: (pathname) =>
      adminPath(pathname).startsWith("/app/v1/admin/backups"),
    adminOnly: true,
  },
];

export const navItems = [
  ...railItems,
  ...libraryItems,
  trashItem,
  searchItem,
  ...settingsItems,
  ...adminItems,
];

/** Phone tab bar, split around the Create button: Home (and Revise while
 * it's shown) and Notes, then Docs and the Assistant (the same places as
 * the desktop rail). Spaces, Trash and Settings live in the account menu. */
export const bottomNavItems = {
  left: [homeItem, ...(REVISE_ENABLED ? [remindersItem] : []), notesItem],
  right: [docsItem, assistantItem],
};

export function findNavItem(pathname: string) {
  return navItems.find((item) => item.match(pathname));
}

/** An open note or doc: on phones it fills the screen, without the tab bar. */
export function isEditorPath(pathname: string) {
  return /^\/app\/(docs|notes)\/[^/]+/.test(pathname);
}

/** An open note: on phones it also drops the top bar for its own. */
export function isNotePath(pathname: string) {
  return /^\/app\/notes\/[^/]+/.test(pathname);
}

/** The second column beside the rail on desktop: Docs has its tree,
 * Notes its list. Other pages have the rail alone. ⌘B folds the column. */
export type SecondColumn = "docs" | "notes" | null;

export function secondColumnOf(pathname: string): SecondColumn {
  if (pathname.startsWith("/app/docs")) return "docs";
  if (pathname.startsWith("/app/notes")) return "notes";
  return null;
}

/** Settings and Admin: their own settings sidebar, no second column, and
 * not a page Settings' Back button returns to. */
export function isSettingsArea(pathname: string) {
  const path = adminPath(pathname);
  return (
    path.startsWith("/app/v1/settings") || path.startsWith("/app/v1/admin")
  );
}
