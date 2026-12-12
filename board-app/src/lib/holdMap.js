// Rules for the hold map: which real hold a tap belongs to, the heatmap's
// spots built on those holds, picking one, and the guards on an outline.
// Taps that no outline covers yet fall back to heatSpots' grouping.

import { heatSpots, problemsOnPhoto, MERGE_RADIUS } from './heatmap';
import { circleOutline, outlineContains, outlineEdgeDistance, outlineArea, outlineCentre } from './outline';
import { gradeNumber, gradeOf } from './problemList';

export const MAX_OUTLINE_AREA = 0.012;
export const FALLBACK_RADIUS = MERGE_RADIUS;
export const PICK_RADIUS = 0.03;
// How far off a shape's edge a tap can land and still belong to it.
export const TAP_SLOP = 0.006;

const HAND_TYPES = new Set(['start', 'hold', 'finish']);
const isHandTap = (h) => HAND_TYPES.has(h.type) && !h.face;

const oldestFirst = (a, b) => (
  a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
);

// A shape's bounding box, worked out once per outline object.
const boxes = new WeakMap();
function shapeBox(outline) {
  let box = boxes.get(outline);
  if (!box) {
    box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const [x, y] of outline.points) {
      if (x < box.minX) box.minX = x;
      if (x > box.maxX) box.maxX = x;
      if (y < box.minY) box.minY = y;
      if (y > box.maxY) box.maxY = y;
    }
    boxes.set(outline, box);
  }
  return box;
}
// Rounding headroom, so the box never turns away a tap the edge test takes.
const BOX_EPSILON = 1e-9;

// How a tap meets the outlines. `strict` is the outline that really contains
// it: the smallest shape, else the smallest circle. `near` is the shape whose
// edge is nearest, within TAP_SLOP, when nothing contains the tap.
export function matchTap(outlines, tap, aspect) {
  let inside = null;
  let insideArea = Infinity;
  let circle = null;
  let circleArea = Infinity;
  let near = null;
  let nearDist = Infinity;
  for (const o of outlines) {
    if (o.outline.kind === 'shape') {
      // A shape can't contain a tap outside its box, and its edge is no
      // nearer than the box.
      const box = shapeBox(o.outline);
      const bx = Math.max(box.minX - tap.x, 0, tap.x - box.maxX);
      const by = Math.max(box.minY - tap.y, 0, tap.y - box.maxY) * aspect;
      if (bx === 0 && by === 0 && outlineContains(o.outline, tap, aspect)) {
        const area = outlineArea(o.outline, aspect);
        if (area < insideArea) {
          inside = o;
          insideArea = area;
        }
      } else if (Math.hypot(bx, by) <= TAP_SLOP + BOX_EPSILON) {
        const d = outlineEdgeDistance(o.outline, tap, aspect);
        if (d <= TAP_SLOP && d < nearDist) {
          near = o;
          nearDist = d;
        }
      }
    } else if (outlineContains(o.outline, tap, aspect)) {
      const area = outlineArea(o.outline, aspect);
      if (area < circleArea) {
        circle = o;
        circleArea = area;
      }
    }
  }
  const strict = inside ?? circle;
  return { strict, near: strict ? null : near };
}

// The outline a tap belongs to, in this order: the smallest shape that
// contains it; else the smallest circle that contains it; else the shape
// whose edge is nearest, within TAP_SLOP.
export function holdForTap(outlines, tap, aspect) {
  const { strict, near } = matchTap(outlines, tap, aspect);
  return strict ?? near;
}

