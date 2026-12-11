import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';

// How close to the left edge a swipe has to start, and how long the page takes
// to slide off or spring back.
export const EDGE_PX = 24;
export const SWIPE_ANIM_MS = 220;
// Movement before deciding whether a touch is a sideways swipe or a scroll.
const DECIDE_PX = 10;
// A quick flick goes back without dragging a third of the way: at least this
// far, at least this fast (px per ms).
const FLICK_PX = 40;
const FLICK_SPEED = 0.5;
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

// Added to the home screen, iOS sets navigator.standalone -- and gives the app
// no swipe-back of its own. Safari tabs and Android have their own back, so the
// swipe stays out of their way.
export function isIosHomeScreenApp() {
  return typeof navigator !== 'undefined' && navigator.standalone === true;
}

// iOS home-screen apps get no swipe-back, so this draws one: a drag in from the
// left edge slides the page with your finger, and letting go far enough (or
// flicking) slides it off and goes back. The page is moved by hand rather than
// through React state, so the drag doesn't re-render the app on every frame.
export function useEdgeSwipeBack(enabled, onBack, pageRef) {
  const onBackRef = useRef(onBack);

  useEffect(() => {
    onBackRef.current = onBack;
  });

  useEffect(() => {
    if (!enabled || !isIosHomeScreenApp()) return undefined;
    let touch = null; // { x, y, t, dx, dragging }
    let timer = null;

    const clearStyles = () => {
      const page = pageRef.current;
      if (page) {
        page.style.transform = '';
        page.style.transition = '';
        page.style.boxShadow = '';
      }
      document.body.style.background = '';
    };

    const slideTo = (x, then) => {
      const page = pageRef.current;
      if (page) {
        page.style.transition = `transform ${SWIPE_ANIM_MS}ms ${EASE}`;
        page.style.transform = `translateX(${x}px)`;
      }
      // A timer rather than transitionend, which doesn't always fire.
      timer = setTimeout(() => { timer = null; then(); }, SWIPE_ANIM_MS);
    };

    const springBack = () => slideTo(0, clearStyles);

    const onStart = (e) => {
      // Mid-slide, or not from the edge: leave it be.
      if (timer || e.touches.length !== 1 || e.touches[0].clientX > EDGE_PX) {
        touch = null;
        return;
      }
      const { clientX, clientY } = e.touches[0];
      touch = { x: clientX, y: clientY, t: performance.now(), dx: 0, dragging: false };
    };

    const onMove = (e) => {
      if (!touch) return;
      if (e.touches.length !== 1) {
        if (touch.dragging) springBack();
        touch = null;
        return;
      }
      const dx = e.touches[0].clientX - touch.x;
      const dy = e.touches[0].clientY - touch.y;
      if (!touch.dragging) {
        if (Math.abs(dx) < DECIDE_PX && Math.abs(dy) < DECIDE_PX) return;
        // Up, down or leftwards is a scroll (or nothing): hand it back.
        if (dx <= Math.abs(dy)) { touch = null; return; }
        touch.dragging = true;
        const page = pageRef.current;
        if (page) {
          page.style.transition = 'none';
          page.style.boxShadow = '-8px 0 24px rgba(0,0,0,0.6)';
        }
        // Darker than the app's own background, so the slide shows.
        document.body.style.background = '#0E0F10';
      }
      if (e.cancelable) e.preventDefault();
      touch.dx = Math.max(0, dx);
      if (pageRef.current) pageRef.current.style.transform = `translateX(${touch.dx}px)`;
    };

    const onEnd = () => {
      if (!touch) return;
      const { dragging, dx, t } = touch;
      touch = null;
      if (!dragging) return;
      const speed = dx / Math.max(1, performance.now() - t);
      const goesBack = dx > window.innerWidth / 3 || (dx >= FLICK_PX && speed >= FLICK_SPEED);
      if (!goesBack) { springBack(); return; }
      slideTo(window.innerWidth, () => {
        // Draw the screen you're going back to before the page slides home,
        // so the old one doesn't flash back into place for a frame.
        flushSync(() => onBackRef.current());
        clearStyles();
      });
    };

    const onCancel = () => {
      if (touch?.dragging) springBack();
      touch = null;
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onCancel);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onCancel);
      if (timer) clearTimeout(timer);
      clearStyles();
    };
  }, [enabled, pageRef]);
}
