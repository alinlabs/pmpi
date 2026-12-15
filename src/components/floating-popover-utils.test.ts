import { describe, expect, it } from 'vitest';
import {
  computeNextListScrollTop,
  shouldClosePopoverOnScroll,
} from './floating-popover-utils';

describe('floating-popover-utils', () => {
  it('closes popover on external layout scroll and preserves popover when scrolling inside popover or anchor', () => {
    const insidePopoverNode = {} as unknown as Node;
    const insideAnchorNode = {} as unknown as Node;
    const mainLayoutNode = {} as unknown as Node;

    const fakeNode = globalThis.Node;
    globalThis.Node = function Node() {} as unknown as typeof Node;
    Object.setPrototypeOf(insidePopoverNode, globalThis.Node.prototype);
    Object.setPrototypeOf(insideAnchorNode, globalThis.Node.prototype);
    Object.setPrototypeOf(mainLayoutNode, globalThis.Node.prototype);

    try {
      const popoverEl = {
        contains: (node: Node | null) => node === insidePopoverNode,
      };
      const anchorEl = {
        contains: (node: Node | null) => node === insideAnchorNode,
      };

      expect(shouldClosePopoverOnScroll(insidePopoverNode, popoverEl, anchorEl)).toBe(false);
      expect(shouldClosePopoverOnScroll(insideAnchorNode, popoverEl, anchorEl)).toBe(false);
      expect(shouldClosePopoverOnScroll(mainLayoutNode, popoverEl, anchorEl)).toBe(true);
      expect(shouldClosePopoverOnScroll(null, popoverEl, anchorEl)).toBe(true);
      expect(shouldClosePopoverOnScroll(mainLayoutNode, null, anchorEl)).toBe(true);
    } finally {
      globalThis.Node = fakeNode;
    }
  });

  it('computes contained scrollTop adjustments without scrolling outer ancestors', () => {
    expect(
      computeNextListScrollTop(
        { scrollTop: 100, clientHeight: 200 },
        { offsetTop: 120, offsetHeight: 36 },
      ),
    ).toBe(100);

    expect(
      computeNextListScrollTop(
        { scrollTop: 100, clientHeight: 200 },
        { offsetTop: 64, offsetHeight: 36 },
      ),
    ).toBe(64);

    expect(
      computeNextListScrollTop(
        { scrollTop: 0, clientHeight: 200 },
        { offsetTop: 220, offsetHeight: 36 },
      ),
    ).toBe(56);
  });
});
