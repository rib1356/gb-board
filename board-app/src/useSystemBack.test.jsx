import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, fireEvent } from '@testing-library/react';
import { useSystemBack } from './useSystemBack';

// The browser has moved through history and tells the page with a popstate,
// carrying the state of the entry it landed on.
const landOn = (depth) => window.dispatchEvent(
  new PopStateEvent('popstate', { state: depth ? { boardDepth: depth } : null }),
);
const tap = () => fireEvent.click(document.body);

let pushState;
let go;

beforeEach(() => {
  window.history.replaceState(null, '');
  pushState = vi.spyOn(window.history, 'pushState');
  // The tests fire the popstate themselves, so a real move mustn't add another.
  go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '');
});

const renderBack = (depth, onBack = vi.fn()) => {
  const hook = renderHook(({ depth: d }) => useSystemBack(d, onBack), { initialProps: { depth } });
  return { ...hook, onBack };
};

describe('useSystemBack', () => {
  it('adds one history entry per step away from the list', () => {
    const { rerender } = renderBack(0);
    tap();
    rerender({ depth: 1 });
    tap();
    rerender({ depth: 2 });
    rerender({ depth: 2 });
    expect(pushState).toHaveBeenCalledTimes(2);
    expect(pushState).toHaveBeenNthCalledWith(1, { boardDepth: 1 }, '');
    expect(pushState).toHaveBeenNthCalledWith(2, { boardDepth: 2 }, '');
  });

  it('runs back once on a system back and adds nothing', () => {
    const { rerender, onBack } = renderBack(0);
    tap();
    rerender({ depth: 2 });
    landOn(1);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(pushState).toHaveBeenCalledTimes(2);
  });

  it('adds nothing without a tap', () => {
    const { rerender } = renderBack(0);
    rerender({ depth: 1 });
    expect(pushState).not.toHaveBeenCalled();
    tap();
    expect(pushState).toHaveBeenCalledTimes(1);
  });

  it('steps back quietly by the difference when you leave by other means', () => {
    const { rerender, onBack } = renderBack(0);
    tap();
    rerender({ depth: 2 });
    rerender({ depth: 0 });
    expect(go).toHaveBeenCalledWith(-2);
    landOn(0);
    expect(onBack).not.toHaveBeenCalled();
  });

  it('ignores a popstate on the list', () => {
    const { onBack } = renderBack(0);
    landOn(0);
    expect(onBack).not.toHaveBeenCalled();
    expect(pushState).not.toHaveBeenCalled();
  });

  it('after a back the app keeps, waits for the next tap to add the entry again', () => {
    const { rerender, onBack } = renderBack(0);
    tap();
    rerender({ depth: 1 });
    landOn(0);
    expect(onBack).toHaveBeenCalledTimes(1);
    rerender({ depth: 1 });
    expect(pushState).toHaveBeenCalledTimes(1);
    tap();
    expect(pushState).toHaveBeenCalledTimes(2);
  });

  it('holds new entries until its own quiet step back has landed', () => {
    const { rerender, onBack } = renderBack(0);
    tap();
    rerender({ depth: 1 });
    rerender({ depth: 0 });
    tap();
    rerender({ depth: 1 });
    expect(pushState).toHaveBeenCalledTimes(1);
    landOn(0);
    expect(onBack).not.toHaveBeenCalled();
    tap();
    expect(pushState).toHaveBeenCalledTimes(2);
  });

  it('steps back off an entry left over from a reload', () => {
    window.history.replaceState({ boardDepth: 2 }, '');
    renderBack(0);
    expect(go).toHaveBeenCalledWith(-2);
  });

  it('stops listening on unmount', () => {
    const { rerender, unmount, onBack } = renderBack(0);
    tap();
    rerender({ depth: 1 });
    unmount();
    landOn(0);
    tap();
    expect(onBack).not.toHaveBeenCalled();
    expect(pushState).toHaveBeenCalledTimes(1);
  });

  // Each entry goes in once the new screen has scrolled to the top, so the
  // browser files 0 against the list and puts the page back there on every
  // step back -- over the app's own scroll to your spot.
  it('leaves putting the scroll back to the app while it keeps entries', () => {
    window.history.scrollRestoration = 'auto';
    const { unmount } = renderBack(0);
    expect(window.history.scrollRestoration).toBe('manual');
    unmount();
    expect(window.history.scrollRestoration).toBe('auto');
  });
});
