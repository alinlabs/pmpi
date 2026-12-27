import { describe, expect, it } from 'vitest';
import { getNextTabIndex } from './tabs';

describe('tabs keyboard navigation', () => {
  it('menavigasi indeks tab dengan ArrowRight, ArrowLeft, Home, dan End secara melingkar', () => {
    expect(getNextTabIndex(0, 2, 'ArrowRight')).toBe(1);
    expect(getNextTabIndex(1, 2, 'ArrowRight')).toBe(0);
    expect(getNextTabIndex(0, 2, 'ArrowLeft')).toBe(1);
    expect(getNextTabIndex(1, 2, 'ArrowLeft')).toBe(0);
    expect(getNextTabIndex(1, 3, 'Home')).toBe(0);
    expect(getNextTabIndex(0, 3, 'End')).toBe(2);
    expect(getNextTabIndex(0, 2, 'Enter')).toBeNull();
    expect(getNextTabIndex(0, 0, 'ArrowRight')).toBeNull();
  });
});
