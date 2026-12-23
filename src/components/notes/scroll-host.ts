/**
 * Notes scroll inside their own pane from `md` up; docs and phones scroll the
 * window. The answer can change with the width, so ask each time.
 */

/** The nearest scrolling ancestor; null means the window. */
export function scrollHost(element: Element | null) {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
  }
  return null;
}

/** Where the scrolling area's top edge and height are on screen. */
export function scrollView(host: HTMLElement | null) {
  if (!host) return { top: 0, height: window.innerHeight };
  return { top: host.getBoundingClientRect().top, height: host.clientHeight };
}

export function scrollPosition(host: HTMLElement | null) {
  return host ? host.scrollTop : window.scrollY;
}

export function scrollMax(host: HTMLElement | null) {
  return host
    ? host.scrollHeight - host.clientHeight
    : document.documentElement.scrollHeight - window.innerHeight;
}

export function scrollToY(
  host: HTMLElement | null,
  top: number,
  behavior: ScrollBehavior = "auto",
) {
  (host ?? window).scrollTo({ top, behavior });
}
