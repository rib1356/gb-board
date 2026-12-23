import { describe, it, expect } from 'vitest';
import {
  boardUse, crewBoard, firstAscents, gradeSpread, setters, latestFAs, faTally, popularLately, openProjects, leastClimbedLately,
  daysAgoLabel, openLabel,
} from './boardStats';

const P = (id, name, grade, extra = {}) => ({ id, name, grade, setter: 'Rob', rating: null, created_at: '2026-09-01T12:00:00Z', ...extra });
const T = (id, problemId, sentBy, sentOn, extra = {}) => ({
  id, problem_id: problemId, sent_by: sentBy, sent_on: sentOn, created_at: `${sentOn}T18:00:00Z`, flash: false, ...extra,
});

describe('boardUse', () => {
  const worked = (on) => ({ problem_id: 'p1', climber: 'Rob', worked_on: on });

  it('counts days with anyone on the board by week, quiet weeks and this one included', () => {
    const ticks = [T('t1', 'p1', 'Rob', '2026-10-01'), T('t2', 'p1', 'Shawn', '2026-10-01'), T('t3', 'p1', null, '2026-10-04')];
    expect(boardUse(ticks, [worked('2026-10-01'), worked('2026-10-13')], '2026-10-21')).toEqual({
      days: 3,
      weeks: [
        { weekStart: '2026-09-28', days: 2 }, { weekStart: '2026-10-05', days: 0 },
        { weekStart: '2026-10-12', days: 1 }, { weekStart: '2026-10-19', days: 0 },
      ],
    });
  });

  it('keeps to the latest weeks once there are a lot, but counts every day', () => {
    const use = boardUse([T('t1', 'p1', 'Rob', '2025-01-01'), T('t2', 'p1', 'Rob', '2026-10-20')], [], '2026-10-21', 3);
    expect(use.days).toBe(2);
    expect(use.weeks.map((w) => w.weekStart)).toEqual(['2026-10-05', '2026-10-12', '2026-10-19']);
  });

  it('is empty before anyone has climbed', () => {
    expect(boardUse([], [], '2026-10-21')).toEqual({ days: 0, weeks: [] });
  });
});

describe('gradeSpread', () => {
  it('counts problems at every grade up to the hardest, gaps included', () => {
    expect(gradeSpread([P('p1', 'A', 'V1'), P('p2', 'B', 'V3'), P('p3', 'C', 'V3'), P('p4', 'D', '')])).toEqual({
      grades: [{ grade: 'V0', count: 0 }, { grade: 'V1', count: 1 }, { grade: 'V2', count: 0 }, { grade: 'V3', count: 2 }],
      ungraded: 1,
    });
    expect(gradeSpread([P('p1', 'A', '')])).toEqual({ grades: [], ungraded: 1 });
  });
});

describe('setters', () => {
  it('credits everyone who set a problem, however it was typed', () => {
    const by = (...names) => names.map((setter, i) => P(`p${i}`, 'x', 'V1', { setter }));
    expect(setters(by('Rob', 'Rob + Shawn', 'shawn & Rob', 'Sandy', 'Rob and Will', null, ''))).toEqual([
      { name: 'Rob', count: 4 }, { name: 'Shawn', count: 2 }, { name: 'Sandy', count: 1 }, { name: 'Will', count: 1 },
    ]);
  });
});

describe('firstAscents', () => {
  const PROBLEMS = [P('p1', 'Gaston Traverse', 'V5'), P('p2', 'Crimpy Corner', 'V3'), P('p3', 'Jug Haul', 'V2')];

  it('gives the FA to the first send, breaking a same-day tie by whichever was logged first', () => {
    const ticks = [
      T('t1', 'p1', 'Shawn', '2026-09-02'),
      T('t2', 'p1', 'Rob', '2026-09-02', { created_at: '2026-09-02T09:00:00Z' }),
      T('t3', 'p1', 'Rob', '2026-09-10'),
      T('t4', 'p1', 'Will', '2026-09-11'),
    ];
    expect(firstAscents(PROBLEMS, ticks).get('p1')).toEqual({
      climber: 'Rob', date: '2026-09-02', loggedAt: '2026-09-02T09:00:00Z',
    });
  });

  it('gives nobody the FA when the first send was logged without a name', () => {
    const fas = firstAscents(PROBLEMS, [T('t1', 'p2', null, '2026-08-30'), T('t2', 'p2', 'Rob', '2026-09-01')]);
    expect(fas.get('p2')).toBeNull();
  });

  it('leaves out problems never sent, and sends on problems no longer on the board', () => {
    const fas = firstAscents(PROBLEMS, [T('t1', 'p9', 'Rob', '2026-09-01')]);
    expect(fas.has('p3')).toBe(false);
    expect(fas.has('p9')).toBe(false);
  });
});

