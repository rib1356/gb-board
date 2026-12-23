// How the highlighted holds look: a colour per hold type, how solid it is, and
// how much the photo behind is darkened. Kept on your own device, like the
// app's colours.
//
// A problem's highlight is saved as a picture with HOLD_COLORS already in it.
// That picture never changes: your own colours are swapped in when it's shown.

const STORAGE_KEY = 'board-app:holds';

export const HOLD_TYPES = ['start', 'hold', 'foot', 'finish'];

// What highlights are saved in, whatever anyone has picked.
export const HOLD_COLORS = {
  start: '#2E6B3E',
  hold: '#22C7C0',
  foot: '#9B5DE5',
  finish: '#D9552B',
};

export const HOLD_CHOICES = [
  { hex: '#2E6B3E', name: 'Green' },
  { hex: '#B8F03C', name: 'Lime' },
  { hex: '#FFD21F', name: 'Yellow' },
  { hex: '#D9552B', name: 'Orange' },
  { hex: '#F02D3A', name: 'Red' },
  { hex: '#FF4FB0', name: 'Pink' },
  { hex: '#9B5DE5', name: 'Purple' },
  { hex: '#2F7BFF', name: 'Blue' },
  { hex: '#22C7C0', name: 'Turquoise' },
  { hex: '#EDEAE3', name: 'White' },
];

export const STRENGTH = { min: 40, max: 100, usual: 65 };
export const DIM = { min: 0, max: 70, usual: 0 };

export const USUAL_HOLDS = { colours: HOLD_COLORS, strength: STRENGTH.usual, dim: DIM.usual };

const sameColours = (a, b) => HOLD_TYPES.every((t) => a[t] === b[t]);
export const isUsual = ({ colours, strength, dim }) => (
  sameColours(colours, HOLD_COLORS) && strength === STRENGTH.usual && dim === DIM.usual
);

// No two types share a colour: picking one that's taken swaps the two over.
export function pickHoldColour(colours, type, hex) {
  const taken = HOLD_TYPES.find((t) => t !== type && colours[t] === hex);
  return { ...colours, ...(taken && { [taken]: colours[type] }), [type]: hex };
}

const within = (value, { min, max, usual }) => (
  typeof value === 'number' && value >= min && value <= max ? value : usual
);

export function loadHoldStyle() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    // Blocked or broken: the usual look will do.
  }
  const picked = HOLD_TYPES.map((t) => saved?.colours?.[t]);
  const usable = picked.every((hex) => HOLD_CHOICES.some((c) => c.hex === hex)) && new Set(picked).size === HOLD_TYPES.length;
  return {
    colours: usable ? Object.fromEntries(HOLD_TYPES.map((t, i) => [t, picked[i]])) : HOLD_COLORS,
    strength: within(saved?.strength, STRENGTH),
    dim: within(saved?.dim, DIM),
  };
}

export function saveHoldStyle(style) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(style));
  } catch {
    // Still applies until the page is closed.
  }
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
// The darker edge segment.js draws round each hold (BORDER_BRIGHTNESS).
const edge = (hex) => rgb(hex).map((c) => Math.round(c * 0.45));

const SAVED_SHADES = Object.entries(HOLD_COLORS).flatMap(([type, hex]) => [
  { type, isEdge: false, rgb: rgb(hex) },
  { type, isEdge: true, rgb: edge(hex) },
]);

// Swaps the saved colours for the picked ones, in place. Each pixel goes to the
// nearest saved shade, since a see-through PNG doesn't give back exact colours.
export function recolourPixels(data, { colours, strength }) {
  const fills = Object.fromEntries(HOLD_TYPES.map((t) => [t, rgb(colours[t])]));
  const edges = Object.fromEntries(HOLD_TYPES.map((t) => [t, edge(colours[t])]));
  const nearest = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    let shade = nearest.get(key);
    if (!shade) {
      let best = Infinity;
      for (const s of SAVED_SHADES) {
        const far = (s.rgb[0] - data[i]) ** 2 + (s.rgb[1] - data[i + 1]) ** 2 + (s.rgb[2] - data[i + 2]) ** 2;
        if (far < best) { best = far; shade = s; }
      }
      nearest.set(key, shade);
    }
    const to = shade.isEdge ? edges[shade.type] : fills[shade.type];
    data[i] = to[0];
    data[i + 1] = to[1];
    data[i + 2] = to[2];
    // Scaled rather than set, so a hold's soft outer edge stays soft.
    if (!shade.isEdge) data[i + 3] = Math.min(255, Math.round((data[i + 3] * strength) / STRENGTH.usual));
  }
  return data;
}
