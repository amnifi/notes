import { Fragment, type Node as PMNode, Slice } from "@tiptap/pm/model";
import type { Selection } from "@tiptap/pm/state";

const wrappers = new Set(["blockquote", "callout"]);

/** Children of a quote or callout, with a callout's title as a plain line. */
function unwrap(node: PMNode) {
  const children: PMNode[] = [];
  let droppedTitle = false;
  node.forEach((child) => {
    if (child.type.name !== "calloutTitle") children.push(child);
    else if (child.content.size === 0) droppedTitle = true;
    else {
      children.push(
        node.type.schema.nodes.paragraph.create(null, child.content),
      );
    }
  });
  return { children, droppedTitle };
}

/**
 * Take off the quotes and callouts a selection only partly covers, so copying
 * a line from inside one gives that line alone. Those selected from start to
 * end stay as they are.
 */
export function unwrapPartialQuotes(slice: Slice, selection: Selection) {
  let { content, openStart, openEnd } = slice;
  const { $from, $to } = selection;

  /** Whether `node` is a wrapper cut short of the one around `$pos`. */
  const isPartial = (
    node: PMNode | null | undefined,
    $pos: typeof $from,
    depth: number,
  ): node is PMNode =>
    !!node &&
    wrappers.has(node.type.name) &&
    depth <= $pos.depth &&
    $pos.node(depth).type === node.type &&
    node.nodeSize < $pos.node(depth).nodeSize;

  for (let depth = 1; openStart > 0; depth++) {
    const first = content.firstChild;
    if (!isPartial(first, $from, depth)) break;
    // Both ends are in this one, so it comes off both.
    const only = content.childCount === 1;
    const { children, droppedTitle } = unwrap(first);
    content = Fragment.from(children).append(content.cut(first.nodeSize));
    openStart--;
    if (only) openEnd = Math.max(0, openEnd - 1);
    if (droppedTitle) {
      openStart = content.firstChild?.isTextblock ? 1 : 0;
      break;
    }
  }

  // Levels already taken off both ends leave the end that much deeper.
  for (let depth = $to.depth - openEnd + 1; openEnd > 0; depth++) {
    const last = content.lastChild;
    if (!isPartial(last, $to, depth)) break;
    const { children, droppedTitle } = unwrap(last);
    const only = content.childCount === 1;
    content = content
      .cut(0, content.size - last.nodeSize)
      .append(Fragment.from(children));
    openEnd--;
    if (only) openStart = Math.max(0, openStart - 1);
    if (droppedTitle && children.length === 0) {
      openEnd = content.lastChild?.isTextblock ? 1 : 0;
      break;
    }
  }

  return content === slice.content
    ? slice
    : new Slice(content, openStart, openEnd);
}
