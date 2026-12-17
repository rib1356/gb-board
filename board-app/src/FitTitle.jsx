import { useLayoutEffect, useRef } from 'react';

const FULL = 32;
const SMALLEST = 20;

// The board's name at the top: full size when there's room for it, smaller when
// there isn't, and cut off with … if even the smallest doesn't fit.
export default function FitTitle({ children, ...props }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const fit = () => {
      el.style.fontSize = `${FULL}px`;
      const wide = el.scrollWidth;
      const room = el.clientWidth;
      if (wide > room) el.style.fontSize = `${Math.max(SMALLEST, Math.floor((FULL * room) / wide))}px`;
    };
    fit();
    // The title's font can land after it's first drawn, and it's a different width.
    document.fonts?.addEventListener?.('loadingdone', fit);
    window.addEventListener('resize', fit);
    return () => {
      document.fonts?.removeEventListener?.('loadingdone', fit);
      window.removeEventListener('resize', fit);
    };
  }, [children]);

  return (
    <h1 {...props} ref={ref} style={{
      flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      fontFamily: "'Bebas Neue', sans-serif", letterSpacing: '0.047em', margin: 0, color: '#EDEAE3',
      userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
    }}>{children}</h1>
  );
}
