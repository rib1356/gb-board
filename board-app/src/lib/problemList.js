export const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'grade-asc', label: 'Grade ↑' },
  { value: 'grade-desc', label: 'Grade ↓' },
  { value: 'top-rated', label: 'Top rated' },
  { value: 'not-lately', label: 'Neglected' },
];

// 'V10' -> 10; anything ungraded or unparseable -> null.
export function gradeNumber(grade) {
  const match = /^V(\d+)$/.exec(grade || '');
  return match ? Number(match[1]) : null;
}

// The grade a problem shows: its real grade, or the one its votes give it when
// it has none (see withShownGrades). Problems that never went through
// withShownGrades just have their real grade.
export function gradeOf(p) {
  return p.shownGrade ?? p.grade;
}

// The grade as printed next to a problem: "V5", "V5?" when it only comes from
// votes, or '' when there's none.
export function gradeLabel(p) {
  const grade = gradeOf(p);
  if (!grade) return '';
  return p.gradeProvisional ? `${grade}?` : grade;
}

// The board list's search. Every word in the query has to match: inside the
// name or the setter, or the whole shown grade -- exact, so "v1" doesn't pull
// in V10 to V17. Plain `includes`, so a typed bracket or dot is just text.
export function matchesSearch(problem, query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const name = (problem.name || '').toLowerCase();
  const setter = (problem.setter || '').toLowerCase();
  const grade = (gradeOf(problem) || '').toLowerCase();
  return words.every((w) => name.includes(w) || setter.includes(w) || w === grade);
}

// Stands in for a grade in the grade filter, for problems without one.
export const UNGRADED = 'none';
const gradeKey = (p) => (gradeNumber(gradeOf(p)) === null ? UNGRADED : gradeOf(p));
const byGrade = (a, b) => (a === UNGRADED) - (b === UNGRADED) || gradeNumber(a) - gradeNumber(b);

// The grades to pick from: ones with a problem, easiest first, ungraded last.
// A picked one stays even if its last problem goes, so it can be unpicked.
export function gradeOptions(problems, picked = []) {
  return [...new Set([...problems.map(gradeKey), ...picked])].sort(byGrade);
}

// The picked grades, short enough for a button: "V4", "V4, V5", "V3–V6" or "4 grades".
export function gradesLabel(picked) {
  const names = [...picked].sort(byGrade).map((g) => (g === UNGRADED ? 'No grade' : g));
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  const numbers = names.map(gradeNumber);
  if (names.length === 2 && !numbers.includes(null)) return names.join(', ');
  const inARow = numbers.every((n, i) => n !== null && (i === 0 || n === numbers[i - 1] + 1));
  return inARow ? `${names[0]}–${names[names.length - 1]}` : `${names.length} grades`;
}

// What each sort goes by, and which way. Problems with nothing to go by (no
// grade, no stars, never sent) come last whichever way it runs.
const SORT_BY = {
  'grade-asc': [(p) => gradeNumber(gradeOf(p)), 1],
  'grade-desc': [(p) => gradeNumber(gradeOf(p)), -1],
  'top-rated': [(p, stars) => stars.get(p.id) ?? null, -1],
  'not-lately': [(p) => p.last_sent_on || null, 1],
};

// Input is expected newest-first (as listProblems returns it); Array.prototype.sort
// is stable, so problems that tie stay newest-first.
// sentIds, when given, is one climber's sent problems -- unsentOnly then means
// unsent by them, not by anyone on the board. grades is any of gradeOptions,
// none meaning all. stars is problem id -> average, for Top rated.
export function sortAndFilterProblems(problems, {
  sort = 'newest', unsentOnly = false, sentIds = null, search = '', grades = [], stars = new Map(),
} = {}) {
  const isSent = sentIds ? (p) => sentIds.has(p.id) : (p) => p.send_count > 0;
  const list = problems.filter((p) => (
    (!search.trim() || matchesSearch(p, search)) && (!unsentOnly || !isSent(p)) && (grades.length === 0 || grades.includes(gradeKey(p)))
  ));
  if (!SORT_BY[sort]) return list;
  const [valueOf, direction] = SORT_BY[sort];
  return list.sort((a, b) => {
    const va = valueOf(a, stars);
    const vb = valueOf(b, stars);
    if (va === null || vb === null) return (va === null) - (vb === null);
    return (va < vb ? -1 : va > vb ? 1 : 0) * direction;
  });
}

// Mirrors what the database does to a problem when a tick is inserted, so the
// list stays right without a refetch.
export function applySend(problems, problemId, sentOn) {
  return problems.map((p) => (p.id === problemId ? {
    ...p,
    send_count: (p.send_count || 0) + 1,
    last_sent_on: p.last_sent_on && p.last_sent_on > sentOn ? p.last_sent_on : sentOn,
  } : p));
}
