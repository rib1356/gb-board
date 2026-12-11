import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useSystemBack } from './useSystemBack';

// What Android's back button does to the page: the browser steps back a
// history entry and tells the page with a popstate.
const systemBack = () => window.dispatchEvent(new PopStateEvent('popstate', { state: null }));

let pushState;
let back;

beforeEach(() => {
  pushState = vi.spyOn(window.history, 'pushState');
  // The tests fire the popstate themselves, so a real back mustn't add another.
  back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

const renderBack = (away, onBack = vi.fn()) => {
  const hook = renderHook(({ away: a }) => useSystemBack(a, onBack), { initialProps: { away } });
  return { ...hook, onBack };
};

describe('useSystemBack', () => {
  it('adds one history step when you leave the list', () => {
    const { rerender } = renderBack(false);
    rerender({ away: true });
    rerender({ away: true });
    expect(pushState).toHaveBeenCalledTimes(1);
    expect(pushState).toHaveBeenCalledWith({ boardBack: true }, '');
  });

  it('runs back on a system back and keeps the step while still away', () => {
    const { onBack } = renderBack(true);
    systemBack();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(pushState).toHaveBeenCalledTimes(2);
  });

  it('removes the step quietly when you come back by other means', () => {
    const { rerender, onBack } = renderBack(true);
    rerender({ away: false });
    expect(back).toHaveBeenCalledTimes(1);
    systemBack();
    expect(onBack).not.toHaveBeenCalled();
  });

  it('ignores popstate while not away', () => {
    const { onBack } = renderBack(false);
    systemBack();
    expect(onBack).not.toHaveBeenCalled();
    expect(pushState).not.toHaveBeenCalled();
  });

  it('re-adds the step after a quiet removal that was overtaken', () => {
    const { rerender, onBack } = renderBack(true);
    rerender({ away: false });
    rerender({ away: true });
    expect(pushState).toHaveBeenCalledTimes(1);
    systemBack();
    expect(onBack).not.toHaveBeenCalled();
    expect(pushState).toHaveBeenCalledTimes(2);
  });

  it('stops listening on unmount', () => {
    const { unmount, onBack } = renderBack(true);
    unmount();
    systemBack();
    expect(onBack).not.toHaveBeenCalled();
  });
});
