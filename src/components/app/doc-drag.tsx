"use client";

import {
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { MovePlacement } from "@/app/app/docs/actions";
import { DocTile } from "@/components/app/doc-tile";
import { cn } from "@/lib/utils";

/**
 * Where a dragged doc would land. `axis` is how the target is laid out:
 * "y" for rows (lines above and below), "x" for cards side by side.
 */
export type DropHint = {
  id: string;
  placement: MovePlacement;
  axis: "x" | "y";
} | null;

/** Mouse movement before a press turns into a drag. */
const MOUSE_SLOP = 5;
/** Touch movement that cancels a long press (it's a scroll or a swipe). */
const TOUCH_SLOP = 8;
/** How long a finger rests on a doc before it lifts for dragging. */
const LONG_PRESS = 350;
/** Distance from a scroll edge where dragging scrolls. */
const SCROLL_EDGE = 48;
/** A target narrower than this share of its list sits beside others. */
const SIDE_BY_SIDE = 0.6;

type Press = {
  id: string;
  title: string;
  pointerId: number;
  touch: boolean;
  x: number;
  y: number;
  scope: Element | null;
  scroller: HTMLElement | null;
  active: boolean;
  timer: number | null;
};

function placeGhost(
  ghost: HTMLElement | null,
  { x, y }: { x: number; y: number },
) {
  if (ghost) ghost.style.transform = `translate(${x + 14}px, ${y + 10}px)`;
}

function sameHint(a: DropHint, b: DropHint) {
  return a?.id === b?.id && a?.placement === b?.placement;
}

function scrollParent(el: Element): HTMLElement | null {
  for (let cur = el.parentElement; cur; cur = cur.parentElement) {
    const { overflowY } = getComputedStyle(cur);
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      cur.scrollHeight > cur.clientHeight
    ) {
      return cur;
    }
  }
  return null;
}

/** Eats the click that ends a drag, so dropping on a link doesn't open it. */
function swallowNextClick() {
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("click", stop, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener("click", stop, true), 400);
}

/**
 * Drag docs to reorder or nest them, with a mouse or (after a long press) a
 * finger. Spread `pressProps(id, title)` on each draggable doc. Drop targets
 * carry `data-drop-id`; the drop zone for the top level also has
 * `data-drop-root`. A drag only lands inside its own `data-drop-scope`.
 * Over a target, its first and last quarter mean before and after, the
 * middle means inside. Lists near a scroll edge scroll; Escape cancels.
 * Pointer only: pair it with a keyboard path (Alt+arrows, "Move to…").
 */