// Each mapped hold glows once, counting the problems with a hand tap on it.
// The taps no outline takes, plus every volume side, go to heatSpots as
// stand-in problems, so they group exactly as they always have.
export function mapSpots(problems, photoUrl, outlines, aspect) {
  const byOutline = new Map();
  const rest = [];
  for (const p of [...problemsOnPhoto(problems, photoUrl)].sort(oldestFirst)) {
    const left = [];
    for (const h of p.holds) {
      if (!HAND_TYPES.has(h.type)) continue;
      if (h.face) {
        left.push(h);
        continue;
      }
      const hit = holdForTap(outlines, h, aspect);
      if (!hit) {
        left.push(h);
        continue;
      }
      if (!byOutline.has(hit.id)) byOutline.set(hit.id, { hit, ids: [] });
      const entry = byOutline.get(hit.id);
      if (!entry.ids.includes(p.id)) entry.ids.push(p.id);
    }
    rest.push({ ...p, holds: left });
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
  for (const s of heatSpots(rest, photoUrl, aspect)) {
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
      if (isHandTap(h) && holdForTap([{ id: '__split__', outline }], h, aspect)) taps.push({ x: h.x, y: h.y, problemId: p.id });
    }
  }
  return taps;
}

// 'covers-two-holds' when one problem has two or more distinct holds inside
// the outline (all its starts count as one, all its finishes as one, each
// other hand tap as one), then 'too-big' past MAX_OUTLINE_AREA, else 'ok'.
// Strict containment: slop is for assigning taps, not for this guard.
export function checkOutline(outline, problems, photoUrl, aspect) {
  for (const p of problemsOnPhoto(problems, photoUrl)) {
    const holds = new Set();
    p.holds.forEach((h, i) => {
      if (!isHandTap(h) || !outlineContains(outline, h, aspect)) return;
      holds.add(h.type === 'hold' ? i : h.type);
    });
    if (holds.size >= 2) return 'covers-two-holds';
  }
  return outlineArea(outline, aspect) > MAX_OUTLINE_AREA ? 'too-big' : 'ok';
}

// Every hand tap no outline strictly contains, busiest group first. A tap only
// within slop of a shape is still here: the run decides whether it's a hold
// of its own (see outlineToSave).
export function tapsToMap(problems, photoUrl, outlines, aspect) {
  const stand = problemsOnPhoto(problems, photoUrl).map((p) => ({
    ...p,
    holds: p.holds.filter((h) => isHandTap(h) && !matchTap(outlines, h, aspect).strict),
  }));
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

// Whether any hand tap belongs to no hold at all. Slop counts here: a stray
// just off a shape that a run already looked at and skipped stays assigned to
// that shape, so the button goes once a run finishes.
export function needsMapping(problems, photoUrl, outlines, aspect) {
  return problemsOnPhoto(problems, photoUrl).some((p) => (
    p.holds.some((h) => isHandTap(h) && !holdForTap(outlines, h, aspect))
  ));
}

// One hold or two: the new outline's centre is inside the near shape, or the
// near shape's centre is inside the new outline.
function sameHold(outline, near, aspect) {
  return outlineContains(near, outlineCentre(outline), aspect)
    || outlineContains(outline, outlineCentre(near), aspect);
}

// What a write saves for a tap no outline strictly contains, given the
// outline traced from its mask (or null) and the shape it's within slop of
// (or null). Off a shape's edge, a missing outline means a stray tap and the
// same hold means nothing new: both save nothing. Otherwise the outline, or a
// circle when it's missing or fails the guards.
export function outlineToSave(outline, near, tap, problems, photoUrl, aspect) {
  if (near && (!outline || sameHold(outline, near.outline, aspect))) return null;
  if (!outline || checkOutline(outline, problems, photoUrl, aspect) !== 'ok') {
    return circleOutline(tap.x, tap.y, FALLBACK_RADIUS);
  }
  return outline;
}

export function outlinesForSavedHolds(holds, { problems, photoUrl, outlines, aspect, toOutline }) {
  // Count the saved problem's own taps even when `problems` lacks it yet.
  const withSaved = [...problems, { id: '__saved__', created_at: '', photo_url: photoUrl, holds }];
  const accepted = [];
  for (const hold of holds) {
    if (!isHandTap(hold) || !hold._mask) continue;
    const known = [...outlines, ...accepted.map((outline, i) => ({ id: `__accepted${i}__`, outline }))];
    const { strict, near } = matchTap(known, hold, aspect);
    if (strict) continue;
    const outline = outlineToSave(toOutline(hold._mask, hold), near, hold, withSaved, photoUrl, aspect);
    if (outline) accepted.push(outline);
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
