export const PRIME_FADE_MS = 180;
export const PRIME_FADE_EASING = "ease-out";
export const PRIME_REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export function primeScroller(root: HTMLElement | null): HTMLElement | Window {
  let node = root;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.clientHeight > 0 && node.scrollHeight - node.clientHeight > 2 &&
      /^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY)) return node;
    node = node.parentElement;
  }
  return window;
}

export function primeScrollPosition(scroller: HTMLElement | Window) {
  if (scroller instanceof HTMLElement) {
    return { top: scroller.scrollTop, max: scroller.scrollHeight - scroller.clientHeight };
  }
  const documentScroller = document.scrollingElement ?? document.documentElement;
  return { top: documentScroller.scrollTop, max: documentScroller.scrollHeight - documentScroller.clientHeight };
}
