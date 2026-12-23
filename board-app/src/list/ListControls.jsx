import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ChevronDown, Search, X } from 'lucide-react';
import { SORTS, UNGRADED, gradesLabel } from '../lib/problemList';
import { inputStyle } from '../ui';

const pill = (on) => ({
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3, flexShrink: 0, height: 40, boxSizing: 'border-box',
  padding: '0 10px', borderRadius: 8, fontSize: 13.5, fontWeight: 600, fontFamily: 'inherit', whiteSpace: 'nowrap', cursor: 'pointer',
  background: on ? 'var(--accent)' : 'var(--card)', border: `1px solid ${on ? 'var(--accent)' : 'var(--line)'}`,
  color: on ? '#17181A' : '#EDEAE3',
});

// Search, sort and filters for the main list, on one line: search and the
// grades open below it only when wanted. `gradeOptions` are the grades
// there are problems at; `grades` are the ones picked, none meaning all.
export default function ListControls({
  search, onSearch, searchOpen, onSearchOpen, sort, onSort, gradeOptions, grades, onGrades,
  unsentOnly, onUnsentOnly,
}) {
  const [picking, setPicking] = useState(false);
  const inputRef = useRef(null);
  // Putting the box away clears it, so nothing is ever filtered out of sight.
  const toggleSearch = () => {
    if (searchOpen) onSearch('');
    // iOS only brings the keyboard up for a focus inside the tap itself.
    flushSync(() => onSearchOpen(!searchOpen));
    inputRef.current?.focus();
  };
  const toggle = (grade) => onGrades(grades.includes(grade) ? grades.filter((g) => g !== grade) : [...grades, grade]);

  return (
    <>
      <div style={{ display: 'flex', gap: 6, marginBottom: searchOpen || picking ? 8 : 14 }}>
        <button type="button" aria-label="Search" aria-expanded={searchOpen} onClick={toggleSearch} style={{ ...pill(searchOpen), width: 40, padding: 0 }}>
          <Search size={17} aria-hidden="true" />
        </button>
        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <select aria-label="Sort problems" value={sort} onChange={(e) => onSort(e.target.value)} style={{
            ...pill(false), display: 'block', width: '100%', padding: '0 26px 0 10px', textOverflow: 'ellipsis',
            WebkitAppearance: 'none', appearance: 'none',
          }}>
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" color="#8b8d91" style={{ position: 'absolute', right: 7, top: 12, pointerEvents: 'none' }} />
        </div>
        <button type="button" aria-expanded={picking} aria-label={`Grades: ${gradesLabel(grades) || 'all'}`} onClick={() => setPicking((prev) => !prev)} style={pill(grades.length > 0)}>
          {gradesLabel(grades) || 'Grade'}
          <ChevronDown size={16} aria-hidden="true" style={{ transform: picking ? 'rotate(180deg)' : 'none' }} />
        </button>
        <button type="button" aria-pressed={unsentOnly} onClick={() => onUnsentOnly(!unsentOnly)} style={pill(unsentOnly)}>Unsent</button>
      </div>

      {searchOpen && (
        <div style={{ position: 'relative', marginBottom: picking ? 8 : 14 }}>
          <Search size={16} color="#8b8d91" aria-hidden="true" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
          <input
            ref={inputRef}
            type="search"
            className="problem-search"
            enterKeyHint="search"
            // Every word has to match, so one "corrected" slang name
            // would empty the list.
            autoCorrect="off"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            aria-label="Search problems"
            placeholder="Name, setter or grade"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            // Search on the phone keyboard just puts it away; the list
            // is already filtered.
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            // 16px: any smaller and iOS Safari zooms the page on focus.
            style={{ ...inputStyle, marginTop: 0, fontSize: 16, padding: '9px 38px 9px 36px', WebkitAppearance: 'none', appearance: 'none' }}
          />
          {search && (
            <button type="button" aria-label="Clear search" onClick={() => { onSearch(''); inputRef.current?.focus(); }} style={{
              position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', width: 32, height: 32,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'none', border: 'none', color: '#8b8d91', cursor: 'pointer', padding: 0,
            }}>
              <X size={16} />
            </button>
          )}
        </div>
      )}

      {picking && (
        <div role="group" aria-label="Pick grades" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(35px, 1fr))', gap: 5, marginBottom: 14 }}>
          {gradeOptions.map((g) => (
            <button key={g} type="button" aria-pressed={grades.includes(g)} onClick={() => toggle(g)} style={{ ...pill(grades.includes(g)), padding: 0, fontSize: g === UNGRADED ? 11.5 : 13 }}>
              {g === UNGRADED ? 'None' : g}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