describe('latestFAs and faTally', () => {
  const PROBLEMS = [P('p1', 'Gaston Traverse', 'V5'), P('p2', 'Crimpy Corner', 'V3'), P('p3', 'Jug Haul', 'V2'), P('p4', 'Old One', 'V1')];
  const ticks = [
    T('t1', 'p1', 'Rob', '2026-09-01'),
    T('t2', 'p2', 'Shawn', '2026-10-01'),
    T('t3', 'p3', 'Rob', '2026-10-01', { created_at: '2026-10-01T20:00:00Z' }),
    T('t4', 'p4', null, '2026-08-01'),
  ];

  it('lists the most recent FAs first, leaving out ones nobody got', () => {
    expect(latestFAs(PROBLEMS, ticks).map((f) => [f.name, f.climber])).toEqual([
      ['Jug Haul', 'Rob'], ['Crimpy Corner', 'Shawn'], ['Gaston Traverse', 'Rob'],
    ]);
    expect(latestFAs(PROBLEMS, ticks, 1)).toHaveLength(1);
  });

  it('counts FAs per climber, most first', () => {
    expect(faTally(PROBLEMS, ticks)).toEqual([{ name: 'Rob', count: 2 }, { name: 'Shawn', count: 1 }]);
  });
});

describe('crewBoard', () => {
  const PROBLEMS = [P('p1', 'A', 'V5'), P('p2', 'B', 'V3')];

  it('counts every send, each problem once, first-go flashes, the hardest send, and days on the board', () => {
    const ticks = [
      T('t1', 'p1', 'Rob', '2026-08-28', { flash: true }), T('t2', 'p1', 'Rob', '2026-10-02'), T('t3', 'p1', 'Rob', '2026-10-03'),
      T('t4', 'p1', 'Shawn', '2026-10-02'), T('t5', 'p2', 'Shawn', '2026-10-02'),
      T('t6', 'gone', 'Rob', '2026-10-09'), T('t7', 'p2', null, '2026-10-09'),
    ];
    const worked = (problemId, climber, on) => ({ problem_id: problemId, climber, worked_on: on });
    const sessions = [worked('p2', 'Rob', '2026-10-03'), worked('p2', 'Rob', '2026-10-05'), worked('p2', 'Emily', '2026-10-05'), worked('gone', 'Will', '2026-10-05')];
    expect(crewBoard(PROBLEMS, ticks, sessions)).toEqual([
      { name: 'Shawn', sessions: 1, sends: 2, problems: 2, flashes: 0, top: 5 },
      { name: 'Rob', sessions: 4, sends: 3, problems: 1, flashes: 1, top: 5 },
      { name: 'Emily', sessions: 1, sends: 0, problems: 0, flashes: 0, top: null },
    ]);
  });
});

describe('popularLately', () => {
  it('ranks the last 30 days by different climbers, then sends, then the latest send', () => {
    const PROBLEMS = [P('p1', 'A', 'V1'), P('p2', 'B', 'V2'), P('p3', 'C', 'V3'), P('p4', 'D', 'V4')];
    const ticks = [
      T('t1', 'p1', 'Rob', '2026-10-21'), T('t2', 'p1', 'Shawn', '2026-09-22'), // 30 days ago, today included
      T('t3', 'p2', 'Rob', '2026-10-01'), T('t4', 'p2', 'Rob', '2026-10-02'),
      T('t5', 'p3', 'Will', '2026-10-05'),
      T('t6', 'p4', 'Rob', '2026-09-21'), T('t7', 'p4', 'Shawn', '2026-09-20'), // too long ago
      T('t8', 'p4', null, '2026-10-20'), // no name -- not a climber
    ];
    expect(popularLately(PROBLEMS, ticks, [], '2026-10-21').map((p) => [p.name, p.climbers])).toEqual([
      ['A', 2], ['B', 1], ['C', 1],
    ]);
  });

  it("leaves out sends from that climber's warm-up, but not the same problem on another day", () => {
    const PROBLEMS = [P('p1', 'Warm-up', 'V1'), P('p2', 'Proper', 'V4')];
    const ticks = [
      T('t1', 'p1', 'Rob', '2026-10-20'), T('t2', 'p1', 'Rob', '2026-10-21'), T('t3', 'p1', 'Shawn', '2026-10-18'),
      T('t4', 'p2', 'Rob', '2026-10-20'), T('t5', 'p2', 'Shawn', '2026-10-20'),
    ];
    const warmup = (climber, on) => ({ climbed_by: climber, done_on: on, sent_ids: ['p1'] });
    const list = popularLately(PROBLEMS, ticks, [warmup('Rob', '2026-10-20'), warmup('Rob', '2026-10-21')], '2026-10-21');
    expect(list.map((p) => [p.name, p.climbers])).toEqual([['Proper', 2], ['Warm-up', 1]]);
  });
});

