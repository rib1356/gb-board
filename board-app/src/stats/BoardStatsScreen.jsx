import { useMemo, useState } from 'react';
import {
  crewBoard, allTimeCrew, latestFAs, faTally, classics, popularLately, openProjects, leastClimbedLately, daysAgoLabel, openLabel,
} from '../lib/boardStats';
import { problemsOnPhoto } from '../lib/heatmap';
import Heatmap from './Heatmap';
import ProblemRow from './ProblemRow';
import { monthOf, previousMonth, nextMonth, monthName } from '../lib/dates';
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

const MONTH_COLUMNS = [['problems', 'Problems'], ['newTicks', 'New'], ['flashes', 'Flashes'], ['top', 'Top']];
const ALL_TIME_COLUMNS = [['sessions', 'Sessions'], ['problems', 'Problems'], ['flashes', 'Flashes'], ['top', 'Top']];

// The leader in each column is in bold; ties are all bold.
function CrewBoard({ rows, columns }) {
  const best = (key) => Math.max(...rows.map((r) => r[key] ?? -1));
  const leads = Object.fromEntries(columns.map(([key]) => [key, best(key)]));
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
          {columns.map(([key, label]) => <th key={key} style={head}>{label}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.name}>
            <td style={{ ...cellStyle, textAlign: 'left', color: '#EDEAE3', fontWeight: 600 }}>{row.name}</td>
            {columns.map(([key]) => cell(row, key, key !== 'top' ? row[key] : row.top === null ? '–' : `V${row.top}`))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MonthOrAllTime({ month, allTime, onChange }) {
  return (
    <div role="group" aria-label="Crew board" style={{ display: 'flex', gap: 8, marginTop: 18 }}>
      {[[monthName(month), false], ['All time', true]].map(([label, value]) => (
        <button key={label} type="button" aria-pressed={allTime === value} onClick={() => onChange(value)} style={{
          flex: 1, minHeight: 40, borderRadius: 8, fontSize: 13.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
          border: `1px solid ${allTime === value ? 'var(--accent)' : 'var(--line)'}`,
          background: allTime === value ? 'var(--accent)' : 'transparent', color: allTime === value ? '#17181A' : '#b8babd',
        }}>{label}</button>
      ))}
    </div>
  );
}

const NO_SESSIONS = [];

// `warmups` is null until they've loaded.
export default function BoardStatsScreen({
  problems, ticks, projectSessions = NO_SESSIONS, warmups = null, climberCount, today, votes, photoUrl, onOpenProblem,
  outlines = [], pickedPoint = null, onPickPoint, onSplitHold, onMapHolds, holdsLoaded = true,
}) {
  const month = monthOf(today);
  const [allTime, setAllTime] = useState(false);
  const popular = useMemo(() => (warmups ? popularLately(problems, ticks, warmups, today) : []), [problems, ticks, warmups, today]);
  const stats = useMemo(() => ({
    everyone: allTimeCrew(problems, ticks, projectSessions),
    crew: crewBoard(problems, ticks, month),
    lastMonthTop: crewBoard(problems, ticks, previousMonth(month)).find((r) => r.newTicks > 0) || null,
    fas: latestFAs(problems, ticks),
    tally: faTally(problems, ticks),
    classics: classics(problems, ticks, votes, today),
    open: openProjects(problems, ticks, today),
    dusty: leastClimbedLately(problems, ticks, today),
  }), [problems, ticks, projectSessions, votes, month, today]);

  return (
    <div style={{ marginTop: 18 }}>
      <h2 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 26, letterSpacing: 0.5, margin: 0 }}>Board stats</h2>
      <p style={{ margin: '2px 0 0', fontSize: 13, color: muted }}>
        {`${count(problems.length, 'problem')} · ${count(climberCount, 'climber')}`}
      </p>

      <MonthOrAllTime month={month} allTime={allTime} onChange={setAllTime} />
      <Section
        title={allTime ? 'All time crew board' : `${monthName(month)} crew board`}
        note={allTime ? 'problems still on the board' : `resets ${formatShortDate(`${nextMonth(month)}-01`)}`}
      >
        {allTime && stats.everyone.length > 0 ? <CrewBoard rows={stats.everyone} columns={ALL_TIME_COLUMNS} />
        : allTime ? <p style={{ margin: 0, padding: '10px 0', fontSize: 13, color: muted }}>No sends yet</p>
        : stats.crew.length > 0 ? <CrewBoard rows={stats.crew} columns={MONTH_COLUMNS} /> : (
          <div style={{ padding: '10px 0', fontSize: 13, color: muted }}>
            <p style={{ margin: 0 }}>{`No sends yet in ${monthName(month)}`}</p>
            {stats.lastMonthTop && (
              <p style={{ margin: '4px 0 0' }}>
                {`Last month: ${stats.lastMonthTop.name} ticked the most new problems (${stats.lastMonthTop.newTicks})`}
              </p>
            )}
          </div>
        )}
      </Section>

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

      {stats.classics.length > 0 && (
        <Section title="Classics" note="4★ and up · longest since a send">
          {stats.classics.map((p, i) => (
            <ProblemRow
              key={p.id} problem={p} first={i === 0} onOpen={onOpenProblem} meta={daysAgoLabel(p.daysAgo)}
              extra={<span aria-label={`${p.legacy ? p.rating : p.rating.toFixed(1)} stars`} style={{ color: '#C9A227', fontSize: 11, whiteSpace: 'nowrap' }}>{`★ ${p.legacy ? p.rating : p.rating.toFixed(1)}`}</span>}
            />
          ))}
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
