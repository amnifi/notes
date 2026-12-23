import assert from "node:assert/strict";
import { test } from "node:test";
import { balanceBranches, type Edge, type Shape } from "./mermaid-polish";

function shape(
  x: number,
  y: number,
  width: number,
  height: number,
  decision = false,
) {
  const attrs = new Map([["transform", `translate(${x}, ${y})`]]);
  return {
    decision,
    element: {
      getAttribute: (name: string) => attrs.get(name) ?? null,
      setAttribute: (name: string, value: string) => attrs.set(name, value),
    },
    box: {
      left: x - width / 2,
      right: x + width / 2,
      top: y - height / 2,
      bottom: y + height / 2,
    },
  } as unknown as Shape;
}

/** Start, a decision, and a pair of outcomes bunched to the right of centre. */
function chart() {
  return new Map([
    ["B", shape(300, 200, 140, 140, true)],
    ["C", shape(240, 400, 100, 50)],
    ["D", shape(370, 400, 120, 50)],
  ]);
}

const edge = (from: string, to: string, text = "") =>
  ({ from, to, text, label: null, element: null }) as unknown as Edge;

test("outcomes move when every edge touching them can follow", () => {
  const shapes = chart();
  balanceBranches(shapes, [
    edge("B", "C", "Yes"),
    edge("B", "D", "No"),
    edge("D", "B"),
  ]);
  const left = shapes.get("C")?.box;
  const right = shapes.get("D")?.box;
  assert.ok(left && right);
  assert.equal((left.left + left.right + right.left + right.right) / 4, 300);
  assert.ok((left.left + left.right) / 2 < 230, "clears the left corner");
});

test("a labelled return edge keeps the outcomes where Mermaid put them", () => {
  const shapes = chart();
  balanceBranches(shapes, [
    edge("B", "C", "Yes"),
    edge("B", "D", "No"),
    edge("D", "B", "Retry"),
  ]);
  assert.equal(shapes.get("C")?.box.left, 190);
  assert.equal(shapes.get("D")?.box.left, 310);
  assert.equal(
    shapes.get("D")?.element.getAttribute("transform"),
    "translate(370, 400)",
  );
});

test("an outcome wired to anything else stays put", () => {
  const shapes = chart();
  shapes.set("E", shape(370, 520, 100, 50));
  balanceBranches(shapes, [
    edge("B", "C", "Yes"),
    edge("B", "D", "No"),
    edge("D", "E"),
  ]);
  assert.equal(shapes.get("D")?.box.left, 310);
});
