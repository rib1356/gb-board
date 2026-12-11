// Rules for the hold map: which real hold a tap belongs to, the heatmap's
// spots built on those holds, picking one, and the guards on an outline.
// Taps that no outline covers yet fall back to heatSpots' grouping.

import { heatSpots, problemsOnPhoto, MERGE_RADIUS } from './heatmap';
import { circleOutline, outlineContains, outlineArea, outlineCentre } from './outline';
import { gradeNumber, gradeOf } from './problemList';

export const MAX_OUTLINE_AREA = 0.012;
export const FALLBACK_RADIUS = MERGE_RADIUS;
export const PICK_RADIUS = 0.03;

const HAND_TYPES = new Set(['start', 'hold', 'finish']);
const isHandTap = (h) => HAND_TYPES.has(h.type) && !h.face;

const oldestFirst = (a, b) => (
  a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
);

// The outline a tap belongs to: a shape beats a circle, then the smaller area.
export function holdForTap(outlines, tap, aspect) {
  let best = null;
  let bestArea = Infinity;
  for (const o of outlines) {
    if (!outlineContains(o.outline, tap, aspect)) continue;
    const area = outlineArea(o.outline, aspect);
    const better = !best
      || (o.outline.kind === 'shape' && best.outline.kind !== 'shape')
      || (o.outline.kind === best.outline.kind && area < bestArea);
    if (better) {
      best = o;
      bestArea = area;
    }
  }
  return best;
}

// Stand-in problems holding only the taps no outline covers, plus every
// volume side, so heatSpots groups them exactly as it always has.
function uncoveredProblems(problems, photoUrl, outlines, aspect) {
  return problemsOnPhoto(problems, photoUrl).map((p) => ({
    ...p,
    holds: p.holds.filter((h) => (
      (HAND_TYPES.has(h.type) && h.face) || (isHandTap(h) && !holdForTap(outlines, h, aspect))
    )),
  }));
}

export function mapSpots(problems, photoUrl, outlines, aspect) {
  const byOutline = new Map();
  for (const p of [...problemsOnPhoto(problems, photoUrl)].sort(oldestFirst)) {
    for (const h of p.holds) {
      if (!isHandTap(h)) continue;
      const hit = holdForTap(outlines, h, aspect);
      if (!hit) continue;
      if (!byOutline.has(hit.id)) byOutline.set(hit.id, { hit, ids: [] });
      const entry = byOutline.get(hit.id);
      if (!entry.ids.includes(p.id)) entry.ids.push(p.id);
    }
  }
  const spots = [...byOutline.values()].map(({ hit, ids }) => ({
    key: `hold:${hit.id}`,
    ...outlineCentre(hit.outline),
    heat: ids.length,
    face: false,
    outlineId: hit.id,
    outline: hit.outline,
    problemIds: ids,
  }));
  for (const s of heatSpots(uncoveredProblems(problems, photoUrl, outlines, aspect), photoUrl, aspect)) {
    spots.push({
      key: s.key, x: s.x, y: s.y, heat: s.heat, face: s.face, outlineId: null, outline: null, problemIds: s.problemIds,
    });
  }
  return spots.filter((s) => s.heat >= 1);
}

export function pickHold(point, spots, outlines, aspect) {
  const hit = holdForTap(outlines, point, aspect);
  if (hit) {
    return spots.find((s) => s.outlineId === hit.id) ?? {
      key: `hold:${hit.id}`,
      ...outlineCentre(hit.outline),
      heat: 0,
      face: false,
      outlineId: hit.id,
      outline: hit.outline,
      problemIds: [],
    };
  }
  let best = null;
  let bestDist = PICK_RADIUS;
  for (const s of spots) {
    if (s.outlineId) continue;
    const d = Math.hypot(s.x - point.x, (s.y - point.y) * aspect);
    if (d <= bestDist) {
      best = s;
      bestDist = d;
    }
  }
  return best;
}

