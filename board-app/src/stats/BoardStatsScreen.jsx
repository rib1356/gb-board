import { useMemo } from 'react';
import {
  crewBoard, latestFAs, faTally, popularLately, openProjects, leastClimbedLately, daysAgoLabel, openLabel,
  boardUse, gradeSpread, setters,
} from '../lib/boardStats';
import { problemsOnPhoto } from '../lib/heatmap';
import Columns from './Columns';
import Heatmap from './Heatmap';
import ProblemRow from './ProblemRow';
import { formatShortDate, sectionHeading } from '../ui';

const muted = '#8b8d91';
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const cellStyle = { padding: '8px 0', borderTop: '1px solid var(--line-soft)', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#c7c8cb' };

function Section({ title, note, children }) {
  return (
    <section style={{ marginTop: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
        <h3 style={{ ...sectionHeading, margin: 0 }}>{title}</h3>
        {note && <span style={{ fontSize: 11.5, color: muted, textAlign: 'right' }}>{note}</span>}
      </div>
      <div style={{ background: 'var(--card)', border: '1px solid var(--line-soft)', borderRadius: 12, padding: '2px 12px' }}>{children}</div>
    </section>
  );
}

const COLUMNS = [['sessions', 'Sessions'], ['sends', 'Sends'], ['problems', 'Problems'], ['flashes', 'Flashes'], ['top', 'Top']];

// The leader in each column is in bold; ties are all bold.
function CrewBoard({ rows }) {
  const best = (key) => Math.max(...rows.map((r) => r[key] ?? -1));
  const leads = Object.fromEntries(COLUMNS.map(([key]) => [key, best(key)]));
  const cell = (row, key, text) => {
    const lead = row[key] !== null && row[key] === leads[key] && (key === 'top' || leads[key] > 0);
    return <td key={key} style={{ ...cellStyle, ...(lead && { color: '#EDEAE3', fontWeight: 700 }) }}>{text}</td>;
  };
  const head = { fontSize: 10.5, color: muted, fontWeight: 600, textAlign: 'right', padding: '8px 0 6px' };
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
      <thead>
        <tr>
          <th style={{ ...head, textAlign: 'left' }}>Climber</th>
          {COLUMNS.map(([key, label]) => <th key={key} style={head}>{label}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.name}>
            <td style={{ ...cellStyle, textAlign: 'left', color: '#EDEAE3', fontWeight: 600 }}>{row.name}</td>
            {COLUMNS.map(([key]) => cell(row, key, key !== 'top' ? row[key] : row.top === null ? '–' : `V${row.top}`))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const startsMonth = ({ weekStart }) => Number(weekStart.slice(8)) <= 7;

// Names a month under its first full week. The chart can open mid-month: that
// one's named too, unless the next month's name is too close to fit.
function weekColumns(weeks) {
  return weeks.map((week, i) => {
    const named = startsMonth(week) || (i === 0 && !weeks.slice(1, 3).some(startsMonth));
    return { key: week.weekStart, value: week.days, startsHere: true, label: named ? formatShortDate(week.weekStart).split(' ')[1] : null };
  });
}

const NO_SESSIONS = [];

// `warmups` is null until they've loaded.
export default function BoardStatsScreen({
  problems, ticks, projectSessions = NO_SESSIONS, warmups = null, climberCount, today, photoUrl, onOpenProblem,
  outlines = [], pickedPoint = null, onPickPoint, onSplitHold, onMapHolds, holdsLoaded = true,
}) {
  const popular = useMemo(() => (warmups ? popularLately(problems, ticks, warmups, today) : []), [problems, ticks, warmups, today]);
  const stats = useMemo(() => ({
    crew: crewBoard(problems, ticks, projectSessions),
    fas: latestFAs(problems, ticks),
    tally: faTally(problems, ticks),
    open: openProjects(problems, ticks, today),
    dusty: leastClimbedLately(problems, ticks, today),
    use: boardUse(ticks, projectSessions, today),
    spread: gradeSpread(problems),
    setters: setters(problems),
  }), [problems, ticks, projectSessions, today]);

  return (
    <div style={{ marginTop: 18 }}>
      <h2 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 26, letterSpacing: 0.5, margin: 0 }}>Board stats</h2>
      <p style={{ margin: '2px 0 0', fontSize: 13, color: muted }}>
        {`${count(problems.length, 'problem')} · ${count(climberCount, 'climber')}`}
      </p>

      <Section title="Crew board" note="all time">
        {stats.crew.length > 0 ? <CrewBoard rows={stats.crew} /> : <p style={{ margin: 0, padding: '10px 0', fontSize: 13, color: muted }}>No sends yet</p>}
      </Section>

      {stats.use.days > 0 && (
        <Section title="Board use" note={`days climbed each week · ${stats.use.days} so far`}>
          <Columns
            items={weekColumns(stats.use.weeks)}
            summary={`Days climbed each week: ${stats.use.weeks.map((w) => `${formatShortDate(w.weekStart)}, ${w.days}`).join('; ')}`}
          />
        </Section>
      )}

      {stats.fas.length > 0 && (
        <Section title="Latest FAs" note="first to send">
          {stats.fas.map((fa, i) => (
            <ProblemRow key={fa.id} problem={fa} first={i === 0} onOpen={onOpenProblem} meta={`${fa.climber} · ${formatShortDate(fa.date)}`} />
          ))}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', fontSize: 12.5, color: '#c7c8cb', padding: '9px 0 8px', borderTop: '1px solid var(--line-soft)' }}>
            <b style={{ color: '#EDEAE3' }}>Most FAs</b>
            {stats.tally.map((t) => <span key={t.name}>{t.name} <b style={{ color: '#EDEAE3' }}>{t.count}</b></span>)}
          </div>
        </Section>
      )}

      {popular.length > 0 && (
        <Section title="Popular lately" note="last 30 days, not warm-ups">
          {popular.map((p, i) => (
            <ProblemRow key={p.id} problem={p} first={i === 0} onOpen={onOpenProblem} meta={count(p.climbers, 'climber')} />
          ))}
        </Section>
      )}

      {stats.open.length > 0 && (
        <Section title="No FA yet" note={count(stats.open.length, 'open project')}>
          {stats.open.map((p, i) => (
            <ProblemRow
              key={p.id} problem={p} first={i === 0} onOpen={onOpenProblem}
              sub={[p.setter && `set by ${p.setter}`, p.daysOpen !== null && openLabel(p.daysOpen)].filter(Boolean).join(' · ')}
            />
          ))}
        </Section>
      )}

      {stats.dusty.length > 0 && (
        <Section title="Least climbed lately" note="longest since a send">
          {stats.dusty.map((p, i) => (
            <ProblemRow key={p.id} problem={p} first={i === 0} onOpen={onOpenProblem} meta={daysAgoLabel(p.daysAgo)} />
          ))}
        </Section>
      )}

      {stats.spread.grades.length > 0 && (
        <Section title="Grade spread" note={stats.spread.ungraded > 0 ? `problems at each grade · ${stats.spread.ungraded} ungraded` : 'problems at each grade'}>
          <Columns
            items={stats.spread.grades.map((g) => ({ key: g.grade, value: g.count, label: g.grade }))}
            summary={`Problems at each grade: ${stats.spread.grades.map((g) => `${g.grade}, ${g.count}`).join('; ')}`}
          />
        </Section>
      )}

      {stats.setters.length > 0 && (
        <Section title="Setters" note="problems on the board">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', fontSize: 13, color: '#c7c8cb', padding: '9px 0' }}>
            {stats.setters.map((t) => <span key={t.name}>{t.name} <b style={{ color: '#EDEAE3' }}>{t.count}</b></span>)}
          </div>
        </Section>
      )}

      {problemsOnPhoto(problems, photoUrl).length > 0 && (
        <Section title="Heatmap" note="no glow = free to set on · tap a hold to see its problems">
          <Heatmap
            key={photoUrl}
            problems={problems}
            photoUrl={photoUrl}
            outlines={outlines}
            pickedPoint={pickedPoint}
            onPickPoint={onPickPoint}
            onOpenProblem={onOpenProblem}
            onSplitHold={onSplitHold}
            onMapHolds={onMapHolds}
            holdsLoaded={holdsLoaded}
          />
        </Section>
      )}
    </div>
  );
}
