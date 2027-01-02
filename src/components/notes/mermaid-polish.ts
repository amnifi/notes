/** Finish on a flowchart Mermaid already laid out, in live SVG coordinates. */

type Box = { left: number; right: number; top: number; bottom: number };
export type Shape = { element: SVGGElement; box: Box; decision: boolean };
export type Edge = {
  element: SVGPathElement;
  from: string;
  to: string;
  text: string;
  label: Element | null;
};

const CORNER = 9;
/** How far a return loop drops below the lowest node it joins. */
const LOOP_DROP = 28;
/** Clear space between a decision's corner and a branch running down. */
const BRANCH_GAP = 28;
const YES = /^(yes|y|true|ok|pass(ed)?|success)$/i;
const NO = /^(no|n|false|fail(ed)?|error)$/i;

const centre = (box: Box) => ({
  x: (box.left + box.right) / 2,
  y: (box.top + box.bottom) / 2,
});

/** Mermaid's sharp diamond as a path with soft corners. */
function softenDiamond(polygon: SVGPolygonElement) {
  const points = Array.from(polygon.points, ({ x, y }) => ({ x, y }));
  if (points.length !== 4) return false;
  let d = "";
  points.forEach((point, index) => {
    const toward = (other: { x: number; y: number }) => {
      const length = Math.hypot(other.x - point.x, other.y - point.y);
      const share = Math.min(CORNER / length, 0.5);
      return {
        x: point.x + (other.x - point.x) * share,
        y: point.y + (other.y - point.y) * share,
      };
    };
    const from = toward(points[(index + 3) % 4]);
    const to = toward(points[(index + 1) % 4]);
    d += `${index ? "L" : "M"}${from.x} ${from.y}Q${point.x} ${point.y} ${to.x} ${to.y}`;
  });
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  for (const { name, value } of Array.from(polygon.attributes)) {
    if (name !== "points") path.setAttribute(name, value);
  }
  path.setAttribute("d", `${d}Z`);
  polygon.replaceWith(path);
  return true;
}

/**
 * A shape's box in the SVG's own coordinates. `getBBox` ignores the shape's
 * and its parents' transforms, and diamonds carry one of their own.
 */
function boxOf(svg: SVGSVGElement, shape: SVGGraphicsElement): Box | null {
  const root = svg.getScreenCTM();
  const own = shape.getScreenCTM();
  if (!root || !own) return null;
  const toRoot = root.inverse().multiply(own);
  const { x, y, width, height } = shape.getBBox();
  const left = toRoot.a * x + toRoot.c * y + toRoot.e;
  const top = toRoot.b * x + toRoot.d * y + toRoot.f;
  return {
    left,
    top,
    right: left + width * toRoot.a,
    bottom: top + height * toRoot.d,
  };
}

function readShapes(svg: SVGSVGElement) {
  const shapes = new Map<string, Shape>();
  for (const element of svg.querySelectorAll<SVGGElement>("g.node")) {
    const name = element.dataset.id;
    const shape = element.querySelector<SVGGraphicsElement>(
      ":scope > :is(rect, polygon, path, circle, ellipse)",
    );
    if (!name || !shape) continue;
    shape.classList.add("label-container");
    const box = boxOf(svg, shape);
    if (!box) continue;
    const decision = shape instanceof SVGPolygonElement && softenDiamond(shape);
    if (decision) element.classList.add("diagram-decision");
    shapes.set(name, { element, decision, box });
  }
  return shapes;
}

