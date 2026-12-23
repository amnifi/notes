import assert from "node:assert/strict";
import { test } from "node:test";
import { type Node as PMNode, Schema } from "@tiptap/pm/model";
import { AllSelection, EditorState, TextSelection } from "@tiptap/pm/state";
import { unwrapPartialQuotes } from "./clipboard-slice";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "inline*" },
    blockquote: { group: "block", content: "block+", defining: true },
    calloutTitle: { content: "inline*", defining: true },
    callout: {
      group: "block",
      content: "calloutTitle block*",
      defining: true,
    },
    text: { group: "inline" },
  },
});
const n = schema.nodes;
const p = (text: string) => n.paragraph.create(null, schema.text(text));
const title = (text: string) =>
  n.calloutTitle.create(null, text ? schema.text(text) : null);
const doc = (...nodes: PMNode[]) => n.doc.create(null, nodes);

/** Copy from the start of `from` (or `skip` into it) to the end of `to`. */
function copy(node: PMNode, from: string, to: string, skip = 0) {
  let start = -1;
  let end = -1;
  node.descendants((child, pos) => {
    if (child.text === from) start = pos + skip;
    if (child.text === to) end = pos + to.length;
  });
  const selection = TextSelection.create(node, start, end);
  const slice = unwrapPartialQuotes(selection.content(), selection);
  // The open depths must fit the content.
  let open = slice.content.firstChild;
  for (let i = 1; i < slice.openStart; i++) open = open?.firstChild ?? null;
  assert.ok(slice.openStart === 0 || open);
  open = slice.content.lastChild;
  for (let i = 1; i < slice.openEnd; i++) open = open?.lastChild ?? null;
  assert.ok(slice.openEnd === 0 || open);
  return slice.toString();
}

const callout = n.callout.create(null, [title("T"), p("one"), p("two")]);
const page = doc(p("before"), callout, p("after"));

test("one line of a callout copies alone", () => {
  assert.equal(copy(page, "one", "one"), '<paragraph("one")>(1,1)');
  assert.equal(copy(page, "two", "two", 1), '<paragraph("wo")>(1,1)');
  assert.equal(copy(page, "T", "T"), '<paragraph("T")>(1,1)');
});

test("several lines, or the title and a line, lose the callout", () => {
  assert.equal(
    copy(page, "one", "two"),
    '<paragraph("one"), paragraph("two")>(1,1)',
  );
  assert.equal(
    copy(page, "T", "one"),
    '<paragraph("T"), paragraph("one")>(1,1)',
  );
});

test("a whole callout keeps its wrapper", () => {
  const whole =
    'callout(calloutTitle("T"), paragraph("one"), paragraph("two"))';
  assert.equal(copy(page, "T", "two"), `<${whole}>(2,2)`);
  assert.equal(
    copy(page, "before", "after"),
    `<paragraph("before"), ${whole}, paragraph("after")>(1,1)`,
  );
  const state = EditorState.create({ doc: doc(callout) });
  const all = new AllSelection(state.doc);
  assert.equal(
    unwrapPartialQuotes(all.content(), all).toString(),
    `<${whole}>(0,0)`,
  );
});

test("a selection running in or out of a callout", () => {
  assert.equal(
    copy(page, "before", "one"),
    '<paragraph("before"), paragraph("T"), paragraph("one")>(1,1)',
  );
  assert.equal(
    copy(page, "two", "after"),
    '<paragraph("two"), paragraph("after")>(1,1)',
  );
});

test("quotes, nested and not", () => {
  const quote = n.blockquote.create(null, [p("a"), p("b")]);
  assert.equal(copy(doc(quote), "a", "a"), '<paragraph("a")>(1,1)');
  assert.equal(
    copy(doc(quote), "a", "b"),
    '<blockquote(paragraph("a"), paragraph("b"))>(2,2)',
  );
  const nested = doc(n.callout.create(null, [title("T"), p("x"), quote]));
  assert.equal(copy(nested, "b", "b"), '<paragraph("b")>(1,1)');
  assert.equal(
    copy(nested, "a", "b"),
    '<blockquote(paragraph("a"), paragraph("b"))>(2,2)',
  );
  assert.equal(copy(nested, "x", "a"), '<paragraph("x"), paragraph("a")>(1,1)');
});

test("an empty title leaves no blank line", () => {
  const bare = doc(p("z"), n.callout.create(null, [title(""), p("x"), p("y")]));
  assert.equal(copy(bare, "z", "x"), '<paragraph("z"), paragraph("x")>(1,1)');
});
