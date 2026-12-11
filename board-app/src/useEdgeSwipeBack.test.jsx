import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, fireEvent, act } from '@testing-library/react';
import { useEdgeSwipeBack, SWIPE_ANIM_MS } from './useEdgeSwipeBack';

// jsdom's window is 1024 wide, so a third of it is ~341px.
const drag = (from, to) => {
  fireEvent.touchStart(document.body, { touches: [{ clientX: from.x, clientY: from.y }] });
  fireEvent.touchMove(document.body, { touches: [{ clientX: to.x, clientY: to.y }] });
};
const letGo = (at) => fireEvent.touchEnd(document.body, { touches: [], changedTouches: [{ clientX: at.x, clientY: at.y }] });
const waitForSlide = () => act(() => new Promise((resolve) => setTimeout(resolve, SWIPE_ANIM_MS + 20)));

let page;

const renderSwipe = (enabled = true) => {
  const onBack = vi.fn();
  page = document.createElement('div');
  document.body.appendChild(page);
  renderHook(() => useEdgeSwipeBack(enabled, onBack, { current: page }));
  return onBack;
};

beforeEach(() => {
  // Added to the home screen, iOS sets this.
  Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
});

afterEach(() => {
  delete navigator.standalone;
  page?.remove();
  document.body.style.background = '';
});

describe('useEdgeSwipeBack', () => {
  it("goes back after a long drag and clears the page's transform", async () => {
    const onBack = renderSwipe();
    drag({ x: 5, y: 300 }, { x: 400, y: 300 });
    expect(page.style.transform).toBe('translateX(395px)');
    letGo({ x: 400, y: 300 });
    await waitForSlide();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(page.style.transform).toBe('');
    expect(document.body.style.background).toBe('');
  });

  it('springs back from a short drag', async () => {
    const onBack = renderSwipe();
    drag({ x: 5, y: 300 }, { x: 35, y: 300 });
    letGo({ x: 35, y: 300 });
    await waitForSlide();
    expect(onBack).not.toHaveBeenCalled();
    expect(page.style.transform).toBe('');
  });

  it('ignores a drag that starts away from the edge', async () => {
    const onBack = renderSwipe();
    drag({ x: 100, y: 300 }, { x: 500, y: 300 });
    expect(page.style.transform).toBe('');
    letGo({ x: 500, y: 300 });
    await waitForSlide();
    expect(onBack).not.toHaveBeenCalled();
  });

  it('leaves a vertical drag from the edge alone', async () => {
    const onBack = renderSwipe();
    drag({ x: 5, y: 300 }, { x: 8, y: 500 });
    expect(page.style.transform).toBe('');
    letGo({ x: 8, y: 500 });
    await waitForSlide();
    expect(onBack).not.toHaveBeenCalled();
  });

  it("ignores a touch at the edge that doesn't move", async () => {
    const onBack = renderSwipe();
    fireEvent.touchStart(document.body, { touches: [{ clientX: 5, clientY: 300 }] });
    letGo({ x: 5, y: 300 });
    await waitForSlide();
    expect(onBack).not.toHaveBeenCalled();
    expect(page.style.transform).toBe('');
  });

  it('does nothing outside the home-screen app', async () => {
    delete navigator.standalone;
    const onBack = renderSwipe();
    drag({ x: 5, y: 300 }, { x: 400, y: 300 });
    letGo({ x: 400, y: 300 });
    await waitForSlide();
    expect(onBack).not.toHaveBeenCalled();
  });

  it('does nothing while disabled', async () => {
    const onBack = renderSwipe(false);
    drag({ x: 5, y: 300 }, { x: 400, y: 300 });
    letGo({ x: 400, y: 300 });
    await waitForSlide();
    expect(onBack).not.toHaveBeenCalled();
  });
});
