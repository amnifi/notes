"use client";

import {
  CheckSquareIcon,
  ChevronRightIcon,
  ChevronsDownUpIcon,
  ExternalLinkIcon,
  FilePlusIcon,
  FilesIcon,
  FolderInputIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  LinkIcon,
  ListChecksIcon,
  MoreHorizontalIcon,
  PencilIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { unstable_rethrow, usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  createDoc,
  createFolder,
  createRootDoc,
  groupInFolder,
  type MovePlacement,
  moveDoc,
  moveDocs,
  restoreDoc,
  restoreDocs,
  trashDoc,
  trashDocs,
  updateDoc,
} from "@/app/app/docs/actions";
import {
  DragGhost,
  type DropHint,
  useDocDrag,
} from "@/components/app/doc-drag";
import { type MenuAction, MenuEntry } from "@/components/app/row-menu";
import {
  emptyRowClass,
  sectionButtonClass as headerButtonClass,
  SidebarLinksSkeleton,
  SidebarSection,
} from "@/components/app/sidebar-section";
import { type SwipeAction, SwipeLayer } from "@/components/app/swipe-row";
import { TreeDocIcon, TreeFolderIcon } from "@/components/app/tree-icons";
import { trashWithTab } from "@/components/docs/doc-tabs-store";
import {
  MoveDocDialog,
  type MovingDoc,
} from "@/components/docs/move-doc-dialog";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

export type SidebarDoc = {
  id: string;
  parentId: string | null;
  title: string;
  folder: boolean;
};

/** Indent stops growing past this level; the title keeps its width. */
const MAX_INDENT_LEVEL = 8;
/** How long a dragged doc hovers over a collapsed doc before it opens. */
const OPEN_ON_DROP_DELAY = 600;

const rowButtonClass =
  "flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-background hover:text-foreground md:size-5 [&>svg]:size-3.5";

function displayTitle(title: string) {
  return !title || title === "untitled" ? "Untitled" : title;
}

/** One visible line of the flattened tree. */
type Row = {
  node: SidebarDoc;
  level: number;
  childCount: number;
  /** Has a twistie: anything with children, and every folder. */
  expandable: boolean;
  expanded: boolean;
};

/**
 * The docs tree for the active space, laid out like the VS Code explorer:
 * compact flat rows with a twistie column, folder and doc icons and indent
 * guides; folders open and close on click, docs open. Roving keyboard focus
 * (arrows, Home/End, Enter, F2 to rename, Delete to trash, typing to filter),
 * a right-click and ⋯ menu, and drag to reorder or nest with a mouse or a
 * long press (Alt+arrows or "Move to…" from the keyboard). Branches follow the open doc until a chevron pins them. It is
 * the Docs section of the workspace tree; collapsed to icons, only the
 * section's icon shows.
 */
export function SidebarDocs({ nodes }: { nodes: SidebarDoc[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const activeId = pathname.startsWith("/app/docs/")
    ? pathname.split("/")[3]
    : null;
  const [, startTransition] = useTransition();
  const [shown, renameShown] = useOptimistic(
    nodes,
    (state, rename: { id: string; title: string }) =>
      state.map((node) =>
        node.id === rename.id ? { ...node, title: rename.title } : node,
      ),
  );

  // Expansion the user chose; anything absent follows the open doc.
  const [overrides, setOverrides] = useState<Map<string, boolean>>(new Map());
  // `null` hides the filter box. While it has text, matches force their
  // branches open and chevrons collapse into `filterCollapsed` instead.
  const [query, setQuery] = useState<string | null>(null);
  const [filterCollapsed, setFilterCollapsed] = useState<Set<string>>(
    new Set(),
  );
  const [focusId, setFocusId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moving, setMoving] = useState<MovingDoc | null>(null);
  // Multi-selection, VS Code style: Ctrl/⌘-click toggles, Shift-click and
  // Shift+arrows take a range from the anchor. `selecting` is the touch mode
  // ("Select" in a menu) where a tap toggles instead of opening.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selecting, setSelecting] = useState(false);
  const anchor = useRef<string | null>(null);
  const openTimer = useRef<{ id: string; timer: number } | null>(null);
  const rowEls = useRef(new Map<string, HTMLElement>());
  const filterEl = useRef<HTMLInputElement>(null);

  const { kidsByParent, byId } = useMemo(() => {
    const kidsByParent = new Map<string | null, SidebarDoc[]>();
    const byId = new Map<string, SidebarDoc>();
    for (const node of shown) {
      byId.set(node.id, node);
      const siblings = kidsByParent.get(node.parentId) ?? [];
      siblings.push(node);
      kidsByParent.set(node.parentId, siblings);
    }
    return { kidsByParent, byId };
  }, [shown]);

  const activePath = useMemo(() => {
    const ids = new Set<string>();
    for (
      let cur = activeId ? byId.get(activeId) : undefined;
      cur && !ids.has(cur.id);
      cur = cur.parentId ? byId.get(cur.parentId) : undefined
    ) {
      ids.add(cur.id);
    }
    return ids;
  }, [activeId, byId]);

  // Opening a doc reveals it, even inside a branch the user had collapsed.
  const [revealed, setRevealed] = useState(activeId);
  if (revealed !== activeId) {
    setRevealed(activeId);
    if ([...activePath].some((id) => overrides.get(id) === false)) {
      const next = new Map(overrides);
      for (const id of activePath) next.delete(id);
      setOverrides(next);
    }
  }

  // Every doc in tree order, so a selection keeps the order it shows in.
  const order = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    const walk = (parentId: string | null) => {
      for (const node of kidsByParent.get(parentId) ?? []) {
        if (seen.has(node.id)) continue;
        seen.add(node.id);
        out.push(node.id);
        walk(node.id);
      }
    };
    walk(null);
    return out;
  }, [kidsByParent]);
  const picked = useMemo(
    () => order.filter((id) => selected.has(id)),
    [order, selected],
  );
  // What a group action acts on: a picked doc inside another picked one
  // goes along with it.
  const pickedRoots = picked.filter(
    (id) => !picked.some((other) => other !== id && isInside(id, other)),
  );

  const needle = query?.trim().toLowerCase() ?? "";
  const filtering = needle !== "";

  // Docs that match the filter, plus every ancestor leading to one.
  const kept = useMemo(() => {
    if (!filtering) return null;
    const keep = new Set<string>();
    const seen = new Set<string>();
    const mark = (node: SidebarDoc): boolean => {
      seen.add(node.id);
      let hit = displayTitle(node.title).toLowerCase().includes(needle);
      for (const kid of kidsByParent.get(node.id) ?? []) {
        if (!seen.has(kid.id) && mark(kid)) hit = true;
      }
      if (hit) keep.add(node.id);
      return hit;
    };
    for (const root of kidsByParent.get(null) ?? []) mark(root);
    return keep;
  }, [filtering, needle, kidsByParent]);

  const rows = useMemo(() => {
    const out: Row[] = [];
    const seen = new Set<string>();
    const walk = (parentId: string | null, level: number) => {
      for (const node of kidsByParent.get(parentId) ?? []) {
        if (seen.has(node.id) || (kept && !kept.has(node.id))) continue;
        seen.add(node.id);
        const kids = (kidsByParent.get(node.id) ?? []).filter(
          (kid) => !kept || kept.has(kid.id),
        );
        const expandable = kids.length > 0 || node.folder;
        const expanded =
          expandable &&
          (kept
            ? !filterCollapsed.has(node.id)
            : (overrides.get(node.id) ?? activePath.has(node.id)));
        out.push({
          node,
          level,
          childCount: kids.length,
          expandable,
          expanded,
        });
        if (expanded) walk(node.id, level + 1);
      }
    };
    walk(null, 1);
    return out;
  }, [kidsByParent, kept, filterCollapsed, overrides, activePath]);

  // Keep the open doc in view as navigation reveals it.
  useEffect(() => {
    if (activeId) {
      rowEls.current.get(activeId)?.scrollIntoView({ block: "nearest" });
    }
  }, [activeId]);

  const tabStop =
    rows.find((row) => row.node.id === focusId)?.node.id ??
    rows.find((row) => row.node.id === activeId)?.node.id ??
    rows[0]?.node.id;

  function focusRow(id: string) {
    setFocusId(id);
    requestAnimationFrame(() => rowEls.current.get(id)?.focus());
  }

  function setExpanded(id: string, open: boolean) {
    if (kept) {
      setFilterCollapsed((prev) => {
        const next = new Set(prev);
        if (open) next.delete(id);
        else next.add(id);
        return next;
      });
    } else {
      setOverrides((prev) => new Map(prev).set(id, open));
    }
  }

  function collapseAll() {
    const next = new Map<string, boolean>();
    for (const node of shown) {
      if (kidsByParent.has(node.id)) next.set(node.id, false);
    }
    setOverrides(next);
    if (kept) setFilterCollapsed(new Set(kept));
  }

  function openFilter(initial = "") {
    setFilterCollapsed(new Set());
    setQuery(initial);
    requestAnimationFrame(() => filterEl.current?.focus());
  }

  function closeFilter() {
    setQuery(null);
    if (tabStop) focusRow(tabStop);
  }

  async function move(
    id: string,
    target: string | null,
    placement: MovePlacement,
  ) {
    try {
      const moved = await moveDoc(id, target, placement);
      if (!moved.ok) {
        toast.error("Couldn't move that doc", { description: moved.error });
      }
    } catch (error) {
      unstable_rethrow(error);
      toast.failed("Couldn't move that doc", error);
    }
  }

  function clearSelection() {
    setSelected(new Set());
    setSelecting(false);
    anchor.current = null;
  }

  function toggleSelected(id: string) {
    anchor.current = id;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Selects the visible rows from the anchor to `id`. */
  function selectRange(id: string) {
    const from = rows.findIndex((r) => r.node.id === anchor.current);
    const to = rows.findIndex((r) => r.node.id === id);
    if (from < 0 || to < 0) {
      anchor.current = id;
      setSelected(new Set([id]));
      return;
    }
    const [lo, hi] = from < to ? [from, to] : [to, from];
    setSelected(new Set(rows.slice(lo, hi + 1).map((r) => r.node.id)));
  }

  /** Ctrl/⌘ and Shift clicks select instead of opening; a plain click clears. */
  function onRowClick(event: React.MouseEvent, id: string) {
    // The twistie and ⋯ keep their own jobs.
    if ((event.target as Element).closest("[data-row-control]")) return;
    const toggle = event.metaKey || event.ctrlKey || selecting;
    if (event.shiftKey || toggle) {
      // Keep the link and folder button under the pointer from acting.
      event.preventDefault();
      event.stopPropagation();
      if (event.shiftKey) {
        anchor.current ??= tabStop ?? id;
        selectRange(id);
      } else {
        toggleSelected(id);
      }
      setFocusId(id);
      return;
    }
    anchor.current = id;
    if (selected.size) setSelected(new Set());
  }

  async function moveMany(
    ids: string[],
    target: string | null,
    placement: MovePlacement,
  ) {
    try {
      const result = await moveDocs(ids, target, placement);
      if (result.errors.length) {
        toast.error(
          result.moved ? "Some items didn't move" : "Couldn't move those",
          { description: result.errors.join(" ") },
        );
      }
    } catch (error) {
      unstable_rethrow(error);
      toast.failed("Couldn't move those", error);
    }
  }

  async function trashMany(ids: string[]) {
    let trashed: string[];
    try {
      trashed = await trashWithTab(ids, trashDocs(ids));
    } catch (error) {
      unstable_rethrow(error);
      toast.failed("Couldn't move to Trash", error);
      return;
    }
    if (trashed.length < ids.length) {
      toast.error(
        trashed.length ? "Some items stayed" : "Couldn't move to Trash",
        { description: "Only the author can move a doc or folder to Trash." },
      );
    }
    if (!trashed.length) return;
    clearSelection();
    if (trashed.some((id) => activePath.has(id))) router.push("/app/docs");
    toast.undoable(
      `Moved ${trashed.length} ${trashed.length === 1 ? "item" : "items"} to Trash`,
      {
        onUndo: () =>
          void restoreDocs(trashed).then(
            (count) => count || toast.error("Couldn't restore"),
            (error) => toast.failed("Couldn't restore", error),
          ),
      },
    );
  }

  /** VS Code's "New Folder with Selection": a folder where the first one sits. */
  function groupMany(ids: string[]) {
    startTransition(async () => {
      try {
        const grouped = await groupInFolder(ids);
        if (!grouped) {
          toast.error("Couldn't add a folder", {
            description: "You may not have permission to edit here.",
          });
          return;
        }
        if (grouped.failed) {
          toast.error("Some items didn't move into the folder", {
            description:
              "Only a doc's author can move it under a different parent.",
          });
        }
        clearSelection();
        setQuery(null);
        const parentId = byId.get(ids[0])?.parentId;
        setOverrides((prev) => {
          const next = new Map(prev).set(grouped.id, true);
          if (parentId) next.set(parentId, true);
          return next;
        });
        setRenamingId(grouped.id);
      } catch (error) {
        unstable_rethrow(error);
        toast.failed("Couldn't add a folder", error);
      }
    });
  }

  function groupActions(ids: string[]): MenuAction[] {
    const count = `${ids.length} ${ids.length === 1 ? "item" : "items"}`;
    return [
      {
        label: "Move to…",
        icon: <FolderInputIcon />,
        run: () =>
          setMoving({
            id: ids[0],
            title: count,
            ids,
            parents: ids.map((id) => byId.get(id)?.parentId ?? null),
          }),
      },
      {
        label: "New folder with selection",
        icon: <FolderPlusIcon />,
        run: () => groupMany(ids),
      },
      {
        label: "Copy links",
        icon: <LinkIcon />,
        run: () =>
          void toast.copied(
            ids.map((id) => `${location.origin}/app/docs/${id}`).join("\n"),
            "Links copied",
          ),
      },
      {
        label: "Clear selection",
        icon: <XIcon />,
        shortcut: "Esc",
        run: clearSelection,
      },
      {
        label: "Move to Trash",
        icon: <Trash2Icon />,
        shortcut: "Del",
        destructive: true,
        run: () => startTransition(() => trashMany(ids)),
      },
    ];
  }

  function newFolder(parentId: string | null) {
    startTransition(async () => {
      try {
        const id = await createFolder(parentId);
        if (!id) {
          toast.error("Couldn't add a folder", {
            description: "You may not have permission to edit here.",
          });
          return;
        }
        setQuery(null);
        if (parentId) setOverrides((prev) => new Map(prev).set(parentId, true));
        setRenamingId(id);
      } catch (error) {
        unstable_rethrow(error);
        toast.failed("Couldn't add a folder", error);
      }
    });
  }

  function startRename(node: SidebarDoc) {
    // The open doc's editor owns its title; a rename here would go stale there.
    if (node.id === activeId) {
      const field =
        document.querySelector<HTMLTextAreaElement>("[data-title-field]");
      if (field && !field.readOnly) {
        field.focus();
        field.select();
        return;
      }
    }
    setRenamingId(node.id);
  }

  function commitRename(node: SidebarDoc, value: string) {
    setRenamingId(null);
    focusRow(node.id);
    const title = value.trim();
    if (!title || title === node.title) return;
    startTransition(async () => {
      renameShown({ id: node.id, title });
      try {
        if (!(await updateDoc({ id: node.id, title }))) {
          toast.error(
            `Couldn't rename that ${node.folder ? "folder" : "doc"}`,
            {
              description: "You may not have permission to edit it.",
            },
          );
        }
      } catch (error) {
        unstable_rethrow(error);
        toast.failed(
          `Couldn't rename that ${node.folder ? "folder" : "doc"}`,
          error,
        );
      }
    });
  }

  async function trash(node: SidebarDoc) {
    try {
      if (!(await trashWithTab([node.id], trashDoc(node.id, true)))) {
        toast.error("Couldn't move to Trash", {
          description: `Only the author can move this ${node.folder ? "folder" : "doc"} to Trash.`,
        });
        return;
      }
    } catch (error) {
      unstable_rethrow(error);
      toast.failed("Couldn't move to Trash", error);
      return;
    }
    if (activePath.has(node.id)) {
      router.push(node.parentId ? `/app/docs/${node.parentId}` : "/app/docs");
    }
    toast.undoable("Moved to Trash", {
      onUndo: () =>
        void restoreDoc(node.id).then(
          (ok) => ok || toast.error("Couldn't restore"),
          (error) => toast.failed("Couldn't restore", error),
        ),
    });
  }

  function actionsFor(node: SidebarDoc): MenuAction[] {
    // A selected row speaks for the whole selection, as in VS Code.
    if (selected.has(node.id) && picked.length > 1) {
      return groupActions(pickedRoots);
    }
    const href = `/app/docs/${node.id}`;
    return [
      ...(node.folder
        ? [
            {
              // A click only opens or closes a folder; its page has Share.
              label: "Open folder page",
              icon: <FolderOpenIcon />,
              run: () => router.push(href),
            },
          ]
        : []),
      {
        label: "Open in new tab",
        icon: <ExternalLinkIcon />,
        run: () => window.open(href, "_blank", "noopener"),
      },
      {
        label: node.folder ? "New doc" : "New sub-doc",
        icon: <FilePlusIcon />,
        run: () => startTransition(() => createDoc(node.id)),
      },
      ...(node.folder
        ? [
            {
              label: "New folder",
              icon: <FolderPlusIcon />,
              run: () => newFolder(node.id),
            },
          ]
        : []),
      {
        label: "Rename",
        icon: <PencilIcon />,
        shortcut: "F2",
        run: () => startRename(node),
      },
      {
        label: "Move to…",
        icon: <FolderInputIcon />,
        run: () => setMoving({ id: node.id, title: node.title }),
      },
      {
        label: "Copy link",
        icon: <LinkIcon />,
        run: () =>
          void toast.copied(`${location.origin}${href}`, "Link copied"),
      },
      {
        label: "Select",
        icon: <ListChecksIcon />,
        run: () => {
          setSelecting(true);
          anchor.current = node.id;
          setSelected((prev) => new Set(prev).add(node.id));
        },
      },
      {
        label: "Move to Trash",
        icon: <Trash2Icon />,
        shortcut: "Del",
        destructive: true,
        run: () => startTransition(() => trash(node)),
      },
    ];
  }

  /** Touch-screen swipes: right for a sub-doc, left to trash or rename. */
  function swipeFor(node: SidebarDoc) {
    return {
      leading: [
        {
          label: node.folder ? "New doc" : "Sub-doc",
          icon: <FilePlusIcon />,
          run: () => startTransition(() => createDoc(node.id)),
          tone: "primary" as const,
        },
      ],
      trailing: [
        {
          label: "Trash",
          icon: <Trash2Icon />,
          run: () => startTransition(() => trash(node)),
          tone: "destructive" as const,
        },
        {
          label: "Rename",
          icon: <PencilIcon />,
          run: () => startRename(node),
          tone: "info" as const,
        },
      ],
    };
  }

  function onTreeKeyDown(event: React.KeyboardEvent) {
    // Menus portal out of the tree but their React events still bubble here.
    if (
      event.target instanceof HTMLInputElement ||
      !event.currentTarget.contains(event.target as Node)
    ) {
      return;
    }
    const at = rows.findIndex((row) => row.node.id === tabStop);
    const row = rows[at];
    if (!row) return;
    const { node } = row;
    let run: (() => void) | null = null;

    if (event.altKey) {
      const siblings = kidsByParent.get(node.parentId) ?? [];
      const i = siblings.findIndex((s) => s.id === node.id);
      if (event.key === "ArrowUp" && i > 0) {
        run = () => void move(node.id, siblings[i - 1].id, "before");
      } else if (event.key === "ArrowDown" && i < siblings.length - 1) {
        run = () => void move(node.id, siblings[i + 1].id, "after");
      } else if (event.key === "ArrowRight" && i > 0) {
        // Indent: become the last child of the previous sibling.
        run = () => void move(node.id, siblings[i - 1].id, "inside");
      } else if (event.key === "ArrowLeft" && node.parentId) {
        // Outdent: become a sibling right after the parent.
        run = () => void move(node.id, node.parentId, "after");
      }
    } else if (
      event.shiftKey &&
      (event.key === "ArrowDown" || event.key === "ArrowUp")
    ) {
      const next = rows[event.key === "ArrowDown" ? at + 1 : at - 1];
      if (next) {
        run = () => {
          anchor.current ??= node.id;
          selectRange(next.node.id);
          focusRow(next.node.id);
        };
      }
    } else if ((event.ctrlKey || event.metaKey) && event.key === "a") {
      run = () => setSelected(new Set(rows.map((r) => r.node.id)));
    } else if (event.key === " ") {
      run = () => toggleSelected(node.id);
    } else if (event.key === "Escape" && (selected.size || selecting)) {
      run = clearSelection;
    } else if (event.key === "ArrowDown" && at < rows.length - 1) {
      run = () => focusRow(rows[at + 1].node.id);
    } else if (event.key === "ArrowUp" && at > 0) {
      run = () => focusRow(rows[at - 1].node.id);
    } else if (event.key === "Home") {
      run = () => focusRow(rows[0].node.id);
    } else if (event.key === "End") {
      run = () => focusRow(rows[rows.length - 1].node.id);
    } else if (event.key === "ArrowRight" && row.expandable) {
      if (!row.expanded) run = () => setExpanded(node.id, true);
      else if (row.childCount > 0) run = () => focusRow(rows[at + 1].node.id);
    } else if (event.key === "ArrowLeft") {
      const parent = node.parentId;
      if (row.expanded) run = () => setExpanded(node.id, false);
      else if (parent && byId.has(parent)) run = () => focusRow(parent);
    } else if (event.key === "Enter") {
      run = node.folder
        ? () => setExpanded(node.id, !row.expanded)
        : () => router.push(`/app/docs/${node.id}`);
    } else if (event.key === "F2") {
      run = () => startRename(node);
    } else if (event.key === "Delete") {
      run =
        selected.has(node.id) && picked.length > 1
          ? () => startTransition(() => trashMany(pickedRoots))
          : () => startTransition(() => trash(node));
    } else if (
      event.key.length === 1 &&
      event.key !== " " &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      // Typing on the tree starts filtering it.
      const typed = event.key;
      run = () => openFilter(typed);
    }

    if (run) {
      event.preventDefault();
      run();
    }
  }

  // Hovering the middle of a collapsed doc opens it, so a drop can go deep.
  function hoverDrop(hint: DropHint) {
    const row =
      hint?.placement === "inside"
        ? rows.find((r) => r.node.id === hint.id)
        : undefined;
    const wantsOpen = row && row.childCount > 0 && !row.expanded;
    if (wantsOpen && openTimer.current?.id !== row.node.id) {
      if (openTimer.current) window.clearTimeout(openTimer.current.timer);
      const id = row.node.id;
      openTimer.current = {
        id,
        timer: window.setTimeout(() => {
          openTimer.current = null;
          setExpanded(id, true);
        }, OPEN_ON_DROP_DELAY),
      };
    } else if (!wantsOpen && openTimer.current) {
      window.clearTimeout(openTimer.current.timer);
      openTimer.current = null;
    }
  }

  /** A doc can't go inside, before or after its own sub-docs. */
  function isInside(id: string, ancestor: string) {
    const seen = new Set<string>();
    for (
      let cur = byId.get(id);
      cur?.parentId && !seen.has(cur.id);
      cur = byId.get(cur.parentId)
    ) {
      seen.add(cur.id);
      if (cur.parentId === ancestor) return true;
    }
    return false;
  }

  /** A drag that starts on a selected row carries the whole selection. */
  const groupOf = (id: string) =>
    selected.has(id) && picked.length > 1 ? pickedRoots : null;

  const drag = useDocDrag({
    onMove: (id, target, placement) => {
      const group = groupOf(id);
      if (group) void moveMany(group, target, placement);
      else void move(id, target, placement);
    },
    onHover: hoverDrop,
    accepts: (id, hint) =>
      hint.placement === "root" ||
      (groupOf(id) ?? [id]).every(
        (moving) => moving !== hint.id && !isInside(hint.id, moving),
      ),
  });
  const { dragging, hint } = drag;

  const menuNode = menuId ? byId.get(menuId) : undefined;

  return (
    <SidebarSection
      label="Documents"
      href="/app/docs"
      icon={FilesIcon}
      heading
      flush
      actions={
        <>
          <form action={createRootDoc} className="flex">
            <button
              type="submit"
              title="New doc"
              aria-label="New doc"
              className={headerButtonClass}
            >
              <FilePlusIcon />
            </button>
          </form>
          <button
            type="button"
            title="New folder"
            aria-label="New folder"
            onClick={() => newFolder(null)}
            className={headerButtonClass}
          >
            <FolderPlusIcon />
          </button>
          <button
            type="button"
            title="Filter docs"
            aria-label="Filter docs"
            aria-pressed={query !== null}
            onClick={() => (query === null ? openFilter() : closeFilter())}
            className={cn(
              headerButtonClass,
              query !== null && "text-sidebar-primary",
            )}
          >
            <SearchIcon />
          </button>
          <button
            type="button"
            title="Collapse all"
            aria-label="Collapse all"
            onClick={collapseAll}
            className={headerButtonClass}
          >
            <ChevronsDownUpIcon />
          </button>
        </>
      }
    >
      {query !== null ? (
        <div className="relative mb-0.5">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            ref={filterEl}
            value={query}
            onChange={(event) => {
              setFilterCollapsed(new Set());
              setQuery(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                closeFilter();
              } else if (event.key === "ArrowDown" && rows[0]) {
                event.preventDefault();
                focusRow(rows[0].node.id);
              } else if (event.key === "Enter" && filtering) {
                const first = rows.find((row) =>
                  displayTitle(row.node.title).toLowerCase().includes(needle),
                );
                if (first) router.push(`/app/docs/${first.node.id}`);
              }
            }}
            name="filter"
            autoComplete="off"
            spellCheck={false}
            placeholder="Filter docs…"
            aria-label="Filter docs"
            className="h-10 rounded-md bg-background pr-10 pl-8 text-base md:h-7 md:pr-8 md:text-sm"
          />
          <button
            type="button"
            title="Close filter"
            aria-label="Close filter"
            onClick={closeFilter}
            className={cn(
              rowButtonClass,
              "absolute top-0 right-0 md:top-1 md:right-1",
            )}
          >
            <XIcon />
          </button>
        </div>
      ) : null}
      {picked.length > 0 || selecting ? (
        <div
          role="toolbar"
          aria-label="Selected docs"
          className="mb-0.5 flex items-center gap-0.5 rounded-md bg-sidebar-primary/10 pl-2 text-sm font-semibold text-sidebar-primary"
        >
          <CheckSquareIcon aria-hidden="true" className="size-3.5 shrink-0" />
          <span
            className="min-w-0 flex-1 truncate pl-1 tabular-nums"
            aria-live="polite"
          >
            {picked.length} selected
          </span>
          {groupActions(pickedRoots)
            .filter((action) => action.label !== "Clear selection")
            .map((action) => (
              <button
                key={action.label}
                type="button"
                title={action.label}
                aria-label={action.label}
                disabled={pickedRoots.length === 0}
                onClick={action.run}
                className={cn(
                  headerButtonClass,
                  "disabled:pointer-events-none disabled:opacity-40",
                  action.destructive && "hover:text-destructive",
                )}
              >
                {action.icon}
              </button>
            ))}
          <button
            type="button"
            title="Clear selection (Esc)"
            aria-label="Clear selection"
            onClick={clearSelection}
            className={headerButtonClass}
          >
            <XIcon />
          </button>
        </div>
      ) : null}
      <div data-drop-scope="" className="contents">
        {rows.length === 0 ? (
          filtering ? (
            <div className="flex flex-col gap-1">
              <p className={emptyRowClass}>No docs match.</p>
              <button
                type="button"
                onClick={closeFilter}
                className="mx-1 flex h-10 items-center rounded-lg px-3 text-sm font-medium text-primary outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 md:h-7.5"
              >
                Clear filter
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <p className={emptyRowClass}>No docs yet.</p>
              <form action={createRootDoc} className="flex">
                <button
                  type="submit"
                  className="mx-1 flex h-10 flex-1 items-center gap-2 rounded-lg px-3 text-sm font-medium text-primary outline-none hover:bg-primary/8 focus-visible:ring-3 focus-visible:ring-ring/40 md:h-7.5"
                >
                  <FilePlusIcon aria-hidden="true" className="size-4" />
                  New doc
                </button>
              </form>
              <button
                type="button"
                onClick={() => newFolder(null)}
                className="mx-1 flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-primary outline-none hover:bg-primary/8 focus-visible:ring-3 focus-visible:ring-ring/40 md:h-7.5"
              >
                <FolderPlusIcon aria-hidden="true" className="size-4" />
                New folder
              </button>
            </div>
          )
        ) : (
          <ContextMenu
            open={menuOpen}
            // A long press that lifted a doc for dragging isn't a menu request.
            onOpenChange={(open) => setMenuOpen(open && !drag.isDragging())}
          >
            <ContextMenuTrigger
              render={
                <div
                  role="tree"
                  aria-label="Docs"
                  aria-multiselectable="true"
                  onKeyDown={onTreeKeyDown}
                  onContextMenuCapture={() => setMenuId(null)}
                  className="group/tree flex flex-col"
                />
              }
            >
              {rows.map((row) => (
                <TreeRow
                  key={row.node.id}
                  row={row}
                  lazy={rows.length > LAZY_ROWS}
                  active={row.node.id === activeId}
                  selected={selected.has(row.node.id)}
                  tabbable={row.node.id === tabStop}
                  needle={needle}
                  renaming={row.node.id === renamingId}
                  dragging={
                    !!dragging &&
                    (row.node.id === dragging.id ||
                      (groupOf(dragging.id)?.includes(row.node.id) ?? false))
                  }
                  hint={hint?.id === row.node.id ? hint.placement : null}
                  pressProps={drag.pressProps(
                    row.node.id,
                    groupOf(row.node.id)
                      ? `${pickedRoots.length} items`
                      : displayTitle(row.node.title),
                  )}
                  onClickCapture={(event) => onRowClick(event, row.node.id)}
                  actions={actionsFor(row.node)}
                  swipe={swipeFor(row.node)}
                  rowRef={(el) => {
                    if (el) rowEls.current.set(row.node.id, el);
                    else rowEls.current.delete(row.node.id);
                  }}
                  onFocus={() => setFocusId(row.node.id)}
                  onToggle={() => setExpanded(row.node.id, !row.expanded)}
                  onContextMenu={() => setMenuId(row.node.id)}
                  onRename={(value) => {
                    if (value !== null) commitRename(row.node, value);
                    else {
                      setRenamingId(null);
                      focusRow(row.node.id);
                    }
                  }}
                />
              ))}
            </ContextMenuTrigger>
            <ContextMenuContent className="w-52 rounded-xl p-1.5">
              {menuNode ? (
                actionsFor(menuNode).map((action) => (
                  <MenuEntry
                    key={action.label}
                    action={action}
                    kind="context"
                  />
                ))
              ) : (
                <>
                  <ContextMenuItem
                    onClick={() => startTransition(() => createRootDoc())}
                  >
                    <FilePlusIcon />
                    New doc
                  </ContextMenuItem>
                  <ContextMenuItem onClick={() => newFolder(null)}>
                    <FolderPlusIcon />
                    New folder
                  </ContextMenuItem>
                </>
              )}
            </ContextMenuContent>
          </ContextMenu>
        )}
        {dragging ? (
          // Drop here to move a doc back to the top level. Pointer-only
          // shortcut; keyboard users outdent with Alt+Left.
          <div
            data-drop-id="__root"
            data-drop-root=""
            className={cn(
              "mt-1 rounded-md border border-dashed px-2 py-2 text-center text-xs font-semibold text-muted-foreground",
              hint?.id === "__root" &&
                "border-sidebar-primary bg-sidebar-primary/10 text-sidebar-primary",
            )}
          >
            Drop here for top level
          </div>
        ) : null}
      </div>
      <DragGhost drag={drag} />
      <MoveDocDialog doc={moving} onClose={() => setMoving(null)} />
    </SidebarSection>
  );
}

/** Past this many rows the tree skips painting the ones off screen. */
const LAZY_ROWS = 50;

function TreeRow({
  row,
  lazy,
  active,
  selected,
  tabbable,
  needle,
  renaming,
  dragging,
  hint,
  pressProps,
  actions,
  swipe,
  rowRef,
  onFocus,
  onClickCapture,
  onToggle,
  onContextMenu,
  onRename,
}: {
  row: Row;
  lazy: boolean;
  active: boolean;
  /** Part of a multi-selection. */
  selected: boolean;
  tabbable: boolean;
  needle: string;
  renaming: boolean;
  dragging: boolean;
  hint: MovePlacement | null;
  pressProps: React.HTMLAttributes<HTMLElement>;
  actions: MenuAction[];
  swipe: { leading: SwipeAction[]; trailing: SwipeAction[] };
  rowRef: (el: HTMLElement | null) => void;
  onFocus: () => void;
  /** Turns Ctrl/⌘ and Shift clicks into selection. */
  onClickCapture: (event: React.MouseEvent) => void;
  onToggle: () => void;
  onContextMenu: () => void;
  /** The new title, or `null` when the rename was cancelled. */
  onRename: (value: string | null) => void;
}) {
  const { node, level, expandable, expanded } = row;
  const title = displayTitle(node.title);
  const indent = Math.min(level, MAX_INDENT_LEVEL) - 1;
  const cancelled = useRef(false);

  return (
    // Clips the swipe buttons; drop hints (desktop only) may overhang.
    <div
      role="none"
      className={cn(
        "relative overflow-hidden rounded-md md:overflow-visible",
        // Paint containment clips overhang, so the drop lines sit inside.
        lazy &&
          "[contain-intrinsic-size:auto_2.5rem] [content-visibility:auto]",
      )}
    >
      <SwipeLayer
        leading={renaming ? [] : swipe.leading}
        trailing={renaming ? [] : swipe.trailing}
      >
        <div
          ref={rowRef}
          role="treeitem"
          aria-level={level}
          aria-expanded={expandable ? expanded : undefined}
          aria-selected={active || selected}
          aria-label={title}
          tabIndex={tabbable ? 0 : -1}
          data-drop-id={node.id}
          {...(renaming ? {} : pressProps)}
          onFocus={onFocus}
          onClickCapture={renaming ? undefined : onClickCapture}
          onContextMenu={onContextMenu}
          className={cn(
            "group/row relative flex h-10 shrink-0 items-center rounded-lg pr-1 pl-1.5 text-sm font-normal text-sidebar-foreground outline-none md:h-7.5",
            "hover:bg-sidebar-hover hover:text-foreground",
            "focus-visible:ring-1 focus-visible:ring-sidebar-ring focus-visible:ring-inset",
            selected &&
              "bg-sidebar-primary/12 text-foreground hover:bg-sidebar-primary/16",
            active &&
              "bg-primary/12 font-semibold text-foreground hover:bg-primary/15",
            active && selected && "ring-1 ring-primary/40 ring-inset",
            dragging && "opacity-50",
            hint === "inside" && "bg-sidebar-primary/15",
            hint === "before" &&
              "before:absolute before:inset-x-1 before:top-0 before:h-0.5 before:rounded-full before:bg-sidebar-primary",
            hint === "after" &&
              "after:absolute after:inset-x-1 after:bottom-0 after:h-0.5 after:rounded-full after:bg-sidebar-primary",
          )}
        >
          {Array.from({ length: indent }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: guides are positional
              key={i}
              aria-hidden="true"
              // Each guide lines up under its ancestor's twistie.
              className="relative h-full w-3 shrink-0 transition-opacity before:absolute before:inset-y-0 before:left-2 before:w-px before:bg-sidebar-foreground/15 md:opacity-0 md:group-focus-within/tree:opacity-100 md:group-hover/tree:opacity-100"
            />
          ))}
          <span className="flex h-full w-4 shrink-0 items-center justify-center">
            {expandable ? (
              <button
                type="button"
                aria-hidden="true"
                tabIndex={-1}
                data-row-control=""
                onClick={onToggle}
                // On touch the hit area grows to 40px wide around the icon.
                className="relative flex size-full items-center justify-center text-muted-foreground after:absolute after:inset-y-0 after:-left-1 after:w-10 hover:text-foreground md:after:hidden"
              >
                <ChevronRightIcon
                  className={cn(
                    "size-3.5 transition-transform duration-(--motion-fast)",
                    expanded && "rotate-90",
                  )}
                />
              </button>
            ) : null}
          </span>
          <span className="pointer-events-none flex shrink-0 pr-1.5 pl-0.5">
            {node.folder ? <TreeFolderIcon open={expanded} /> : <TreeDocIcon />}
          </span>
          {renaming ? (
            <span className="flex min-w-0 flex-1 items-center">
              <input
                // biome-ignore lint/a11y/noAutofocus: the user just asked to rename
                autoFocus
                defaultValue={node.title === "untitled" ? "" : node.title}
                name="title"
                autoComplete="off"
                spellCheck={false}
                placeholder={node.folder ? "Folder name…" : "Untitled"}
                aria-label={`Rename ${title}`}
                maxLength={500}
                onFocus={(event) => {
                  cancelled.current = false;
                  event.currentTarget.select();
                }}
                onBlur={(event) => {
                  if (!cancelled.current) onRename(event.currentTarget.value);
                }}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === "Enter") {
                    event.preventDefault();
                    event.currentTarget.blur();
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    cancelled.current = true;
                    onRename(null);
                  }
                }}
                className="h-8 min-w-0 flex-1 rounded-sm bg-background px-1 text-base text-foreground ring-1 ring-sidebar-ring outline-none md:h-5.5 md:text-sm"
              />
            </span>
          ) : node.folder ? (
            // Like the VS Code explorer, a click on a folder opens or closes
            // it. Not a <button>, so a press on the name can still drag it;
            // the keyboard opens it with Enter on the treeitem.
            // biome-ignore lint/a11y/noStaticElementInteractions: see above
            // biome-ignore lint/a11y/useKeyWithClickEvents: see above
            <span
              title={title}
              onClick={onToggle}
              className="flex min-w-0 flex-1 cursor-default items-center self-stretch"
            >
              <span className="truncate">
                <Highlight text={title} needle={needle} />
              </span>
            </span>
          ) : (
            <Link
              href={`/app/docs/${node.id}`}
              title={title}
              tabIndex={-1}
              aria-current={active ? "page" : undefined}
              draggable={false}
              className="flex min-w-0 flex-1 items-center self-stretch outline-none"
            >
              <span className="truncate">
                <Highlight text={title} needle={needle} />
              </span>
            </Link>
          )}
          {renaming ? null : (
            <DropdownMenu>
              <DropdownMenuTrigger
                tabIndex={-1}
                data-row-control=""
                title="More actions"
                aria-label={`Actions for ${title}`}
                className={cn(
                  rowButtonClass,
                  "md:pointer-fine:hidden md:pointer-fine:group-hover/row:flex md:pointer-fine:data-popup-open:flex",
                )}
              >
                <MoreHorizontalIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="w-52 rounded-xl p-1.5"
              >
                {actions.map((action) => (
                  <MenuEntry
                    key={action.label}
                    action={action}
                    kind="dropdown"
                  />
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </SwipeLayer>
    </div>
  );
}

/** Bolds the part of a title the filter matched. */
function Highlight({ text, needle }: { text: string; needle: string }) {
  const at = needle ? text.toLowerCase().indexOf(needle) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="bg-transparent font-semibold text-foreground">
        {text.slice(at, at + needle.length)}
      </mark>
      {text.slice(at + needle.length)}
    </>
  );
}

export function SidebarDocsSkeleton() {
  return (
    <SidebarSection label="Documents" href="/app/docs" icon={FilesIcon} heading>
      <SidebarLinksSkeleton />
    </SidebarSection>
  );
}
