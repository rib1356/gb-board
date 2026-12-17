export const inputStyle = {
  width: '100%', boxSizing: 'border-box', background: 'var(--card)', border: '1px solid var(--line)',
  borderRadius: 8, padding: '10px 12px', color: '#EDEAE3', fontSize: 14.5, fontFamily: "'Inter'", marginTop: 4,
};

export const gradeBadgeStyle = {
  fontFamily: "'JetBrains Mono', monospace", background: 'var(--bg)', border: '1px solid var(--line)',
  color: 'var(--accent)', fontSize: 13, fontWeight: 700, padding: '4px 10px', borderRadius: 6,
};

// A grade that only comes from votes: grey and dashed, so it never passes for
// a real one.
export const provisionalBadgeStyle = { ...gradeBadgeStyle, color: '#8b8d91', border: '1px dashed var(--line)' };

// A warm-up rung's grade badge, marked "?" when its problem's grade is only
// provisional.
export function rungBadge(grade, problem) {
  return problem?.gradeProvisional
    ? { style: provisionalBadgeStyle, text: `${grade}?` }
    : { style: gradeBadgeStyle, text: grade };
}

export function formatShortDate(dateStr) {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// Projects' own colour: nothing else in the app is blue, so it never reads as
// a send (green), a flash (gold) or a grade (orange). Ink is the dark text on it.
export const projectBlue = '#5B8DEF';
export const projectBlueInk = '#0E1A33';

export const sectionHeading = { fontSize: 12, color: '#8b8d91', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, margin: '0 0 8px' };

export const linkButton = { display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', color: 'var(--link)', fontWeight: 600, fontSize: 14, cursor: 'pointer', padding: 0 };

export function primaryButton(enabled) {
  return {
    background: enabled ? 'var(--accent)' : 'var(--line)', color: '#17181A', border: 'none', borderRadius: 8,
    padding: '11px 16px', fontWeight: 700, fontSize: 14.5, cursor: enabled ? 'pointer' : 'not-allowed',
  };
}

export function rungRow(active, muted) {
  return {
    width: '100%', display: 'flex', alignItems: 'center', gap: 10, background: active ? 'var(--raised)' : 'var(--card)',
    border: `1px solid ${active ? 'var(--accent)' : 'var(--line-soft)'}`, borderRadius: 10, padding: '10px 12px', marginBottom: 8,
    color: muted ? '#6d6f73' : '#EDEAE3', fontSize: 14.5, cursor: 'pointer', fontFamily: "'Inter'",
  };
}

// Kept for screen readers (and for tests reading a button's name), never shown.
export const visuallyHidden = {
  position: 'absolute', width: 1, height: 1, padding: 0, margin: -1,
  overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0,
};
