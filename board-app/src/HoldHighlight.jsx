import { useEffect, useState } from 'react';
import { HOLD_COLORS, HOLD_TYPES, STRENGTH } from './lib/holdStyle';
import { recolourImage } from './lib/recolourImage';

// A saved highlight laid over the photo. With `look` (see holdStyle.js) it's
// shown in those colours instead of the ones it was saved in.
export default function HoldHighlight({ src, look }) {
  const [redrawn, setRedrawn] = useState(null); // { src, look, url }
  const asSaved = !look || (look.strength === STRENGTH.usual && HOLD_TYPES.every((t) => look.colours[t] === HOLD_COLORS[t]));

  useEffect(() => {
    if (asSaved) return undefined;
    let cancelled = false;
    let made = null;
    recolourImage(src, look)
      .then((url) => {
        if (cancelled) { URL.revokeObjectURL(url); return; }
        made = url;
        setRedrawn({ src, look, url });
      })
      .catch((err) => {
        console.error('Could not recolour the highlight:', err);
        // The saved colours beat no highlight at all.
        if (!cancelled) setRedrawn({ src, look, url: src });
      });
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [src, look, asSaved]);

  // Nothing while it's redrawn, rather than a flash of the wrong colours.
  const shown = asSaved ? src : redrawn?.src === src && redrawn.look === look ? redrawn.url : null;
  if (!shown) return null;
  return (
    <img
      data-testid="hold-highlight"
      src={shown}
      alt=""
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    />
  );
}
