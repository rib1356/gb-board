import { useEffect, useRef } from 'react';

// What counts as a tap for the browser: only after one may a page add history.
const TAPS = ['pointerup', 'touchend', 'mousedown', 'keydown', 'click'];

// Android's back button walks the browser's history, and the app changes
// screens without touching it -- so back used to find nothing to go back to and
// closed the app. This keeps one history entry for every step between the
// screen you're on and the list (`depth`: Stats, then a problem opened from it,
// is two), and turns back stepping off one into a call to the app's own Back.
// On the list there are none, so back closes the app as it does at the top of
// any app.
//
// Chrome ignores history a page adds without a tap since the last back or
// forward -- its rule against pages that trap you -- and once it ignores the
// lot, back closes the app. So entries only go in on a tap: never in answer to
// a back, and after a back the app keeps (the running warm-up), not until the
// next tap.
export function useSystemBack(depth, onBack) {
  const onBackRef = useRef(onBack);
  const depthRef = useRef(depth);
  const syncRef = useRef(() => {});

  useEffect(() => {
    onBackRef.current = onBack;
  });

  useEffect(() => {
    // Each entry goes in once the new screen has scrolled to the top, so the
    // browser would file 0 against the screen you left and put the page back
    // there on every step back -- after the app had scrolled to your spot.
    // The app keeps its own scroll spots, so the browser keeps out of it.
    const restoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    // A reload can start the app partway up its own entries.
    let have = window.history.state?.boardDepth ?? 0;
    // Our own quiet step back is on its way: it's tidying up, not someone
    // pressing back.
    let stepping = false;
    let tapped = false; // since history last moved
    let live = true;

    // Brings history in line with the screen: steps back quietly when you've
    // come back some other way (the Back link, saving, the swipe), adds entries
    // when you've gone further in.
    const sync = () => {
      if (!live || stepping) return;
      const want = depthRef.current;
      if (want < have) {
        stepping = true;
        window.history.go(want - have);
      } else if (want > have && tapped) {
        while (have < want) {
          have += 1;
          window.history.pushState({ boardDepth: have }, '');
        }
      }
    };
    syncRef.current = sync;

    const onTap = () => {
      tapped = true;
      sync();
    };

    const onPopState = (e) => {
      const landed = e.state?.boardDepth ?? 0;
      tapped = false;
      if (stepping) {
        stepping = false;
        have = landed;
        sync();
        return;
      }
      const wentBack = landed < have;
      have = landed;
      // Forward (or a stray pop on the list) has nothing to run: just tidy up.
      if (wentBack) onBackRef.current();
      else sync();
    };

    for (const type of TAPS) window.addEventListener(type, onTap, true);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.history.scrollRestoration = restoration;
      live = false;
      for (const type of TAPS) window.removeEventListener(type, onTap, true);
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  useEffect(() => {
    depthRef.current = depth;
    syncRef.current();
  }, [depth]);
}
