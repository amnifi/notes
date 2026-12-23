"use client";

import { usePathname } from "next/navigation";
import { secondColumnOf } from "@/components/app/nav-config";
import { SidebarProvider } from "@/components/ui/sidebar";

/**
 * The sidebar state for the app shell. ⌘B folds the second column, so it
 * only listens on pages that have one (Docs and Notes); elsewhere it would
 * flip a hidden state and the column would open already folded.
 */
export function AppSidebarProvider(
  props: Omit<React.ComponentProps<typeof SidebarProvider>, "keyboardShortcut">,
) {
  const pathname = usePathname();
  return (
    <SidebarProvider
      {...props}
      keyboardShortcut={secondColumnOf(pathname) !== null}
    />
  );
}
