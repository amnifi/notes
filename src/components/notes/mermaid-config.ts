import type { MermaidConfig } from "mermaid";

/** Design tokens, as hex: Mermaid's colour maths can't read `var()`. */
export type DiagramColors = {
  background: string;
  foreground: string;
  muted: string;
  border: string;
  connector: string;
  outline: string;
  soft: string;
  dark: boolean;
};

/** The CSS variable behind each colour. */
export const COLOR_TOKENS = {
  background: "--background",
  foreground: "--foreground",
  muted: "--muted-foreground",
  border: "--border",
  connector: "--diagram-connector",
  outline: "--diagram-outline",
  soft: "--diagram-soft",
} as const satisfies Record<Exclude<keyof DiagramColors, "dark">, string>;

const FONT = "var(--font-sans), sans-serif";

/**
 * Flowchart finish, added only for flowcharts. Mermaid nests this under the
 * render's unique id, so it reaches no other diagram or page, and inline
 * `style` / `classDef` colours still win. The `diagram-*` classes come from
 * `polishFlowchart`. Colours are tokens, so they follow the theme directly.
 */
function flowchartCss() {
  return `
    .node rect.label-container { rx: 12px; ry: 12px; }
    .node text { font-size: 15px; font-weight: 600; }
    .node .label-container { stroke-width: 1.3px; }
    .diagram-decision .label-container {
      fill: var(--diagram-soft);
      stroke-linejoin: round;
    }
    .diagram-decision text { font-size: 14px; fill: var(--primary); }
    .diagram-start .label-container,
    .diagram-start .label-container path { stroke: var(--primary); }
    .diagram-success .label-container,
    .diagram-success .label-container path { stroke: var(--diagram-yes); }
    .flowchart-link { stroke-width: 1.5px; stroke-linecap: round; stroke-linejoin: round; }
    .diagram-arrow path {
      fill: none;
      stroke: var(--diagram-connector);
      stroke-width: 1.4;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .edgeLabel text { font-size: 12px; font-weight: 700; }
    .edgeLabel rect { rx: 8px; ry: 8px; opacity: 1; }
    .diagram-yes rect { fill: var(--diagram-yes-soft); }
    .diagram-yes text { fill: var(--diagram-yes); }
    .diagram-no rect { fill: var(--diagram-no-soft); }
    .diagram-no text { fill: var(--diagram-no); }
  `;
}

/**
 * `base` is Mermaid's only theme that takes variables. `primaryColor` is the
 * soft violet, not the page, because pies, gantt bars, mindmaps and git graphs
 * derive their fills from it and would vanish on a white or black one; boxes
 * then ask for the page colour through `mainBkg`.
 */
export function mermaidConfig(
  colors: DiagramColors,
  flowchart = false,
): MermaidConfig {
  return {
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    theme: "base",
    fontFamily: FONT,
    themeVariables: {
      darkMode: colors.dark,
      fontFamily: FONT,
      background: colors.background,
      primaryColor: colors.soft,
      primaryTextColor: colors.foreground,
      primaryBorderColor: colors.outline,
      secondaryColor: colors.soft,
      tertiaryColor: colors.background,
      mainBkg: colors.background,
      nodeBorder: colors.outline,
      lineColor: colors.connector,
      textColor: colors.foreground,
      titleColor: colors.foreground,
      edgeLabelBackground: colors.soft,
      clusterBkg: colors.background,
      clusterBorder: colors.border,
    },
    // SVG text, so labels take the app's font and theme without HTML inside.
    htmlLabels: false,
    flowchart: {
      nodeSpacing: 56,
      rankSpacing: 56,
      padding: 14,
      curve: "rounded",
    },
    themeCSS: flowchart ? flowchartCss() : "",
  };
}

const TYPE_LABELS: [RegExp, string][] = [
  [/^flowchart|^graph/, "Flowchart"],
  [/^sequence/, "Sequence"],
  [/^class/, "Class diagram"],
  [/^state/, "State diagram"],
  [/^er$/, "Entity relationship"],
  [/^gantt/, "Gantt chart"],
  [/^pie/, "Pie chart"],
  [/^journey/, "User journey"],
  [/^mindmap/, "Mindmap"],
  [/^timeline/, "Timeline"],
  [/^gitGraph/i, "Git graph"],
  [/^quadrant/i, "Quadrant chart"],
  [/^xychart/i, "XY chart"],
  [/^sankey/, "Sankey"],
  [/^requirement/, "Requirements"],
  [/^c4/i, "C4 diagram"],
  [/^kanban/, "Kanban"],
  [/^block/, "Block diagram"],
  [/^architecture/, "Architecture"],
];

/** Whether a chart runs top-down, the layout orthogonal routes are drawn for. */
export function isVertical(source: string) {
  const header = source.match(/^\s*(?:flowchart|graph)(?:[ \t]+(\w+))?/m);
  return !header?.[1] || /^(td|tb)$/i.test(header[1]);
}

/** Mermaid's detector id as a reader would say it. */
export function diagramLabel(type: string | undefined) {
  if (!type) return "Diagram";
  return TYPE_LABELS.find(([match]) => match.test(type))?.[1] ?? "Diagram";
}

/** The SVG's natural width, so wide diagrams scroll instead of shrinking away. */
export function naturalWidth(svg: string) {
  const box = /viewBox="[\d.-]+[ ,]+[\d.-]+[ ,]+([\d.]+)/.exec(svg);
  return box ? Number(box[1]) : null;
}

/** A readable message from a Mermaid parser error: its first line. */
export function errorLine(error: unknown) {
  const text = error instanceof Error ? error.message : String(error);
  return text.split("\n").find((line) => line.trim()) ?? "Unknown error";
}
