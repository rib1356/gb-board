// Turns a SAM mask into a compact polygon outline of one hold, and holds the
// geometry the hold map needs: containment, area and centre. Outlines are in
// photo fractions. Aspect is photo height / width, as in heatmap.js, so
// distances use Math.hypot(dx, dy * aspect).

const START_EPSILON = 1.5;
const MAX_POINTS = 80;

export function circleOutline(x, y, r) {
  return { kind: 'circle', x, y, r };
}

// Pixels of the 4-connected blob under the tap, or null when the tap is on an
// unset pixel. A tap only belongs to a hold it lands inside, so no snapping.
function blobAtTap(mask, tap) {
  const { width, height, data } = mask;
  const tx = Math.min(width - 1, Math.max(0, Math.floor(tap.x * width)));
  const ty = Math.min(height - 1, Math.max(0, Math.floor(tap.y * height)));
  const seed = ty * width + tx;
  if (!data[seed]) return null;
  const blob = new Uint8Array(width * height);
  const stack = [seed];
  blob[seed] = 1;
  while (stack.length) {
    const i = stack.pop();
    const x = i % width;
    const y = (i - x) / width;
    const next = [];
    if (x > 0) next.push(i - 1);
    if (x < width - 1) next.push(i + 1);
    if (y > 0) next.push(i - width);
    if (y < height - 1) next.push(i + width);
    for (const n of next) {
      if (data[n] && !blob[n]) { blob[n] = 1; stack.push(n); }
    }
  }
  return blob;
}

// Clockwise from west, in image coordinates (y down).
const RING = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]];

// Moore-neighbour trace of the outer boundary, as pixel coordinates.
function traceBoundary(blob, width, height) {
  const at = (x, y) => x >= 0 && y >= 0 && x < width && y < height && blob[y * width + x] === 1;
  let sx = -1, sy = -1;
  for (let i = 0; i < blob.length; i++) {
    if (blob[i]) { sx = i % width; sy = (i - sx) / width; break; }
  }
  if (sx < 0) return [];
  const pts = [[sx, sy]];
  let cx = sx, cy = sy;
  // The start is the first set pixel in reading order, so its west is empty.
  let back = 0;
  let firstNext = null;
  const limit = 4 * width * height + 8;
  for (let step = 0; step < limit; step++) {
    let found = -1;
    for (let k = 1; k <= 8; k++) {
      const d = (back + k) % 8;
      if (at(cx + RING[d][0], cy + RING[d][1])) { found = d; break; }
    }
    if (found < 0) break; // single pixel
    const prev = (found + 7) % 8;
    const nx = cx + RING[found][0];
    const ny = cy + RING[found][1];
    const bx = cx + RING[prev][0];
    const by = cy + RING[prev][1];
    if (cx === sx && cy === sy) {
      if (firstNext && firstNext[0] === nx && firstNext[1] === ny) break;
      if (!firstNext) firstNext = [nx, ny];
    }
    cx = nx; cy = ny;
    // Direction from the new pixel back to the empty pixel we came past.
    back = RING.findIndex(([dx, dy]) => cx + dx === bx && cy + dy === by);
    if (back < 0) back = 0;
    if (cx === sx && cy === sy) continue;
    pts.push([cx, cy]);
  }
  return pts;
}

function distToSegment(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function simplifyOpen(pts, eps) {
  if (pts.length < 3) return pts;
  let worst = -1, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = distToSegment(pts[i], pts[0], pts[pts.length - 1]);
    if (d > worst) { worst = d; at = i; }
  }
  if (worst <= eps) return [pts[0], pts[pts.length - 1]];
  const left = simplifyOpen(pts.slice(0, at + 1), eps);
  const right = simplifyOpen(pts.slice(at), eps);
  return [...left.slice(0, -1), ...right];
}

// Douglas-Peucker on a closed ring: split at the first point and the point
// farthest from it so neither half starts on a spur.
function simplifyRing(pts, eps) {
  if (pts.length <= 3) return pts;
  let far = 1, farD = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]);
    if (d > farD) { farD = d; far = i; }
  }
  const a = simplifyOpen(pts.slice(0, far + 1), eps);
  const b = simplifyOpen([...pts.slice(far), pts[0]], eps);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

export function maskToOutline(mask, tap) {
  const { width, height } = mask;
  const blob = blobAtTap(mask, tap);
  if (!blob) return null;
  const ring = traceBoundary(blob, width, height);
  if (ring.length === 0) return null;
  let eps = START_EPSILON;
  let simple = simplifyRing(ring, eps);
  while (simple.length > MAX_POINTS) {
    eps *= 1.25;
    simple = simplifyRing(ring, eps);
  }
  if (simple.length < 3) return null;
  const outline = {
    kind: 'shape',
    points: simple.map(([px, py]) => [(px + 0.5) / width, (py + 0.5) / height]),
  };
  // An outline that misses its own tap would leave that tap uncovered.
  return outlineContains(outline, tap, 1) ? outline : null;
}

export function outlineContains(outline, point, aspect) {
  if (outline.kind === 'circle') {
    return Math.hypot(point.x - outline.x, (point.y - outline.y) * aspect) <= outline.r;
  }
  const pts = outline.points;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > point.y) !== (yj > point.y) && point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

// Shortest distance from a point to an outline's boundary, in photo-width
// units with y scaled by aspect. A circle gives 0 anywhere inside it.
export function outlineEdgeDistance(outline, point, aspect) {
  if (outline.kind === 'circle') {
    return Math.max(0, Math.hypot(point.x - outline.x, (point.y - outline.y) * aspect) - outline.r);
  }
  const pts = outline.points;
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ax = pts[j][0];
    const ay = pts[j][1] * aspect;
    const dx = pts[i][0] - ax;
    const dy = pts[i][1] * aspect - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - ax) * dx + (point.y * aspect - ay) * dy) / len2));
    best = Math.min(best, Math.hypot(point.x - (ax + t * dx), point.y * aspect - (ay + t * dy)));
  }
  return best;
}

// Share of the photo's area.
export function outlineArea(outline, aspect) {
  if (outline.kind === 'circle') return (Math.PI * outline.r * outline.r) / aspect;
  const pts = outline.points;
  let sum = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    sum += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  }
  return Math.abs(sum) / 2;
}

export function outlineCentre(outline) {
  if (outline.kind === 'circle') return { x: outline.x, y: outline.y };
  const pts = outline.points;
  return {
    x: pts.reduce((s, p) => s + p[0], 0) / pts.length,
    y: pts.reduce((s, p) => s + p[1], 0) / pts.length,
  };
}
