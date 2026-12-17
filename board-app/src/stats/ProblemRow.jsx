import { gradeLabel } from '../lib/problemList';

const mono = "'JetBrains Mono', monospace";
const muted = '#8b8d91';

// meta sits on the right; sub, when given, goes on a second line under the
// name so a long detail never squeezes the name out.
export default function ProblemRow({ problem, meta, sub, extra, first, onOpen }) {
  return (
    <button onClick={() => onOpen(problem.id)} style={{
      width: '100%', display: 'flex', alignItems: 'center', gap: 9, background: 'none', border: 'none',
      borderTop: first ? 'none' : '1px solid var(--line-soft)', color: '#EDEAE3', padding: '10px 0', cursor: 'pointer',
      textAlign: 'left', fontFamily: "'Inter'", fontSize: 13.5,
    }}>
      <span style={{ minWidth: 24, flexShrink: 0, fontFamily: mono, fontSize: 12, fontWeight: 700, color: problem.gradeProvisional ? '#8b8d91' : 'var(--accent)' }}>{gradeLabel(problem) || '–'}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{problem.name}</span>
        {sub && <span style={{ display: 'block', marginTop: 2, fontSize: 12, color: muted }}>{sub}</span>}
      </span>
      {extra}
      {meta && <span style={{ fontSize: 12, color: muted, whiteSpace: 'nowrap' }}>{meta}</span>}
    </button>
  );
}
