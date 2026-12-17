import { useState } from 'react';
import ProblemRow from './ProblemRow';
import { problemsOnHold } from '../lib/holdMap';

const muted = '#8b8d91';
const linkStyle = {
  background: 'none', border: 'none', padding: '8px 0', color: muted, fontSize: 12, cursor: 'pointer',
  textDecoration: 'underline', fontFamily: "'Inter'",
};

export default function HoldProblems({ spot, problems, onOpen, onSplit }) {
  const [confirming, setConfirming] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const split = async () => {
    setConfirming(false);
    setFailed(false);
    setSplitting(true);
    try {
      await onSplit(spot.outlineId);
    } catch {
      setFailed(true);
    } finally {
      setSplitting(false);
    }
  };
  const rows = problemsOnHold(spot, problems);
  return (
    <div data-testid="hold-problems" style={{ marginTop: 10, borderTop: '1px solid var(--line-soft)' }}>
      <div style={{ padding: '10px 0 2px', fontSize: 11.5, color: muted, fontWeight: 600 }}>
        {rows.length === 0 ? 'No problems use this hold yet' : `Used by ${rows.length} ${rows.length === 1 ? 'problem' : 'problems'}`}
      </div>
      {rows.map((p, i) => <ProblemRow key={p.id} problem={p} first={i === 0} onOpen={onOpen} />)}
      {spot.outline?.kind === 'shape' && !splitting && (confirming ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', fontSize: 12.5, color: '#c7c8cb' }}>
          <span>Split into separate holds?</span>
          <button style={{ ...linkStyle, padding: 0, color: '#EDEAE3' }} onClick={split}>Split</button>
          <button style={{ ...linkStyle, padding: 0 }} onClick={() => setConfirming(false)}>Cancel</button>
        </div>
      ) : (
        <button style={linkStyle} onClick={() => setConfirming(true)}>Wrong shape?</button>
      ))}
      {splitting && <div style={{ padding: '8px 0', fontSize: 12, color: muted }}>Splitting…</div>}
      {failed && <div role="alert" style={{ padding: '8px 0', fontSize: 12, color: muted }}>Couldn't split that hold. Try again.</div>}
    </div>
  );
}
