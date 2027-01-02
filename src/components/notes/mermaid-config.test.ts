import assert from "node:assert/strict";
import { test } from "node:test";
import {
  diagramLabel,
  errorLine,
  flowchartCss,
  isVertical,
  mermaidConfig,
  naturalWidth,
} from "./mermaid-config";

const colors = {
  background: "#ffffff",
  foreground: "#15121f",
  muted: "#66627a",
  border: "#eceaf3",
  connector: "#7d7690",
  outline: "#8a72e6",
  soft: "#f1edff",
  dark: false,
};

test("names the diagram types Mermaid reports", () => {
  assert.equal(diagramLabel("flowchart-v2"), "Flowchart");
  assert.equal(diagramLabel("sequence"), "Sequence");
  assert.equal(diagramLabel("er"), "Entity relationship");
  assert.equal(diagramLabel("gitGraph"), "Git graph");
  assert.equal(diagramLabel("somethingNew"), "Diagram");
  assert.equal(diagramLabel(undefined), "Diagram");
});

test("keeps strict security and the Mermaid renderer's base theme", () => {
  const config = mermaidConfig(colors);
  assert.equal(config.securityLevel, "strict");
  assert.equal(config.theme, "base");
  assert.equal(config.suppressErrorRendering, true);
});

test("derived chart fills start from a colour that isn't the page", () => {
  const { themeVariables } = mermaidConfig(colors);
  assert.notEqual(themeVariables?.primaryColor, colors.background);
  assert.equal(themeVariables?.mainBkg, colors.background);
  assert.equal(themeVariables?.lineColor, colors.connector);
});

test("the editor can identify Mermaid's flowchart shapes, arrows and labels", async () => {
  const { default: mermaid } = await import("mermaid");
  mermaid.initialize(mermaidConfig(colors));
  const { svg, diagramType, warnings } = await mermaid.render(
    "chart",
    "flowchart TD\n A{Ready?} -->|Yes| B[Done]",
  );
  assert.deepEqual(warnings, []);
  assert.match(diagramType, /^flowchart/);
  assert.match(svg, /class="node [^"]*" data-id="A"[^>]*><polygon/);
  assert.match(svg, /class="edge flowchart-link [^"]*" data-id="L_A_B_0"/);
  assert.match(svg, /<path class="marker"/);
  assert.match(svg, /class="edgeLabel" data-id="L_A_B_0"/);
  assert.doesNotMatch(svg, /foreignObject/);
});

test("scopes the flowchart finish to its SVG", () => {
  const css = flowchartCss("chart");
  assert.ok(css.startsWith("#chart {"));
  assert.doesNotMatch(css, /!important/);
  assert.doesNotMatch(css, /\.flowchart-link\s*\{[^}]*fill/);
});

test("knows which charts run top-down", () => {
  assert.equal(isVertical("flowchart TD\n  A-->B"), true);
  assert.equal(isVertical("graph TB\n  A-->B"), true);
  assert.equal(isVertical("flowchart\n  A-->B"), true);
  assert.equal(isVertical("flowchart LR\n  A-->B"), false);
});

test("reads a natural width and a parser error's first line", () => {
  assert.equal(naturalWidth('<svg viewBox="-8 0 412.5 300">'), 412.5);
  assert.equal(naturalWidth("<svg>"), null);
  assert.equal(
    errorLine(new Error("Parse error on line 2:\n^^^")),
    "Parse error on line 2:",
  );
});
