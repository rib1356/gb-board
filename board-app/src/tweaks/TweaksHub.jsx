import { checkinsFor } from '../lib/checkins';
import { hubLists, injuryStart, injuryTitle, lastCheckinLine, monthYear, shortDate } from '../lib/injuries';
import { linkButton, primaryButton, sectionHeading } from '../ui';

const card = { background: 'var(--card)', border: '1px solid var(--line-soft)', borderRadius: 12, padding: '11px 12px', marginBottom: 8 };
const cardOpener = {
  display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: '0 0 10px',
  color: '#EDEAE3', fontFamily: 'inherit', cursor: 'pointer',
};
const logRow = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left',
  background: 'none', border: 'none', borderBottom: '1px solid var(--card)', padding: '9px 0',
  color: '#EDEAE3', fontSize: 13.5, fontFamily: 'inherit', cursor: 'pointer',
};

// "RH ring finger · Pulley strain", or just the title when there's no what.
const titleAndWhat = (injury) => [injuryTitle(injury), injury.what].filter(Boolean).join(' · ');

// The injury log: what's open now, then the past ones. Only there when signed in.
export default function TweaksHub({ injuries, checkins, today, loading, loadError, onOpenInjury, onCheckIn, onNewInjury }) {
  const { open, closed } = hubLists(injuries, checkins);
  // Not while the first load is still on its way, when there's nothing to go on yet.
  const showEmpty = open.length === 0 && !loadError && !(loading && injuries.length === 0);

  return (
    <div>
      <h1 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 28, letterSpacing: 1.5, margin: '0 0 16px', color: '#EDEAE3' }}>INJURY LOG</h1>

      {loadError && <p role="alert" style={{ color: '#D9552B', fontSize: 13, margin: '0 0 12px' }}>{loadError}</p>}

      {open.map((injury) => (
        <div key={injury.id} style={card}>
          <button onClick={() => onOpenInjury(injury.id)} style={cardOpener}>
            <span style={{ display: 'block', fontWeight: 600, fontSize: 14.5 }}>{injuryTitle(injury)}</span>
            <span style={{ display: 'block', color: '#8b8d91', fontSize: 12.5, margin: '2px 0 8px' }}>
              {[injury.what, `open since ${shortDate(injuryStart(injury, checkins), today)}`].filter(Boolean).join(' · ')}
            </span>
            <span style={{ display: 'block', fontSize: 12.5 }}>{lastCheckinLine(checkinsFor(checkins, injury.id), today)}</span>
          </button>
          <button onClick={() => onCheckIn(injury.id)} style={{ ...primaryButton(true), width: '100%' }}>Check in</button>
        </div>
      ))}
      {showEmpty && (
        <p style={{ fontSize: 13.5, color: '#8b8d91', margin: 0 }}>Nothing tweaky. Long may it last.</p>
      )}
      <button onClick={onNewInjury} style={{ ...linkButton, fontSize: 13.5, margin: '14px 0 0' }}>+ New injury</button>

      {closed.length > 0 && <h2 style={{ ...sectionHeading, marginTop: 24 }}>Past injuries</h2>}
      {closed.map((injury) => (
        <button key={injury.id} onClick={() => onOpenInjury(injury.id)} style={logRow}>
          <span>{titleAndWhat(injury)}</span>
          <span style={{ color: '#8b8d91', flexShrink: 0 }}>{monthYear(injuryStart(injury, checkins))}</span>
        </button>
      ))}
    </div>
  );
}
