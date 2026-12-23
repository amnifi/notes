"use client";

import { Table, TableKit } from "@tiptap/extension-table";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { CellSelection, TableMap } from "@tiptap/pm/tables";
import { Decoration, DecorationSet, type NodeView } from "@tiptap/pm/view";
import {
  type ChainedCommands,
  type Editor,
  ReactRenderer,
  useEditorState,
} from "@tiptap/react";
import {
  BetweenHorizontalEndIcon,
  BetweenHorizontalStartIcon,
  BetweenVerticalEndIcon,
  BetweenVerticalStartIcon,
  EllipsisIcon,
  PlusIcon,
  SparkleIcon,
  Table2Icon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import { cn } from "@/lib/utils";

type ChromeProps = {
  editor: Editor;
  node: ProseMirrorNode;
  getPos: () => number | undefined;
};

/** Where the table around the cursor starts, if the cursor is in one. */
function cursorTable(editor: Editor) {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.spec.tableRole === "table") {
      return $from.before(depth);
    }
  }
  return null;
}

/** Columns and rows, not counting the header row. */
export function tableSize(node: ProseMirrorNode) {
  const map = TableMap.get(node);
  const first = node.firstChild;
  let header = first !== null && first.childCount > 0;
  first?.forEach((cell) => {
    if (cell.type.spec.tableRole !== "header_cell") header = false;
  });
  return {
    rows: map.height - (header ? 1 : 0),
    columns: map.width,
    header,
  };
}

/**
 * Runs a table command on this table. With the cursor already in it the
 * command acts there; from elsewhere, or with `end`, it acts on the last cell.
 */
function inTable(
  { editor, getPos }: Pick<ChromeProps, "editor" | "getPos">,
  run: (chain: ChainedCommands) => ChainedCommands,
  end = false,
) {
  const pos = getPos();
  if (pos === undefined) return;
  const here = cursorTable(editor) === pos;
  run(
    editor
      .chain()
      .focus(undefined, { scrollIntoView: false })
      .command(({ tr }) => {
        if (here && !end) return true;
        const table = tr.doc.nodeAt(pos);
        if (!table) return false;
        const cells = TableMap.get(table).map;
        const last = pos + 1 + cells[cells.length - 1];
        tr.setSelection(TextSelection.near(tr.doc.resolve(last + 1)));
        return true;
      }),
  ).run();
}

function useEditable(editor: Editor) {
  return useEditorState({
    editor,
    selector: ({ editor }) => editor.isEditable,
  });
}

/** Tile and title bar. Markdown tables have no name, so none is made up. */
function TableHeadBar({ editor, node, getPos }: ChromeProps) {
  const editable = useEditable(editor);
  const { rows, columns, header } = tableSize(node);
  // Only the last row or column can't go; a lone header row can.
  const lastRow = rows + (header ? 1 : 0) <= 1;
  const lastColumn = columns <= 1;
  const context = { editor, getPos };
  // What the open question is about. A phone has no Ctrl+Z, so there a row or
  // column asks too; with a keyboard only the whole table does.
  const [asking, setAsking] = useState<"row" | "column" | "table" | null>(null);
  const finePointer = useFinePointer();
  function remove(what: "row" | "column" | "table") {
    inTable(context, (chain) =>
      what === "row"
        ? chain.deleteRow()
        : what === "column"
          ? chain.deleteColumn()
          : chain.deleteTable(),
    );
  }
  return (
    <>
      <span
        aria-hidden="true"
        className="relative grid size-7 shrink-0 place-items-center rounded-lg bg-table-accent-soft text-table-accent"
      >
        <Table2Icon className="size-4" />
        <SparkleIcon className="absolute -top-1 -right-1 size-2.5 fill-current text-table-spark" />
      </span>
      <span className="text-xs font-extrabold text-foreground">Table</span>
      {editable ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="ms-auto size-10 text-muted-foreground hover:bg-table-accent-soft hover:text-table-accent sm:size-7"
                aria-label="Table actions"
                title="Table actions"
              />
            }
          >
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem
              className="min-h-10 md:min-h-8"
              onClick={() => inTable(context, (chain) => chain.addRowBefore())}
            >
              <BetweenHorizontalStartIcon />
              Add row above
            </DropdownMenuItem>
            <DropdownMenuItem
              className="min-h-10 md:min-h-8"
              onClick={() => inTable(context, (chain) => chain.addRowAfter())}
            >
              <BetweenHorizontalEndIcon />
              Add row below
            </DropdownMenuItem>
            <DropdownMenuItem
              className="min-h-10 md:min-h-8"
              onClick={() =>
                inTable(context, (chain) => chain.addColumnBefore())
              }
            >
              <BetweenVerticalStartIcon />
              Add column left
            </DropdownMenuItem>
            <DropdownMenuItem
              className="min-h-10 md:min-h-8"
              onClick={() =>
                inTable(context, (chain) => chain.addColumnAfter())
              }
            >
              <BetweenVerticalEndIcon />
              Add column right
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem
              className="min-h-10 md:min-h-8"
              checked={header}
              onCheckedChange={() =>
                inTable(context, (chain) => chain.toggleHeaderRow())
              }
            >
              Header row
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="min-h-10 md:min-h-8"
              disabled={lastRow}
              onClick={() => (finePointer ? remove("row") : setAsking("row"))}
            >
              <XIcon />
              Delete row
            </DropdownMenuItem>
            <DropdownMenuItem
              className="min-h-10 md:min-h-8"
              disabled={lastColumn}
              onClick={() =>
                finePointer ? remove("column") : setAsking("column")
              }
            >
              <XIcon />
              Delete column
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              className="min-h-10 md:min-h-8"
              onClick={() => setAsking("table")}
            >
              <Trash2Icon />
              Delete table
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
        title={`Delete this ${asking ?? "table"}?`}
        description={`The ${asking ?? "table"} and everything in it will be removed from the page.${finePointer ? " Ctrl+Z brings it back." : ""}`}
        confirmLabel={`Delete ${asking ?? "table"}`}
        onConfirm={async () => {
          if (asking) remove(asking);
          editor.commands.focus();
          return undefined;
        }}
      />
    </>
  );
}

