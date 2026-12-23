"use client";

import type { Editor } from "@tiptap/react";
import { type RefObject, useEffect, useRef, useState } from "react";
import {
  scrollHost,
  scrollPosition,
  scrollToY,
  scrollView,
} from "./scroll-host";

/** Width of the map in CSS px; the paper is scaled down to fit it. */
const WIDTH = 64;

/**
 * A scaled-down picture of the doc's pages, like the VS Code minimap: each
 * rendered line is a bar in its own color, with the slice in view outlined.
 * Click to jump there, drag the slice to scroll. When the map is taller than
 * the rail it slides along with the page. Decorative to assistive tech; the
 * table of contents is the accessible way around.
 */
export function DocMinimap({
  editor,
  source,
  mirror,
}: {
  editor: Editor;
  /** Raw Markdown in the source view; null maps the editor. */
  source: string | null;
  /** The `SourceMirror` laid over the source textarea. */
  mirror: RefObject<HTMLElement | null>;
}) {
  const reading = source !== null;
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `mounted` re-runs setup once the editor view exists.
  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const slider = sliderRef.current;
    // The source view is mapped from its mirror, the editor from its own DOM.
    // The editor is rebuilt when the view mode changes, and its view only
    // exists once mounted; reading it earlier throws.
    let root: HTMLElement | null = null;
    try {
      root = reading ? mirror.current : editor.view.dom;
    } catch {
      // Try again once the view exists.
      const retry = () => setMounted((n) => n + 1);
      editor.on("create", retry);
      return () => {
        editor.off("create", retry);
      };
    }
    const paper = root?.closest<HTMLElement>("[data-doc-body]");
    if (!host || !canvas || !slider || !root || !paper) return;

    /** Where the map and slider sit for the current scroll position. */
    const geometry = () => {
      const box = paper.getBoundingClientRect();
      const scale = WIDTH / box.width;
      // The rail is sticky; its top is where the doc bar ends.
      const offset = Number.parseFloat(getComputedStyle(host).top) || 0;
      const view = scrollView(scrollHost(paper));
      const viewTop = view.top + offset - box.top;
      const viewHeight = view.height - offset;
      const overflow = Math.max(0, box.height * scale - host.clientHeight);
      const range = box.height - viewHeight;
      const progress =
        range > 0 ? Math.min(1, Math.max(0, viewTop / range)) : 0;
      return {
        box,
        scale,
        offset: view.top + offset,
        viewTop,
        viewHeight,
        overflow,
        range,
        shift: -progress * overflow,
      };
    };

    let drawFrame = 0;
    let scrollFrame = 0;
    const place = () => {
      cancelAnimationFrame(scrollFrame);
      scrollFrame = requestAnimationFrame(() => {
        const { scale, viewTop, viewHeight, shift } = geometry();
        canvas.style.transform = `translateY(${shift}px)`;
        const top = Math.max(0, viewTop * scale + shift);
        const bottom = Math.min(
          host.clientHeight,
          (viewTop + viewHeight) * scale + shift,
        );
        slider.style.transform = `translateY(${top}px)`;
        slider.style.height = `${Math.max(0, bottom - top)}px`;
      });
    };
    const redraw = () => {
      cancelAnimationFrame(drawFrame);
      drawFrame = requestAnimationFrame(() => {
        if (editor.isDestroyed) return;
        const height = draw(canvas, root, paper);
        host.style.height = `${height}px`;
        place();
      });
    };

    // Content, page breaks, width and theme all change the picture.
    editor.on("update", redraw);
    const typed = new MutationObserver(redraw);
    if (reading) {
      typed.observe(root, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }
    const resize = new ResizeObserver(redraw);
    resize.observe(paper);
    resize.observe(root);
    const theme = new MutationObserver(redraw);
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    // `load` does not bubble, so catch images finishing in the capture phase.
    root.addEventListener("load", redraw, true);
    void document.fonts.ready.then(redraw);
    // Capture: a pane's scroll doesn't bubble up to the window.
    window.addEventListener("scroll", place, { passive: true, capture: true });
    window.addEventListener("resize", place);
    redraw();

    let drag: { y: number; scroll: number; rate: number } | null = null;
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const g = geometry();
      const scroller = scrollHost(paper);
      let scroll = scrollPosition(scroller);
      if (event.target !== slider) {
        // Center the clicked spot in the view, then keep dragging from there.
        const y =
          (event.clientY - host.getBoundingClientRect().top - g.shift) /
          g.scale;
        scroll += g.box.top + y - (g.offset + g.viewHeight / 2);
        scrollToY(scroller, scroll);
      }
      // How far the slider moves on screen per px of page scroll.
      const rate =
        g.scale - (g.overflow > 0 && g.range > 0 ? g.overflow / g.range : 0);
      drag = { y: event.clientY, scroll, rate: rate > 0.01 ? rate : g.scale };
      host.setPointerCapture(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      if (!drag) return;
      scrollToY(
        scrollHost(paper),
        drag.scroll + (event.clientY - drag.y) / drag.rate,
      );
    };
    const onUp = () => {
      drag = null;
    };
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);

    return () => {
      cancelAnimationFrame(drawFrame);
      cancelAnimationFrame(scrollFrame);
      editor.off("update", redraw);
      typed.disconnect();
      resize.disconnect();
      theme.disconnect();
      root.removeEventListener("load", redraw, true);
      window.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
    };
  }, [editor, reading, mirror, mounted]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="sticky top-[calc(var(--header-height)+--spacing(22))] max-h-[calc(100svh-var(--header-height)-(--spacing(28)))] cursor-pointer touch-none overflow-hidden select-none"
      style={{ width: WIDTH }}
    >
      <canvas ref={canvasRef} className="block" style={{ width: WIDTH }} />
      <div
        ref={sliderRef}
        className="absolute inset-x-0 top-0 rounded-lg bg-primary/8 ring-1 ring-primary/30 transition-colors hover:bg-primary/12"
      />
    </div>
  );
}

