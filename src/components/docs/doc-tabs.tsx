"use client";

import { XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { displayTitle } from "@/components/app/item-list";
import { TreeDocIcon, TreeFolderIcon } from "@/components/app/tree-icons";
import {
  closeDocTabs,
  type DocTab,
  moveDocTab,
  openDocTab,
  pruneDocTabs,
  useDocTabs,
} from "@/components/docs/doc-tabs-store";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { useSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const docPath = /^\/app\/docs\/([^/]+)$/;
let prunedFor: string | undefined;

/** Rendered by the doc page: opens the doc as a tab, or keeps its tab's
 * title current after a rename. */
export function DocTabTracker({ id, title, folder }: DocTab) {
  const userId = useSession().data?.user.id;
  useEffect(() => {
    openDocTab(userId, folder ? { id, title, folder } : { id, title });
  }, [userId, id, title, folder]);
  return null;
}

/**
 * Rendered by the app's not-found page: a doc tab that leads to a 404 (the
 * doc went to Trash or was unshared) closes, leaving the page in view.
 */
export function DocTabGone() {
  const userId = useSession().data?.user.id;
  const id = docPath.exec(usePathname())?.[1];
  useEffect(() => {
    if (userId && id) closeDocTabs(userId, [id]);
  }, [userId, id]);
  return null;
}

/**
 * The docs open as tabs, the one showing, and `close`, which closes tabs
 * and, when the doc showing goes, moves to the nearest tab still open
 * (right first), or to Docs after the last.
 */
export function useOpenDocs() {
  const userId = useSession().data?.user.id;
  const tabs = useDocTabs(userId);
  const pathname = usePathname();
  const router = useRouter();
  const activeId = docPath.exec(pathname)?.[1];

  // Once per page load and account: drop tabs of docs trashed or unshared
  // while this browser wasn't looking.
  useEffect(() => {
    if (!userId || prunedFor === userId) return;
    prunedFor = userId;
    void pruneDocTabs();
  }, [userId]);

  // Coming back to this window: docs may have gone to Trash from another
  // device, the MCP server or another window meanwhile.
  useEffect(() => {
    if (!userId) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void pruneDocTabs();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [userId]);

  function close(ids: string[]) {
    const before = tabs;
    const left = closeDocTabs(userId, ids);
    if (!activeId || !ids.includes(activeId)) return;
    const at = before.findIndex((tab) => tab.id === activeId);
    const kept = new Set(left.map((tab) => tab.id));
    const next =
      before.slice(at + 1).find((tab) => kept.has(tab.id)) ??
      before
        .slice(0, at)
        .reverse()
        .find((tab) => kept.has(tab.id));
    router.push(next ? `/app/docs/${next.id}` : "/app/docs");
  }

  return { userId, tabs, activeId, close };
}

/**
 * The strip of open docs above the doc page (desktop only). Every doc you
 * open gets a tab, right after the one you came from; tabs close with ×,
 * a middle click or the right-click menu, and drag to reorder. Closing the
 * open tab moves to its neighbour, or to Docs when it was the last.
 */
export function DocTabs() {
  const { userId, tabs, activeId, close } = useOpenDocs();
  const listRef = useRef<HTMLUListElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  // Keep the open tab in view when it's off the end of a long strip; the
  // strip itself only mounts once the saved tabs load.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun when tabs load
  useEffect(() => {
    if (!activeId) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(activeId)}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId, tabs.length]);

  if (tabs.length === 0) return null;

  return (
    <nav
      aria-label="Open docs"
      data-doc-tabs=""
      className="sticky top-0 z-30 hidden h-7 shrink-0 border-b bg-tab-strip md:flex"
    >
      <ul
        ref={listRef}
        className="flex min-w-0 flex-1 items-stretch overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab, index) => {
          const active = tab.id === activeId;
          const title = displayTitle(tab.title);
          const others = tabs.filter((t) => t.id !== tab.id).map((t) => t.id);
          const right = tabs.slice(index + 1).map((t) => t.id);
          return (
            <li
              key={tab.id}
              data-tab-id={tab.id}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", title);
                setDragging(tab.id);
              }}
              onDragEnd={() => setDragging(null)}
              onDragOver={(event) => {
                if (!dragging) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }}
              onDrop={(event) => {
                if (!dragging) return;
                event.preventDefault();
                moveDocTab(userId, dragging, index);
                setDragging(null);
              }}
              className={cn(
                "group/tab relative flex h-full max-w-44 min-w-28 flex-1 items-center border-r border-border text-[0.71875rem] font-medium transition-colors duration-(--motion-fast)",
                active
                  ? "-mb-px h-[calc(100%+1px)] border-b border-b-background bg-background font-semibold text-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
                dragging === tab.id && "opacity-50",
              )}
            >
              <ContextMenu>
                <ContextMenuTrigger
                  render={
                    <Link
                      href={`/app/docs/${tab.id}`}
                      draggable={false}
                      title={title}
                      aria-current={active ? "page" : undefined}
                      onAuxClick={(event) => {
                        if (event.button !== 1) return;
                        event.preventDefault();
                        close([tab.id]);
                      }}
                      className="flex h-full min-w-0 flex-1 items-center gap-1.5 pr-6 pl-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset [&_svg]:size-3.5"
                    />
                  }
                >
                  {tab.folder ? <TreeFolderIcon /> : <TreeDocIcon />}
                  <span className="truncate">{title}</span>
                </ContextMenuTrigger>
                <ContextMenuContent>
                  <ContextMenuItem onClick={() => close([tab.id])}>
                    Close
                  </ContextMenuItem>
                  <ContextMenuItem
                    disabled={others.length === 0}
                    onClick={() => close(others)}
                  >
                    Close others
                  </ContextMenuItem>
                  <ContextMenuItem
                    disabled={right.length === 0}
                    onClick={() => close(right)}
                  >
                    Close tabs to the right
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    disabled={index === 0}
                    onClick={() => moveDocTab(userId, tab.id, index - 1)}
                  >
                    Move left
                  </ContextMenuItem>
                  <ContextMenuItem
                    disabled={index === tabs.length - 1}
                    onClick={() => moveDocTab(userId, tab.id, index + 1)}
                  >
                    Move right
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem onClick={() => close(tabs.map((t) => t.id))}>
                    Close all
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
              <button
                type="button"
                aria-label={`Close ${title}`}
                onClick={() => close([tab.id])}
                className={cn(
                  "absolute right-1 flex size-4.5 items-center justify-center rounded-[4px] text-muted-foreground outline-none transition-opacity duration-(--motion-fast) hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/40",
                  active
                    ? "opacity-100"
                    : "opacity-0 group-hover/tab:opacity-100",
                )}
              >
                <XIcon aria-hidden="true" className="size-3" />
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