export function useDocDrag({
  onMove,
  onHover,
  accepts,
}: {
  onMove: (id: string, target: string | null, placement: MovePlacement) => void;
  /** Called as the hint changes, e.g. to open a collapsed branch. */
  onHover?: (hint: DropHint) => void;
  /** Return false to refuse a target, e.g. a doc's own sub-doc. */
  accepts?: (id: string, hint: NonNullable<DropHint>) => boolean;
}) {
  const [dragging, setDragging] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [hint, setHint] = useState<DropHint>(null);
  const press = useRef<Press | null>(null);
  const hintRef = useRef<DropHint>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const point = useRef({ x: 0, y: 0 });
  const frame = useRef(0);
  const teardown = useRef<(() => void) | null>(null);
  const callbacks = useRef({ onMove, onHover, accepts });

  useEffect(() => {
    callbacks.current = { onMove, onHover, accepts };
  });

  // Unmounting mid-drag drops the window listeners and the scroll loop.
  useEffect(
    () => () => {
      teardown.current?.();
      cancelAnimationFrame(frame.current);
    },
    [],
  );

  // The ghost mounts with the drag; put it under the pointer before paint.
  useLayoutEffect(() => {
    if (dragging) placeGhost(ghostRef.current, point.current);
  }, [dragging]);

  function hitTest(p: Press): DropHint {
    const { x, y } = point.current;
    const el = document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>("[data-drop-id]");
    if (!el || el.closest("[data-drop-scope]") !== p.scope) return null;
    const id = el.dataset.dropId ?? "";
    let next: DropHint;
    if (el.dataset.dropRoot !== undefined) {
      next = { id, placement: "root", axis: "y" };
    } else {
      if (id === p.id) return null;
      const box = el.getBoundingClientRect();
      const listWidth = p.scope?.getBoundingClientRect().width ?? box.width;
      const axis = box.width < listWidth * SIDE_BY_SIDE ? "x" : "y";
      const at =
        axis === "x" ? (x - box.left) / box.width : (y - box.top) / box.height;
      const placement = at < 0.25 ? "before" : at > 0.75 ? "after" : "inside";
      next = { id, placement, axis };
    }
    return callbacks.current.accepts?.(p.id, next) === false ? null : next;
  }

  function update() {
    const p = press.current;
    if (!p?.active) return;
    const next = hitTest(p);
    if (sameHint(next, hintRef.current)) return;
    hintRef.current = next;
    setHint(next);
    callbacks.current.onHover?.(next);
  }

  function scrollTick() {
    const p = press.current;
    if (!p?.active) return;
    const { y } = point.current;
    const box = p.scroller?.getBoundingClientRect();
    const top = Math.max(box?.top ?? 0, 0);
    const bottom = Math.min(box?.bottom ?? window.innerHeight, innerHeight);
    let dy = 0;
    if (y < top + SCROLL_EDGE) dy = -Math.ceil((top + SCROLL_EDGE - y) / 4);
    else if (y > bottom - SCROLL_EDGE) {
      dy = Math.ceil((y - bottom + SCROLL_EDGE) / 4);
    }
    if (dy) {
      (p.scroller ?? document.scrollingElement)?.scrollBy(0, dy);
      update();
    }
    frame.current = requestAnimationFrame(scrollTick);
  }

  function activate(p: Press) {
    p.active = true;
    window.getSelection()?.removeAllRanges();
    if (p.touch) navigator.vibrate?.(10);
    setDragging({ id: p.id, title: p.title });
    update();
    frame.current = requestAnimationFrame(scrollTick);
  }

  function end() {
    const p = press.current;
    press.current = null;
    if (p?.timer) window.clearTimeout(p.timer);
    cancelAnimationFrame(frame.current);
    teardown.current?.();
    teardown.current = null;
    if (!p?.active) return;
    hintRef.current = null;
    setDragging(null);
    setHint(null);
    callbacks.current.onHover?.(null);
  }

  function listen(p: Press) {
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerId !== p.pointerId) return;
      point.current = { x: event.clientX, y: event.clientY };
      if (!p.active) {
        const moved = Math.hypot(event.clientX - p.x, event.clientY - p.y);
        if (p.touch && moved > TOUCH_SLOP) end();
        else if (!p.touch && moved > MOUSE_SLOP) activate(p);
        return;
      }
      // Keeps swipe rows and the page from reacting to the drag.
      event.preventDefault();
      event.stopPropagation();
      placeGhost(ghostRef.current, point.current);
      update();
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerId !== p.pointerId) return;
      const target = hintRef.current;
      const wasActive = p.active;
      end();
      if (!wasActive) return;
      swallowNextClick();
      if (target) {
        callbacks.current.onMove(
          p.id,
          target.placement === "root" ? null : target.id,
          target.placement,
        );
      }
    };
    const onPointerCancel = (event: PointerEvent) => {
      if (event.pointerId === p.pointerId) end();
    };
    // Once a finger has lifted a doc, moving it drags instead of scrolling.
    const onTouchMove = (event: TouchEvent) => {
      if (p.active && event.cancelable) event.preventDefault();
    };
    // No native link drags, text selection or long-press menus mid-press.
    const block = (event: Event) => event.preventDefault();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && p.active) {
        event.preventDefault();
        event.stopPropagation();
        end();
      }
    };
    const options = { capture: true };
    window.addEventListener("pointermove", onPointerMove, options);
    window.addEventListener("pointerup", onPointerUp, options);
    window.addEventListener("pointercancel", onPointerCancel, options);
    window.addEventListener("touchmove", onTouchMove, {
      capture: true,
      passive: false,
    });
    window.addEventListener("dragstart", block, options);
    window.addEventListener("selectstart", block, options);
    if (p.touch) window.addEventListener("contextmenu", block, options);
    window.addEventListener("keydown", onKeyDown, options);
    teardown.current = () => {
      window.removeEventListener("pointermove", onPointerMove, options);
      window.removeEventListener("pointerup", onPointerUp, options);
      window.removeEventListener("pointercancel", onPointerCancel, options);
      window.removeEventListener("touchmove", onTouchMove, options);
      window.removeEventListener("dragstart", block, options);
      window.removeEventListener("selectstart", block, options);
      window.removeEventListener("contextmenu", block, options);
      window.removeEventListener("keydown", onKeyDown, options);
    };
  }

  function start(
    event: ReactPointerEvent<HTMLElement>,
    id: string,
    title: string,
  ) {
    if (press.current || !event.isPrimary) return;
    if (event.pointerType !== "touch" && event.button !== 0) return;
    const target = event.target as Element;
    if (target.closest("button, input, textarea, [data-no-drag]")) return;
    const el = event.currentTarget;
    const p: Press = {
      id,
      title,
      pointerId: event.pointerId,
      touch: event.pointerType === "touch",
      x: event.clientX,
      y: event.clientY,
      scope: el.closest("[data-drop-scope]"),
      scroller: scrollParent(el),
      active: false,
      timer: null,
    };
    press.current = p;
    point.current = { x: p.x, y: p.y };
    listen(p);
    if (p.touch) {
      p.timer = window.setTimeout(() => {
        p.timer = null;
        if (press.current === p) activate(p);
      }, LONG_PRESS);
    }
  }

  return {
    /** The doc being dragged, or null. */
    dragging,
    hint,
    ghostRef,
    /** True from the moment a drag starts; safe to read in event handlers. */
    isDragging: () => Boolean(press.current?.active),
    pressProps: (id: string, title: string) => ({
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) =>
        start(event, id, title),
    }),
  };
}