/** Slides a node sideways, shape, label and all. */
function slide(shape: Shape, by: number) {
  const offset = /translate\(\s*([-\d.]+)[ ,]+([-\d.]+)/.exec(
    shape.element.getAttribute("transform") ?? "",
  );
  if (!offset) return false;
  shape.element.setAttribute(
    "transform",
    `translate(${Number(offset[1]) + by}, ${offset[2]})`,
  );
  shape.box.left += by;
  shape.box.right += by;
  return true;
}

/** Grows the canvas around whatever moved or dropped outside it. */
function fitViewBox(
  svg: SVGSVGElement,
  shapes: Map<string, Shape>,
  bottom: number,
) {
  const view = svg.viewBox.baseVal;
  let left = view.x;
  let right = view.x + view.width;
  for (const { box } of shapes.values()) {
    left = Math.min(left, box.left - 8);
    right = Math.max(right, box.right + 8);
  }
  const lowest = Math.max(view.y + view.height, bottom);
  svg.setAttribute(
    "viewBox",
    `${left} ${view.y} ${right - left} ${lowest - view.y}`,
  );
  svg.style.maxWidth = `${right - left}px`;
}

/** `L_A_B_0` as its two node names; names may hold underscores themselves. */
function edgeEnds(id: string, shapes: Map<string, Shape>) {
  const middle = /L_(.+)_\d+$/.exec(id)?.[1];
  if (!middle) return null;
  for (const from of shapes.keys()) {
    if (!middle.startsWith(`${from}_`)) continue;
    const to = middle.slice(from.length + 1);
    if (shapes.has(to)) return { from, to };
  }
  return null;
}

/** Whether a straight run clears every node but the ones it joins. */
function clear(
  shapes: Map<string, Shape>,
  skip: string[],
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  const run = {
    left: Math.min(a.x, b.x) - 6,
    right: Math.max(a.x, b.x) + 6,
    top: Math.min(a.y, b.y) - 6,
    bottom: Math.max(a.y, b.y) + 6,
  };
  for (const [name, { box }] of shapes) {
    if (skip.includes(name)) continue;
    if (
      run.left < box.right &&
      run.right > box.left &&
      run.top < box.bottom &&
      run.bottom > box.top
    ) {
      return false;
    }
  }
  return true;
}

/** A decision's side branch: out of its corner, across, then down. */
function planBranch(shapes: Map<string, Shape>, from: string, to: string) {
  const source = shapes.get(from)?.box;
  const target = shapes.get(to)?.box;
  if (!source || !target) return null;
  const start = centre(source);
  const end = centre(target);
  // Straight below the diamond, or too close to clear its corner.
  if (end.x > source.left && end.x < source.right) return null;
  if (target.top <= start.y) return null;
  const corner = {
    x: end.x < start.x ? source.left : source.right,
    y: start.y,
  };
  const elbow = { x: end.x, y: start.y };
  const tip = { x: end.x, y: target.top };
  const ends = [from, to];
  if (!clear(shapes, ends, corner, elbow) || !clear(shapes, ends, elbow, tip)) {
    return null;
  }
  return {
    d: `M${corner.x} ${corner.y}H${elbow.x}V${tip.y}`,
    label: { x: elbow.x, y: (elbow.y + tip.y) / 2 + 24 },
  };
}

/** A return to an earlier node: under both, then up into its bottom point. */
function planLoop(shapes: Map<string, Shape>, from: string, to: string) {
  const source = shapes.get(from)?.box;
  const target = shapes.get(to)?.box;
  if (!source || !target) return null;
  const start = { x: centre(source).x, y: source.bottom };
  const x = centre(target).x;
  const y = Math.max(source.bottom, target.bottom) + LOOP_DROP;
  const ends = [from, to];
  if (
    !clear(shapes, ends, start, { x: start.x, y }) ||
    !clear(shapes, ends, { x: start.x, y }, { x, y }) ||
    !clear(shapes, ends, { x, y }, { x, y: target.bottom })
  ) {
    return null;
  }
  return {
    d: `M${start.x} ${start.y}V${y}H${x}V${target.bottom}`,
    bottom: y + 8,
  };
}

/**
 * Sets a decision's two outcomes evenly either side of it, which Mermaid's
 * layout won't when a return loop pulls one in. Mermaid's own paths don't
 * follow a moved node, so the outcomes move only if every edge touching them
 * gets a new route; otherwise they go back, and Mermaid's drawing stands.
 */
export function balanceBranches(shapes: Map<string, Shape>, edges: Edge[]) {
  for (const [name, decision] of shapes) {
    if (!decision.decision) continue;
    const out = edges.filter(({ from, to }) => {
      const target = shapes.get(to);
      return from === name && target && target.box.top > decision.box.top;
    });
    if (out.length !== 2) continue;
    const pair = out.map(({ to }) => to);
    const free = pair.every((child) =>
      edges.every(
        ({ from, to }) =>
          (from !== child && to !== child) ||
          (from === name && to === child) ||
          (from === child && to === name),
      ),
    );
    const [first, second] = pair
      .map((child) => shapes.get(child))
      .sort((a, b) => (a?.box.left ?? 0) - (b?.box.left ?? 0));
    if (!free || !first || !second) continue;
    const middle = centre(decision.box).x;
    const half = (decision.box.right - decision.box.left) / 2;
    const widest = Math.max(
      first.box.right - first.box.left,
      second.box.right - second.box.left,
    );
    const reach = Math.max(half + BRANCH_GAP, widest / 2 + BRANCH_GAP);
    const moves = [
      { shape: first, by: middle - reach - centre(first.box).x },
      { shape: second, by: middle + reach - centre(second.box).x },
    ];
    for (const { shape, by } of moves) slide(shape, by);
    const routed = edges.every(
      ({ from, to, text }) =>
        !(pair.includes(from) || pair.includes(to)) ||
        (from === name
          ? planBranch(shapes, from, to)
          : !text && planLoop(shapes, from, to)),
    );
    if (!routed) for (const { shape, by } of moves) slide(shape, -by);
  }
}

/** Mermaid 13 draws a separate triangle. Attach it to the line instead
 * so it follows the endpoint when we balance a branch or reroute a loop. */
function openArrowheads(svg: SVGSVGElement) {
  const marker = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "marker",
  );
  marker.id = `${svg.id}-arrow`;
  marker.classList.add("diagram-arrow");
  marker.setAttribute("orient", "auto");
  marker.setAttribute("markerUnits", "userSpaceOnUse");
  marker.setAttribute("markerWidth", "10");
  marker.setAttribute("markerHeight", "10");
  marker.setAttribute("refX", "9");
  marker.setAttribute("refY", "5");
  const arrow = document.createElementNS("http://www.w3.org/2000/svg", "path");
  arrow.setAttribute("d", "M1 1L9 5L1 9");
  marker.append(arrow);
  svg.prepend(marker);
  for (const group of svg.querySelectorAll("g.flowchart-link")) {
    const tip = group.querySelector("path.marker");
    if (!tip) continue;
    const line = group.querySelector("path:not(.marker)");
    const point = /^M([-\d.]+,[-\d.]+)L[-\d.,]+L[-\d.,]+Z$/.exec(
      tip.getAttribute("d") ?? "",
    );
    if (!line || !point || group.querySelectorAll(".marker").length !== 1)
      return false;
    line.setAttribute("d", `${line.getAttribute("d")}L${point[1]}`);
    line.setAttribute("marker-end", `url(#${marker.id})`);
    tip.remove();
  }
  return true;
}

