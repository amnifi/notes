import assert from "node:assert/strict";
import { test } from "node:test";
import {
  diagramLabel,
  errorLine,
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

test("the flowchart finish is flowchart-only and never self-nests", () => {
  assert.equal(mermaidConfig(colors).themeCSS, "");
  const css = mermaidConfig(colors, true).themeCSS ?? "";
  assert.ok(css.length > 0);
  // Mermaid prefixes the render id; "&" would make it `#id #id`, matching nothing.
  assert.doesNotMatch(css, /&/);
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