/** The doc's title riding under the pointer while it's dragged. */
export function DragGhost({
  drag,
}: {
  drag: Pick<ReturnType<typeof useDocDrag>, "dragging" | "ghostRef">;
}) {
  if (!drag.dragging) return null;
  return createPortal(
    <div
      ref={drag.ghostRef}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-50 flex max-w-64 items-center gap-2 rounded-full border bg-popover py-1.5 pr-3.5 pl-2.5 text-sm font-bold text-popover-foreground shadow-card"
    >
      <DocTile />
      <span className="truncate">{drag.dragging.title}</span>
    </div>,
    document.body,
  );
}

/** The line or highlight a card shows while a doc hovers over it. */
export function dropHintClass(hint: DropHint) {
  if (!hint) return null;
  const line = "before:absolute before:rounded-full before:bg-primary";
  const lineAfter = "after:absolute after:rounded-full after:bg-primary";
  switch (hint.placement) {
    case "inside":
      return "border-primary ring-3 ring-primary/25";
    case "before":
      return cn(
        line,
        hint.axis === "x"
          ? "before:inset-y-2 before:-left-2 before:w-1"
          : "before:inset-x-2 before:-top-1.5 before:h-1",
      );
    case "after":
      return cn(
        lineAfter,
        hint.axis === "x"
          ? "after:inset-y-2 after:-right-2 after:w-1"
          : "after:inset-x-2 after:-bottom-1.5 after:h-1",
      );
    default:
      return null;
  }
}
