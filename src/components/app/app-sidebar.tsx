"use client";

import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { createRootDoc } from "@/app/app/docs/actions";
import { secondColumnOf, tagsItem } from "@/components/app/nav-config";
import { sectionButtonClass } from "@/components/app/sidebar-section";
import { OpenDocs } from "@/components/docs/open-docs";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

type Scope = "all" | "pinned" | "shared";

const scopes: { value: Scope; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pinned", label: "Pinned" },
  { value: "shared", label: "Shared" },
];

/**
 * The Docs column: the second column beside the icon rail on Docs pages
 * (desktop only; phones drill into folders on the Docs pages instead). A
 * row of quiet filters on top, All · Pinned · Shared, with Tags at the
 * end; All shows the docs open as tabs and the tree. ⌘B folds it away.
 * Server-side pieces (tree, pinned and shared docs) are streamed in by the
 * app layout.
 */
export function AppSidebar({
  docs,
  pinned,
  shared,
}: {
  /** The Documents tree, which draws its own row actions. */
  docs: React.ReactNode;
  /** Pinned docs, as rows. */
  pinned: React.ReactNode;
  /** Docs shared with you, as rows. */
  shared: React.ReactNode;
}) {
  const pathname = usePathname();
  const { isMobile } = useSidebar();
  const [scope, setScope] = useState<Scope>("all");

  if (isMobile || secondColumnOf(pathname) !== "docs") return null;

  return (
    <Sidebar
      collapsible="offcanvas"
      className="[&_[data-sidebar=sidebar]]:bg-background"
    >
      <SidebarHeader className="gap-0 p-0">
        <div className="flex h-10.5 items-center gap-1 pr-2 pl-4">
          <h2 className="flex-1 text-[0.9375rem] font-bold tracking-tight">
            Docs
          </h2>
          <form action={createRootDoc} className="flex">
            <button
              type="submit"
              aria-label="New doc"
              title="New doc"
              className={cn(sectionButtonClass, "text-primary md:size-7")}
            >
              <PlusIcon />
            </button>
          </form>
        </div>
        <nav
          aria-label="Show docs"
          className="flex items-center gap-4 border-b px-4 text-[0.8125rem] font-medium"
        >
          {scopes.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={scope === item.value}
              onClick={() => setScope(item.value)}
              className={cn(
                "-mb-px h-9 border-b-2 border-transparent text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:text-foreground md:h-8",
                scope === item.value &&
                  "border-primary font-semibold text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
          <Link
            href={tagsItem.href}
            className="ml-auto flex h-9 items-center gap-0.5 text-tags outline-none hover:underline focus-visible:underline md:h-8"
          >
            <tagsItem.icon aria-hidden="true" className="size-3.5" />
            {tagsItem.label}
          </Link>
        </nav>
      </SidebarHeader>

      <SidebarContent className="gap-3 px-2 pt-2 pb-4">
        {scope === "all" ? (
          <>
            <OpenDocs />
            {docs}
          </>
        ) : (
          <div className="px-1 pt-1">
            {scope === "pinned" ? pinned : shared}
          </div>
        )}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
