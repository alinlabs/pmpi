export interface ScrollContainmentNode {
  contains: (node: Node | null) => boolean;
}

export interface ScrollableListMetrics {
  scrollTop: number;
  clientHeight: number;
}

export interface ScrollableOptionMetrics {
  offsetTop: number;
  offsetHeight: number;
}

export function shouldClosePopoverOnScroll(
  target: EventTarget | null,
  popoverEl: ScrollContainmentNode | null,
  anchorEl?: ScrollContainmentNode | null,
): boolean {
  if (!popoverEl) return true;
  if (typeof Node !== 'undefined' && target instanceof Node) {
    if (popoverEl.contains(target)) {
      return false;
    }
    if (anchorEl?.contains(target)) {
      return false;
    }
  }
  return true;
}

export function computeNextListScrollTop(
  container: ScrollableListMetrics,
  item: ScrollableOptionMetrics,
): number {
  const viewTop = container.scrollTop;
  const viewBottom = viewTop + container.clientHeight;
  const itemTop = item.offsetTop;
  const itemBottom = itemTop + item.offsetHeight;

  if (itemTop < viewTop) {
    return itemTop;
  }
  if (itemBottom > viewBottom) {
    return Math.max(0, itemBottom - container.clientHeight);
  }
  return viewTop;
}

export function scrollOptionIntoContainer(
  container: HTMLDivElement | null,
  item: HTMLElement | null,
): void {
  if (!container || !item) return;
  const nextScrollTop = computeNextListScrollTop(
    { scrollTop: container.scrollTop, clientHeight: container.clientHeight },
    { offsetTop: item.offsetTop, offsetHeight: item.offsetHeight },
  );
  if (nextScrollTop !== container.scrollTop) {
    container.scrollTop = nextScrollTop;
  }
}
