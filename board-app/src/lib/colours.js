import { BOARD_BACKGROUND, BOARD_COLOUR } from './boardConfig';

// The colours anyone can pick in Settings. What you pick is kept on your own
// device; until you do, you get the ones the board's site is set up with.
//
// Only the app's own colours change. The ones that mean something stay put:
// hold types, sends (green), flashes (gold), projects (blue) and error text.

const STORAGE_KEY = 'board-app:colours';

// Bright enough for the dark button text, and to read on every background.
export const ACCENTS = [
  { id: 'orange', name: 'Orange', hex: '#D9552B', link: '#C08552' },
  { id: 'red', name: 'Red', hex: '#E5484D' },
  { id: 'peach', name: 'Peach', hex: '#F2A07B' },
  { id: 'sand', name: 'Sand', hex: '#D8B98A' },
  { id: 'yellow', name: 'Yellow', hex: '#F2C230' },
  { id: 'lime', name: 'Lime', hex: '#B5D33D' },
  { id: 'sage', name: 'Sage', hex: '#A9CB9C' },
  { id: 'emerald', name: 'Emerald', hex: '#35C97C' },
  { id: 'mint', name: 'Mint', hex: '#8EE6BD' },
  { id: 'teal', name: 'Teal', hex: '#2BB8AE' },
  { id: 'ice', name: 'Ice', hex: '#9CD3F0' },
  { id: 'purple', name: 'Purple', hex: '#A77BF3' },
  { id: 'magenta', name: 'Magenta', hex: '#DB55C8' },
  { id: 'pink', name: 'Pink', hex: '#E86BA5' },
  { id: 'chalk', name: 'Chalk', hex: '#EDEAE3' },
];

export const BACKGROUNDS = [
  { id: 'charcoal', name: 'Charcoal', bg: '#17181A', card: '#232427', line: '#3A3B3E', lineSoft: '#2A2B2E', sheet: '#1E1F22', raised: '#2B2C30', grid: '#34353A' },
  { id: 'black', name: 'Black', bg: '#0A0A0B', card: '#18181A', line: '#333336' },
  { id: 'slate', name: 'Slate', bg: '#161C21', card: '#222B32', line: '#3B4851' },
  { id: 'navy', name: 'Navy', bg: '#111827', card: '#1C2638', line: '#34415A' },
  { id: 'pine', name: 'Pine', bg: '#0B1C19', card: '#122A25', line: '#2A4C44' },
  { id: 'forest', name: 'Forest', bg: '#0F1D13', card: '#182B1D', line: '#304D37' },
  { id: 'moss', name: 'Moss', bg: '#171A0F', card: '#242918', line: '#424A2E' },
  { id: 'cocoa', name: 'Cocoa', bg: '#1C1613', card: '#2A211D', line: '#483B34' },
  { id: 'wine', name: 'Wine', bg: '#1E1216', card: '#2D1C22', line: '#4E343D' },
  { id: 'plum', name: 'Plum', bg: '#1C1420', card: '#2A1F30', line: '#473850' },
];

const find = (list, id) => list.find((o) => o.id === String(id).trim().toLowerCase());

export const BOARD_COLOURS = {
  accent: (find(ACCENTS, BOARD_COLOUR) ?? ACCENTS[0]).id,
  background: (find(BACKGROUNDS, BOARD_BACKGROUND) ?? BACKGROUNDS[0]).id,
};

export function loadColours() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    // Blocked or broken: the board's own will do.
  }
  return {
    accent: find(ACCENTS, saved?.accent)?.id ?? BOARD_COLOURS.accent,
    background: find(BACKGROUNDS, saved?.background)?.id ?? BOARD_COLOURS.background,
  };
}

export function saveColours(colours) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(colours));
  } catch {
    // Still applies until the page is closed.
  }
}

export function resetColours() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing saved to clear, then.
  }
  return BOARD_COLOURS;
}

// `amount` of the way from one hex colour to another.
function mix(from, to, amount) {
  const part = (i) => {
    const a = parseInt(from.slice(i, i + 2), 16);
    const b = parseInt(to.slice(i, i + 2), 16);
    return Math.round(a + (b - a) * amount).toString(16).padStart(2, '0');
  };
  return `#${part(1)}${part(3)}${part(5)}`.toUpperCase();
}

// The CSS variables the app is drawn with. index.css has the same set, for the
// moment before this runs.
export function colourVars({ accent, background }) {
  const a = find(ACCENTS, accent);
  const b = find(BACKGROUNDS, background);
  return {
    '--accent': a.hex,
    '--accent-soft': `${a.hex}22`,
    '--accent-band': `${a.hex}33`,
    '--link': a.link ?? mix(a.hex, '#A7A29A', 0.35),
    '--bg': b.bg,
    '--bg-glass': `${b.bg}ee`,
    '--card': b.card,
    '--line': b.line,
    '--line-soft': b.lineSoft ?? mix(b.card, b.line, 0.3),
    '--sheet': b.sheet ?? mix(b.bg, b.card, 0.6),
    '--raised': b.raised ?? mix(b.card, b.line, 0.35),
    '--grid': b.grid ?? mix(b.card, b.line, 0.75),
  };
}

export function applyColours(colours) {
  const vars = colourVars(colours);
  for (const [name, value] of Object.entries(vars)) document.documentElement.style.setProperty(name, value);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', vars['--bg']);
}