const footButton =
  "flex h-10 items-center gap-1 rounded-full px-2.5 text-xs font-bold transition-colors outline-none hover:bg-table-accent-soft hover:text-table-accent focus-visible:ring-3 focus-visible:ring-ring/40 sm:h-7.5 [&_svg]:size-3.5";

/** Adds to the end of the table, and says how big it is. */
function TableFootBar({ editor, node, getPos }: ChromeProps) {
  const editable = useEditable(editor);
  const { rows, columns } = tableSize(node);
  const context = { editor, getPos };
  return (
    <>
      {editable ? (
        <>
          <button
            type="button"
            aria-label="Add row"
            className={cn(
              footButton,
              "bg-table-accent-soft font-extrabold text-table-accent",
            )}
            onClick={() =>
              inTable(context, (chain) => chain.addRowAfter(), true)
            }
          >
            <PlusIcon aria-hidden="true" />
            Row
          </button>
          <button
            type="button"
            aria-label="Add column"
            className={cn(footButton, "text-muted-foreground")}
            onClick={() =>
              inTable(context, (chain) => chain.addColumnAfter(), true)
            }
          >
            <PlusIcon aria-hidden="true" />
            Column
          </button>
        </>
      ) : null}
      <span className="ms-auto p-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
        {rows} {rows === 1 ? "row" : "rows"} · {columns}{" "}
        {columns === 1 ? "column" : "columns"}
      </span>
    </>
  );
}

/** The table inside its frame; only the rows are editable content. */
class FramedTableView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private head: ReactRenderer;
  private foot: ReactRenderer;
  private node: ProseMirrorNode;

  constructor(
    node: ProseMirrorNode,
    editor: Editor,
    getPos: () => number | undefined,
  ) {
    this.node = node;
    const props = { editor, node, getPos };
    this.dom = document.createElement("div");
    this.dom.className = "table-frame";
    this.head = new ReactRenderer(TableHeadBar, {
      editor,
      props,
      className:
        "flex min-h-13 items-center gap-2.5 border-b px-3 py-2 select-none",
    });
    this.foot = new ReactRenderer(TableFootBar, {
      editor,
      props,
      className:
        "flex flex-wrap items-center gap-1.5 border-t px-2.5 py-2 select-none",
    });
    this.head.element.contentEditable = "false";
    this.foot.element.contentEditable = "false";

    const wrapper = document.createElement("div");
    wrapper.className = "tableWrapper";
    const table = document.createElement("table");
    this.contentDOM = document.createElement("tbody");
    table.append(this.contentDOM);
    wrapper.append(table);
    this.dom.append(this.head.element, wrapper, this.foot.element);
  }

  update(node: ProseMirrorNode) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.head.updateProps({ node });
    this.foot.updateProps({ node });
    return true;
  }

  private inChrome(target: EventTarget | Node | null) {
    return (
      target instanceof Node &&
      (this.head.element.contains(target) || this.foot.element.contains(target))
    );
  }

  /** The bars' own clicks and keys are theirs, not the editor's. */
  stopEvent(event: Event) {
    return this.inChrome(event.target);
  }

  ignoreMutation(mutation: MutationRecord | { type: "selection" }) {
    return (
      mutation.type !== "selection" &&
      !this.contentDOM.contains(mutation.target)
    );
  }

  destroy() {
    this.head.destroy();
    this.foot.destroy();
  }
}

const activeCellKey = new PluginKey("tableActiveCell");

/** Marks the cell holding the cursor, the table's visible focus. */
function activeCell(editor: Editor) {
  return new Plugin({
    key: activeCellKey,
    props: {
      decorations({ doc, selection }) {
        if (!editor.isEditable || selection instanceof CellSelection) {
          return null;
        }
        const { $from } = selection;
        for (let depth = $from.depth; depth > 0; depth--) {
          const role = $from.node(depth).type.spec.tableRole;
          if (role === "cell" || role === "header_cell") {
            const from = $from.before(depth);
            return DecorationSet.create(doc, [
              Decoration.node(from, from + $from.node(depth).nodeSize, {
                class: "table-cell-active",
              }),
            ]);
          }
        }
        return null;
      },
    },
  });
}

/**
 * Markdown tables in a frame. Add and remove rows and columns, toggle the
 * header row, delete the table; no merge, split or sort: notes are saved as
 * Markdown, whose tables have no cell spans, so those wouldn't come back.
 */
const FramedTable = Table.extend({
  addNodeView() {
    return ({ node, editor, getPos }) => {
      // Tiptap builds views once `EditorContent` holds the portals.
      if (!("contentComponent" in editor) || !editor.contentComponent) {
        return {} as NodeView;
      }
      return new FramedTableView(node, editor as Editor, getPos);
    };
  },
  addProseMirrorPlugins() {
    return [...(this.parent?.() ?? []), activeCell(this.editor as Editor)];
  },
});

export const NoteTable = [FramedTable, TableKit.configure({ table: false })];