/** Paints the paper onto the canvas and returns its height in CSS px. */
function draw(canvas: HTMLCanvasElement, dom: HTMLElement, paper: HTMLElement) {
  const box = paper.getBoundingClientRect();
  if (box.width === 0) return 0;
  const scale = WIDTH / box.width;
  const height = Math.ceil(box.height * scale);
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(WIDTH * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return height;
  ctx.setTransform(ratio * scale, 0, 0, ratio * scale, 0, 0);

  // Pages: the paper, with the canvas showing through the bands between them.
  const root = getComputedStyle(document.documentElement);
  ctx.fillStyle = root.getPropertyValue("--card");
  ctx.fillRect(0, 0, box.width, box.height);
  for (const band of paper.querySelectorAll<HTMLElement>(".page-band")) {
    ctx.clearRect(0, band.offsetTop, box.width, band.offsetHeight);
  }

  const at = (rect: DOMRect) => ({
    x: rect.left - box.left,
    y: rect.top - box.top,
  });

  // Block backgrounds and rules, under the text.
  ctx.fillStyle = root.getPropertyValue("--muted");
  for (const pre of dom.querySelectorAll("pre")) {
    const rect = pre.getBoundingClientRect();
    const { x, y } = at(rect);
    ctx.beginPath();
    ctx.roundRect(x, y, rect.width, rect.height, 16);
    ctx.fill();
  }
  for (const callout of dom.querySelectorAll<HTMLElement>(".callout")) {
    const rect = callout.getBoundingClientRect();
    const { x, y } = at(rect);
    ctx.fillStyle = getComputedStyle(callout).backgroundColor;
    ctx.beginPath();
    ctx.roundRect(x, y, rect.width, rect.height, 12);
    ctx.fill();
  }
  for (const quote of dom.querySelectorAll("blockquote")) {
    const rect = quote.getBoundingClientRect();
    const { x, y } = at(rect);
    ctx.fillStyle = getComputedStyle(quote).borderLeftColor;
    ctx.fillRect(x, y, Math.max(4, 2 / scale), rect.height);
  }
  // Images as themselves; a muted block until they have loaded.
  for (const image of dom.querySelectorAll("img")) {
    const rect = image.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const { x, y } = at(rect);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, rect.width, rect.height, 12);
    ctx.clip();
    if (image.complete && image.naturalWidth > 0) {
      ctx.drawImage(image, x, y, rect.width, rect.height);
    } else {
      ctx.fillStyle = root.getPropertyValue("--muted");
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.fillStyle = root.getPropertyValue("--border");
  for (const rule of dom.querySelectorAll("hr")) {
    const rect = rule.getBoundingClientRect();
    const { x, y } = at(rect);
    ctx.fillRect(x, y, rect.width, 1 / scale);
  }

  // Text: one bar per rendered line fragment, in the text's own color.
  const colors = new Map<Element, string>();
  const walker = document.createTreeWalker(dom, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  ctx.globalAlpha = 0.6;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || !node.textContent?.trim()) continue;
    let color = colors.get(parent);
    if (!color) {
      color = getComputedStyle(parent).color;
      colors.set(parent, color);
    }
    ctx.fillStyle = color;
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (rect.width === 0) continue;
      const { x, y } = at(rect);
      // Bars a little thinner than the line so neighbours stay apart.
      const bar = Math.max(1 / scale, rect.height * 0.6);
      ctx.fillRect(x, y + (rect.height - bar) / 2, rect.width, bar);
    }
  }
  ctx.globalAlpha = 1;
  return height;
}