describe('openProjects', () => {
  it('lists problems nobody has sent, hardest first, ungraded last, then longest open', () => {
    const PROBLEMS = [
      P('p1', 'Sent', 'V6'),
      P('p2', 'Anon sent', 'V6'),
      P('p3', 'Hard', 'V5', { created_at: '2026-10-01T12:00:00Z' }),
      P('p4', 'Hard older', 'V5', { created_at: '2026-09-17T12:00:00Z', setter: 'Shawn' }),
      P('p5', 'Ungraded', '', { created_at: '2026-08-01T12:00:00Z' }),
      P('p6', 'Easy', 'V2', { created_at: '2026-10-20T12:00:00Z' }),
    ];
    const ticks = [T('t1', 'p1', 'Rob', '2026-10-01'), T('t2', 'p2', null, '2026-10-01')];
    expect(openProjects(PROBLEMS, ticks, '2026-10-21')).toEqual([
      { id: 'p4', name: 'Hard older', grade: 'V5', setter: 'Shawn', daysOpen: 34 },
      { id: 'p3', name: 'Hard', grade: 'V5', setter: 'Rob', daysOpen: 20 },
      { id: 'p6', name: 'Easy', grade: 'V2', setter: 'Rob', daysOpen: 1 },
      { id: 'p5', name: 'Ungraded', grade: '', setter: 'Rob', daysOpen: 81 },
    ]);
  });

  it("counts days open from the phone's own date, and copes with no created_at", () => {
    const PROBLEMS = [
      P('p1', 'Just after midnight', 'V3', { created_at: new Date(2026, 9, 21, 0, 15).toISOString() }),
      P('p2', 'Just before', 'V3', { created_at: new Date(2026, 9, 20, 23, 45).toISOString() }),
      P('p3', 'Unknown', 'V3', { created_at: undefined }),
    ];
    const byName = Object.fromEntries(openProjects(PROBLEMS, [], '2026-10-21').map((p) => [p.name, p.daysOpen]));
    expect(byName).toEqual({ 'Just after midnight': 0, 'Just before': 1, Unknown: null });
  });
});

describe('leastClimbedLately', () => {
  it("lists sent problems by how long it's been since a send, oldest first", () => {
    const PROBLEMS = [P('p1', 'A', 'V1'), P('p2', 'B', 'V2'), P('p3', 'Never', 'V3')];
    const ticks = [T('t1', 'p1', 'Rob', '2026-10-01'), T('t2', 'p1', 'Rob', '2026-10-20'), T('t3', 'p2', null, '2026-10-13')];
    expect(leastClimbedLately(PROBLEMS, ticks, '2026-10-21')).toEqual([
      { id: 'p2', name: 'B', grade: 'V2', lastSent: '2026-10-13', daysAgo: 8 },
      { id: 'p1', name: 'A', grade: 'V1', lastSent: '2026-10-20', daysAgo: 1 },
    ]);
  });
});

describe('labels', () => {
  it('reads naturally for 0, 1 and many', () => {
    expect([0, 1, 8].map(daysAgoLabel)).toEqual(['today', 'yesterday', '8 days ago']);
    expect([0, 1, 34].map(openLabel)).toEqual(['set today', 'open 1 day', 'open 34 days']);
  });
});

describe('provisional grades', () => {
  const PROBLEMS = [
    P('p1', 'Voted Five', '', { shownGrade: 'V5', gradeProvisional: true }),
    P('p2', 'Real Five', 'V5', { shownGrade: 'V5', gradeProvisional: false }),
    P('p3', 'Real Three', 'V3', { shownGrade: 'V3', gradeProvisional: false }),
  ];
  it('counts a provisional grade as the crew board top and in summaries', () => {
    const [row] = crewBoard(PROBLEMS, [T('t1', 'p1', 'Rob', '2026-10-02'), T('t2', 'p3', 'Rob', '2026-10-03')], []);
    expect(row.top).toBe(5);
    const open = openProjects(PROBLEMS, [], '2026-10-21');
    expect(open.map((p) => p.name).indexOf('Real Three')).toBe(2);
    expect(open.find((p) => p.id === 'p1')).toMatchObject({ grade: 'V5', gradeProvisional: true });
  });
});