// The hand taps of problems on the photo that fall inside an outline.
function tapsInside(outline, problems, photoUrl, aspect) {
  const taps = [];
  for (const p of problemsOnPhoto(problems, photoUrl)) {
    for (const h of p.holds) {
      if (isHandTap(h) && outlineContains(outline, h, aspect)) taps.push({ x: h.x, y: h.y, problemId: p.id });
    }
  }
  return taps;
}

export function checkOutline(outline, problems, photoUrl, aspect) {
  for (const p of problemsOnPhoto(problems, photoUrl)) {
    const inside = p.holds.filter((h) => isHandTap(h) && outlineContains(outline, h, aspect));
    if (inside.length >= 2) return 'covers-two-holds';
  }
  return outlineArea(outline, aspect) > MAX_OUTLINE_AREA ? 'too-big' : 'ok';
}

export function tapsToMap(problems, photoUrl, outlines, aspect) {
  const stand = uncoveredProblems(problems, photoUrl, outlines, aspect)
    .map((p) => ({ ...p, holds: p.holds.filter(isHandTap) }));
  const groups = heatSpots(stand, photoUrl, aspect).map((g) => ({ ...g, taps: [] }));
  if (!groups.length) return [];
  for (const p of stand) {
    for (const h of p.holds) {
      let best = groups[0];
      let bestDist = Infinity;
      for (const g of groups) {
        const d = Math.hypot(g.x - h.x, (g.y - h.y) * aspect);
        if (d < bestDist) {
          best = g;
          bestDist = d;
        }
      }
      best.taps.push({ x: h.x, y: h.y, problemId: p.id, d: bestDist });
    }
  }
  return groups
    .map((g, i) => ({ g, i }))
    .sort((a, b) => b.g.heat - a.g.heat || a.i - b.i)
    .flatMap(({ g }) => g.taps.sort((a, b) => a.d - b.d).map(({ x, y, problemId }) => ({ x, y, problemId })));
}

export function needsMapping(problems, photoUrl, outlines, aspect) {
  return problemsOnPhoto(problems, photoUrl).some((p) => (
    p.holds.some((h) => isHandTap(h) && !holdForTap(outlines, h, aspect))
  ));
}

export function outlinesForSavedHolds(holds, { problems, photoUrl, outlines, aspect, toOutline }) {
  // Count the saved problem's own taps even when `problems` lacks it yet.
  const withSaved = [...problems, { id: '__saved__', created_at: '', photo_url: photoUrl, holds }];
  const accepted = [];
  for (const hold of holds) {
    if (!isHandTap(hold) || !hold._mask) continue;
    const covered = holdForTap(outlines, hold, aspect)
      || accepted.some((o) => outlineContains(o, hold, aspect));
    if (covered) continue;
    let outline = toOutline(hold._mask, hold);
    if (!outline || checkOutline(outline, withSaved, photoUrl, aspect) !== 'ok') {
      outline = circleOutline(hold.x, hold.y, FALLBACK_RADIUS);
    }
    accepted.push(outline);
  }
  return accepted;
}

export function splitOutline(outline, problems, photoUrl, aspect) {
  const inside = tapsInside(outline, problems, photoUrl, aspect);
  const stand = [{ id: '__split__', created_at: '', photo_url: photoUrl, holds: inside.map((t) => ({ ...t, type: 'hold' })) }];
  return heatSpots(stand, photoUrl, aspect).map((s) => circleOutline(s.x, s.y, FALLBACK_RADIUS));
}

export function problemsOnHold(spot, problems) {
  const ids = new Set(spot.problemIds);
  const rank = (p) => gradeNumber(gradeOf(p)) ?? Infinity;
  return problems
    .filter((p) => ids.has(p.id))
    .sort((a, b) => {
      const ga = rank(a);
      const gb = rank(b);
      if (ga !== gb) return ga < gb ? -1 : 1;
      return oldestFirst(b, a);
    });
}
