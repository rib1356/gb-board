import { useState } from 'react';

const muted = '#8b8d91';

export default function MapHoldsButton({ show, onMapHolds }) {
  const [progress, setProgress] = useState(null); // {done, total} while running
  const [failed, setFailed] = useState(false);
  if (!show) return null;

  const run = async () => {
    setFailed(false);
    setProgress({ done: 0, total: 0 });
    try {
      await onMapHolds(setProgress);
    } catch {
      setFailed(true);
    } finally {
      setProgress(null);
    }
  };

  return (
    <div style={{ marginTop: 8, fontSize: 11.5, color: muted, lineHeight: 1.4 }}>
      {progress ? (
        <div>{progress.total > 0 ? `Mapping holds… ${progress.done} of ${progress.total}` : 'Mapping holds…'}</div>
      ) : (
        <>
          <button onClick={run} style={{
            background: 'var(--line-soft)', border: '1px solid var(--line)', borderRadius: 8, color: '#EDEAE3',
            padding: '7px 12px', fontSize: 12.5, cursor: 'pointer', fontFamily: "'Inter'",
          }}>Map the holds</button>
          <div style={{ marginTop: 4 }}>Best on a computer: this outlines every hold in one go.</div>
          {failed && <div role="alert" style={{ marginTop: 4 }}>Couldn't finish mapping. Try again.</div>}
        </>
      )}
    </div>
  );
}
