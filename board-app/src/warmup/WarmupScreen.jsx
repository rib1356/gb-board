import { useState, useEffect } from 'react';
import { Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { FEELS } from '../lib/warmup';
import { formatShortDate, rungBadge, sectionHeading, linkButton, primaryButton, rungRow } from '../ui';

const FEELS_BY_VALUE = Object.fromEntries(FEELS.map((f) => [f.value, f]));

export default function WarmupScreen({ rungs, problems, sessions, climber, onFocus, onEdit, onStart, onDeleteSession }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const byId = new Map(problems.map((p) => [p.id, p]));
  const focusedId = rungs[selectedIndex]?.problemId;
  const focusedProblemId = focusedId && byId.has(focusedId) ? focusedId : null;

  useEffect(() => { onFocus(focusedProblemId); }, [focusedProblemId, onFocus]);

  if (rungs.length === 0) {
    return (
      <div style={{ marginTop: 22, textAlign: 'center', padding: '20px 10px', color: '#8b8d91' }}>
        <p style={{ fontSize: 15, fontWeight: 600, color: '#EDEAE3', margin: '0 0 6px' }}>No warm-up yet</p>
        <p style={{ fontSize: 13.5, margin: '0 0 14px' }}>Pick the problems you like to warm up on, and add random slots for variety.</p>
        <button onClick={onEdit} style={primaryButton(true)}>Build your ladder</button>
      </div>
    );
  }

  const canStart = Boolean(climber);
  return (
    <div style={{ marginTop: 18 }}>
      {/* First thing under the photo: it's what you came here to tap. */}
      <button onClick={onStart} disabled={!canStart} style={{ ...primaryButton(canStart), width: '100%', marginBottom: 18 }}>
        {canStart ? 'Start warm-up' : 'Select who you are first'}
      </button>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h2 style={sectionHeading}>Warm-up ladder · {rungs.length} rungs</h2>
        <button onClick={onEdit} style={linkButton}><Pencil size={14} /> Edit</button>
      </div>
      {rungs.map((rung, i) => {
        const problem = rung.problemId ? byId.get(rung.problemId) : null;
        const removed = rung.problemId && !problem;
        const badge = rungBadge(rung.grade, problem);
        return (
          <button key={i} onClick={() => setSelectedIndex(i)} style={rungRow(i === selectedIndex, removed)}>
            <span style={{ color: '#8b8d91', width: 18 }}>{i + 1}</span>
            <span style={badge.style}>{badge.text}</span>
            <span style={{ flex: 1, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 6 }}>
              {!rung.problemId && <><RefreshCw size={13} /><span>random {rung.grade}</span></>}
              {problem && problem.name}
              {removed && 'Problem removed'}
            </span>
          </button>
        );
      })}
      {climber && sessions.length > 0 && (
        <div style={{ marginTop: 22 }}>
          <h2 style={sectionHeading}>Last sessions</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {sessions.map((s) => {
            const feel = FEELS_BY_VALUE[s.feel];
            return (
              <li key={s.id} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', fontSize: 13.5, color: '#c7c8cb', padding: '2px 0', borderBottom: '1px solid var(--line-soft)' }}>
                {/* The notes wrap under the row; the delete button stays level
                    with the first line. */}
                <span style={{ padding: `9px 0 ${s.notes ? 8 : 9}px`, minWidth: 0 }}>
                  {formatShortDate(s.done_on)}
                  {feel && <> · <span style={{ color: feel.color, fontWeight: 700 }}>{feel.label}</span></>}
                  {` · ${s.sent_ids.length}/${s.problem_ids.length}`}
                  {s.notes && (
                    <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: '#8b8d91', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{s.notes}</span>
                  )}
                </span>
                <button
                  aria-label={`Delete session from ${formatShortDate(s.done_on)}${s.climbed_by ? ` by ${s.climbed_by}` : ''}`}
                  onClick={() => onDeleteSession(s.id)}
                  style={{ background: 'none', border: 'none', color: '#8b8d91', cursor: 'pointer', padding: 10, display: 'flex' }}
                ><Trash2 size={14} /></button>
              </li>
            );
          })}
          </ul>
        </div>
      )}
    </div>
  );
}

