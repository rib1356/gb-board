import { useEffect, useRef } from 'react';
import { Bandage, CalendarDays, Flame, Settings, Trophy, User } from 'lucide-react';

const row = {
  display: 'flex', alignItems: 'center', gap: 14, width: '100%', minHeight: 50, padding: '0 18px',
  background: 'none', border: 'none', color: '#EDEAE3', fontFamily: 'inherit', fontSize: 16,
  textAlign: 'left', cursor: 'pointer',
};

// The burger menu. It's fixed over the page, so opening it never moves
// anything, and the dim layer behind it takes the tap that closes it. Rendered
// outside the header: the header's blur would pin a fixed child to the header
// itself instead of the screen. `top` is where the burger button ends, and
// `onInjuryLog` is null when there's no injury log to show.
export default function MainMenu({ top, climberName, onClimber, onWarmup, onLogbook, onStats, onInjuryLog, onSettings, onClose }) {
  const panelRef = useRef(null);

  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current.querySelector('button').focus({ preventScroll: true });
    return () => opener?.focus?.({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pick = (action) => () => { onClose(); action(); };

  return (
    <div
      role="dialog"
      aria-label="Menu"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 40, background: 'rgba(0,0,0,0.5)' }}
    >
      <div ref={panelRef} style={{
        position: 'absolute', top: top + 8, right: 20, width: 250, maxWidth: 'calc(100vw - 40px)',
        maxHeight: `calc(100vh - ${top + 28}px)`, overflowY: 'auto', boxSizing: 'border-box',
        background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 14, padding: '6px 0',
      }}>
        <button onClick={pick(onClimber)} style={{ ...row, borderBottom: '1px solid var(--line)', marginBottom: 6, paddingBottom: 6 }}>
          <User size={20} color="var(--accent)" aria-hidden="true" style={{ flexShrink: 0 }} />
          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {climberName ? `Climbing as ${climberName}` : "Who's climbing?"}
          </span>
        </button>
        <button onClick={pick(onWarmup)} style={row}><Flame size={20} color="#8b8d91" aria-hidden="true" />Warm-up</button>
        <button onClick={pick(onLogbook)} style={row}><CalendarDays size={20} color="#8b8d91" aria-hidden="true" />Logbook</button>
        <button onClick={pick(onStats)} style={row}><Trophy size={20} color="#8b8d91" aria-hidden="true" />Board stats</button>
        {onInjuryLog && <button onClick={pick(onInjuryLog)} style={row}><Bandage size={20} color="#8b8d91" aria-hidden="true" />Injury log</button>}
        <button onClick={pick(onSettings)} style={{ ...row, borderTop: '1px solid var(--line)', marginTop: 6, paddingTop: 6 }}><Settings size={20} color="#8b8d91" aria-hidden="true" />Settings</button>
      </div>
    </div>
  );
}
