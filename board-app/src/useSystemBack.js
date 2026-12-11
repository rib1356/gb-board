import { useEffect, useRef } from 'react';

// Android's back button walks the browser's history, and the app changes
// screens without touching it -- so back used to find nothing to go back to and
// closed the app. While you're off the board list (or a sheet is up), this
// keeps one extra history step for back to use up, and turns that into a call
// to the app's own Back. On the list there's no step, so back closes the app as
// it does at the top of any app.
export function useSystemBack(away, onBack) {
  const onBackRef = useRef(onBack);
  const awayRef = useRef(away);
  const hasStep = useRef(false);
  // Pops from our own history.back() that haven't arrived yet: they're tidying
  // up, not someone pressing back.
  const ignorePops = useRef(0);

  useEffect(() => {
    onBackRef.current = onBack;
  });

  useEffect(() => {
    awayRef.current = away;
    if (away && !hasStep.current) {
      // Leaving the list again before the tidy-up pop lands: adding the step
      // now would be the one that pop takes away, so add it once it's in.
      if (ignorePops.current > 0) return;
      window.history.pushState({ boardBack: true }, '');
      hasStep.current = true;
    } else if (!away && hasStep.current) {
      // Back on the list some other way (the Back link, saving, the swipe):
      // take the step away so the next back closes the app, not does nothing.
      hasStep.current = false;
      ignorePops.current += 1;
      window.history.back();
    }
  }, [away]);

  useEffect(() => {
    const onPopState = () => {
      if (ignorePops.current > 0) {
        ignorePops.current -= 1;
        if (awayRef.current && !hasStep.current && ignorePops.current === 0) {
          window.history.pushState({ boardBack: true }, '');
          hasStep.current = true;
        }
        return;
      }
      // A step left over from before a reload, say: nothing to go back from.
      if (!awayRef.current) return;
      // Put the step straight back; if Back lands on the list, the effect
      // above takes it away again.
      window.history.pushState({ boardBack: true }, '');
      hasStep.current = true;
      onBackRef.current();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
}