/**
 * Classes for what a flowchart's text and shape mean, and orthogonal routes
 * where they fit. The drawing stays Mermaid's: only top-down charts without
 * subgraphs get new routes, and an edge that would cross a node, or one that
 * carries a label on a return loop, keeps Mermaid's own path.
 */
export function polishFlowchart(svg: SVGSVGElement, vertical: boolean) {
  const shapes = readShapes(svg);
  let canRoute = openArrowheads(svg);
  const edges: Edge[] = [];
  for (const group of svg.querySelectorAll<SVGGElement>("g.flowchart-link")) {
    const dataId = group.dataset.id ?? "";
    const ends = edgeEnds(dataId, shapes);
    const element = group.querySelector<SVGPathElement>("path:not(.marker)");
    if (!ends || !element || group.querySelector(".marker")) {
      canRoute = false;
      continue;
    }
    const label = svg.querySelector<SVGGElement>(
      `.edgeLabel[data-id="${CSS.escape(dataId)}"]`,
    );
    edges.push({
      ...ends,
      element,
      text: label?.textContent?.trim() ?? "",
      label,
    });
  }

  const entered = new Set(edges.map(({ to }) => to));
  for (const { to, text, label } of edges) {
    if (YES.test(text)) {
      label?.classList.add("diagram-yes");
      shapes.get(to)?.element.classList.add("diagram-success");
    } else if (NO.test(text)) {
      label?.classList.add("diagram-no");
    }
  }
  if (edges.length > 0) {
    for (const [name, { element }] of shapes) {
      if (!entered.has(name)) element.classList.add("diagram-start");
    }
  }

  if (!canRoute || !vertical || svg.querySelector(".cluster")) return;
  balanceBranches(shapes, edges);
  let bottom = 0;
  for (const { element, from, to, text, label } of edges) {
    const source = shapes.get(from);
    const target = shapes.get(to);
    if (!source || !target) continue;
    if (centre(target.box).y < centre(source.box).y) {
      const loop = text ? null : planLoop(shapes, from, to);
      if (loop) {
        element.setAttribute("d", loop.d);
        bottom = Math.max(bottom, loop.bottom);
      }
    } else if (source.decision) {
      const branch = planBranch(shapes, from, to);
      if (branch) {
        element.setAttribute("d", branch.d);
        if (label instanceof SVGGElement) {
          const box = label.getBBox();
          const dx = branch.label.x - box.x - box.width / 2;
          const dy = branch.label.y - box.y - box.height / 2;
          label.setAttribute("transform", `translate(${dx}, ${dy})`);
        }
      }
    }
  }
  fitViewBox(svg, shapes, bottom);
}
