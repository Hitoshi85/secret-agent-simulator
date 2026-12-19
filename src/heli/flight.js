// The night helicopter chase's rules, with no 3D or page code: the route over Florence, the landmarks
// you can fly into, how your helicopter flies (steering, Climb and Descend, crashes), how the black
// helicopter flies (weaving, and climbing and diving along a height profile you have to match), and
// what hides him. Craft live in route coordinates like the car chase: s metres along the
// route, d metres to the right of it, psi their heading relative to it, v speed (m/s), y height (m).
import { sightStep } from '../chase/drive.js';

export const KMH = 3.6;
export const TOP = 42;           // about 150 km/h
export const CRUISE = 52;        // metres: above every rooftop, below the dome, the towers and the Duomo's front
export const CEILING = 135;
export const FLOOR = 30;         // metres: lowest you can go, a few metres over the tallest palazzo roofs
const BANK = 70;                 // metres either side of the route before the city edge turns you back

// A loop over the slice of Florence (x east, z south): up from Palazzo Pitti over Ponte Vecchio, past
// Palazzo Vecchio's tower, along Via dei Calzaiuoli, by the campanile and straight at the dome, round
// the east side and back west along the Arno.
const WAY = [[-130, 880], [-138, 760], [-142, 660], [-122, 560], [-52, 478], [-92, 370], [-104, 250], [-108, 130],
  [-96, 50], [-40, 8], [40, -20], [100, 40], [112, 170], [92, 320], [60, 470], [30, 600], [-60, 650], [-200, 668], [-292, 720], [-280, 820], [-200, 890]];

export function makeRoute() {
  const n = 1400, pts = [];
  const cr = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); };
  const W = [WAY[0], ...WAY, WAY[WAY.length - 1]];
  for (let i = 0; i <= n; i++) {
    const u = i / n * (WAY.length - 1), k = Math.min(WAY.length - 2, Math.floor(u)), t = u - k;
    pts.push([cr(W[k][0], W[k + 1][0], W[k + 2][0], W[k + 3][0], t), cr(W[k][1], W[k + 1][1], W[k + 2][1], W[k + 3][1], t)]);
  }
  // Resample by arc length every 2 m.
  const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len[len.length - 1], N = Math.floor(total / 2) + 1, x = new Float32Array(N), z = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++) {
    const s = i * 2; while (j < len.length - 2 && len[j + 1] < s) j++;
    const t = (s - len[j]) / Math.max(1e-6, len[j + 1] - len[j]);
    x[i] = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t; z[i] = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t;
  }
  return { x, z, len: (N - 1) * 2, end: (N - 1) * 2 - 30 };
}

// A point of the route at s: position, direction (unit tx, tz), the right-hand side (rx, rz) and curvature.
// Direction and curvature are blended between the 2 m points, so the craft and camera turn smoothly
// instead of in steps every few frames.
function rawDir(r, i) {
  const N = r.x.length, i0 = Math.max(0, i - 2), i1 = Math.min(N - 1, i + 3);
  return Math.atan2(r.z[i1] - r.z[i0], r.x[i1] - r.x[i0]);
}
function rawCurv(r, i) {
  const N = r.x.length, j0 = Math.max(0, i - 6), j1 = Math.min(N - 1, i + 6);
  const a0 = Math.atan2(r.z[i] - r.z[j0], r.x[i] - r.x[j0]), a1 = Math.atan2(r.z[j1] - r.z[i], r.x[j1] - r.x[i]);
  return wrap(a1 - a0) / Math.max(2, (j1 - j0) * 2); // > 0 bends right
}
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export function sampleRoute(r, s, out = {}) {
  const N = r.x.length, f = Math.max(0, Math.min(N - 1.001, s / 2)), i = Math.floor(f), t = f - i;
  out.x = r.x[i] + (r.x[i + 1] - r.x[i]) * t; out.z = r.z[i] + (r.z[i + 1] - r.z[i]) * t;
  const d0 = rawDir(r, i), a = d0 + wrap(rawDir(r, i + 1) - d0) * t, tx = Math.cos(a), tz = Math.sin(a);
  out.tx = tx; out.tz = tz; out.rx = -tz; out.rz = tx;
  out.curv = rawCurv(r, i) + (rawCurv(r, i + 1) - rawCurv(r, i)) * t;
  return out;
}

// What you can fly into: round volumes with a radius at each height (the dome narrows as it rises).
const domeR = (y) => (y < 50 ? 27 : y < 90 ? Math.max(3.4, 27 * Math.cos((y - 50) / 40 * Math.PI / 2 * 0.95) ** 0.75) : y < 108 ? 3.6 : -1);
export const OBSTACLES = [
  { id: 'dome', name: 'the dome', x: 0, z: 0, top: 108, r: domeR },
  { id: 'campanile', name: 'the campanile', x: -110, z: 44, top: 85, r: () => 10 },
  { id: 'tower', name: 'Palazzo Vecchio’s tower', x: -32, z: 465, top: 102, r: () => 7 },
  { id: 'front', name: 'the Duomo’s front', x: -119, z: 0, top: 60, r: (y) => (y < 47 ? 22 : 14), box: [-123, -34, -115, 34] },
  { id: 'baptistery', name: 'the Baptistery', x: -165, z: 0, top: 48, r: () => 18 },
  // Only in the way once you descend below cruise height.
  { id: 'nave', name: 'the Duomo’s roof', x: -72, z: 0, top: 37, box: [-117, -21, -27, 21] },
  { id: 'palazzo', name: 'Palazzo Vecchio', x: -12, z: 465, top: 42, box: [-42, 426, 18, 505] },
];
const HULL = 3; // the rotor's reach, roughly

// How far (x, z) is from a landmark's outline at height y, in metres across the ground (0 or less:
// inside it); Infinity above its top.
export function gapTo(o, x, y, z) {
  if (y > o.top) return Infinity;
  if (o.box) { // signed: below 0 inside, by how far to the nearest wall
    const [x0, z0, x1, z1] = o.box, dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1);
    return dx < 0 && dz < 0 ? Math.max(dx, dz) : Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
  }
  const r = o.r(Math.max(0, y)); return r > 0 ? Math.hypot(x - o.x, z - o.z) - r : Infinity;
}

// Is (x, y, z) inside a landmark (with a margin)? Returns the obstacle or null.
export function inside(x, y, z, margin = 0) {
  for (const o of OBSTACLES) if (gapTo(o, x, y - margin, z) < margin) return o;
  return null;
}

// The height the black helicopter wants at s metres along the route: two slow swells that climb well
// above cruise and dive down towards the rooftops. tune.alt scales how far (0 keeps him at cruise),
// tune.altRate how quickly they come.
export const ALT = { alt: 22, altRate: 1, window: 16 };
export function profile(s, tune = {}) {
  const a = tune.alt ?? ALT.alt, k = tune.altRate ?? ALT.altRate;
  if (s < 120) return CRUISE; // a calm take-off
  const ease = Math.min(1, (s - 120) / 150);
  const w = 0.6 * Math.sin((s - 120) * k / 140) + 0.4 * Math.sin((s - 120) * k / 53 + 0.7);
  return Math.max(FLOOR + 3, Math.min(CEILING - 10, CRUISE + 4 + a * w * ease));
}

export function newCraft(s, d, y = CRUISE) { return { s, d, y, psi: 0, v: 0, vy: 0, shake: 0, crashes: 0, hitCool: 0, bank: 0, x: 0, z: 0, lastHit: null }; }

const tmp = {};
export function place(c, route) {
  const r = sampleRoute(route, c.s, tmp);
  c.x = r.x + r.rx * c.d; c.z = r.z + r.rz * c.d; c.dir = Math.atan2(r.tx, r.tz);
  return r;
}

// Your helicopter: steer is -1 (left) to 1 (right), lift 1 while Climb is held, -1 while Descend is
// held (true counts as 1).
export function flyPlayer(c, route, dt, steer, lift, tune = {}) {
  lift = +lift || 0;
  const r = sampleRoute(route, c.s, tmp), top = (tune.top || TOP) * (lift > 0 ? 0.78 : 1);
  if (c.v < top) c.v += (9 - 5 * c.v / top) * dt; else c.v = Math.max(top, c.v - 7 * dt);
  // Like the car: quick to turn; the route bending away turns you relative to it.
  const rate = steer * (tune.turn || 1.6) / (1 + c.v / 80);
  c.psi += (rate - r.curv * c.v * Math.cos(c.psi)) * dt - c.psi * 0.5 * dt * (steer ? 0 : 1);
  c.psi = Math.max(-1, Math.min(1, c.psi));
  c.d += c.v * Math.sin(c.psi) * dt; c.s += c.v * Math.cos(c.psi) * dt;
  if (Math.abs(c.d) > BANK) { c.d = Math.sign(c.d) * BANK; c.psi *= 0.5; }
  // Climb rises and Descend sinks while held; let go and you hold your height (Hitoshi's choice).
  const want = lift > 0 ? 14 : lift < 0 ? -14 : 0;
  c.vy += (want - c.vy) * Math.min(1, dt * 3);
  c.y = Math.max(FLOOR, Math.min(CEILING, c.y + c.vy * dt));
  if ((c.y === FLOOR && c.vy < 0) || (c.y === CEILING && c.vy > 0)) c.vy = 0;
  c.bank += (steer * 0.45 - c.bank) * Math.min(1, dt * 4);
  place(c, route);
  c.hitCool = Math.max(0, c.hitCool - dt); c.shake = Math.max(0, c.shake - dt);
  const o = inside(c.x, c.y, c.z, HULL);
  if (o && !c.hitCool) crash(c, o, route);
}

// Hitting a landmark: knocked back, slowed right down and bounced up a little.
function crash(c, o, route) {
  c.v *= 0.35; c.psi *= -0.4; c.s -= 6; c.vy = 6; c.y += 2; c.shake = 0.6; c.crashes++; c.hitCool = 1.2; c.lastHit = o.name;
  place(c, route);
}

// Right behind him: you can't fly through him.
export function bump(p, h) {
  const g = h.s - p.s;
  if (g > 0 && g < 9 && Math.abs(h.d - p.d) < 6 && Math.abs(h.y - p.y) < 5) { p.v = Math.min(p.v, h.v * 0.85); p.s = h.s - 9; p.shake = 0.25; }
}

// The black helicopter weaves across the route, climbs and dives along his height profile, climbs over
// whatever is ahead, and eases off or pushes on to keep the chase close.
export function flyVillain(c, route, dt, gap, playerV, tune = {}) {
  const weave = (tune.weave ?? 1) * (22 * Math.sin(c.s / 95) + 9 * Math.sin(c.s / 37 + 1.3));
  // Lift: his profile, but look 70 m ahead for anything tall in his way and clear it by 10 m.
  let lift = profile(c.s, tune);
  for (let a = 0; a <= 70; a += 10) {
    const r = sampleRoute(route, c.s + a, tmp), x = r.x + r.rx * weave, z = r.z + r.rz * weave;
    for (const o of OBSTACLES) if (o.top + 10 > lift && gapTo(o, x, 0, z) < 10) lift = o.top + 10;
  }
  let target = (tune.top || TOP) * 0.98;
  if (gap > 220) target *= 0.6; else if (gap > 120) target *= 0.82; else if (gap < 35) target = Math.min((tune.top || TOP) + 6, playerV + 5);
  if (c.s > route.end + 20) target = 0;
  c.v += Math.max(-14, Math.min(8, (target - c.v) * 1.5)) * dt;
  const dd = (weave - c.d) * Math.min(1, dt * 1.5);
  c.bank += (Math.max(-0.5, Math.min(0.5, dd * 3)) - c.bank) * Math.min(1, dt * 3);
  c.d += dd; c.s = Math.min(route.len - 2, c.s + c.v * dt);
  c.vy += (Math.max(-16, Math.min(16, (lift - c.y) * 1.2)) - c.vy) * Math.min(1, dt * 2.5); c.y += c.vy * dt;
  place(c, route);
}

// Can you see him? Too far, or a landmark between you, hides him.
export function lineClear(ax, ay, az, bx, by, bz) {
  for (let k = 1; k < 16; k++) { const t = k / 16; if (inside(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t)) return false; }
  return true;
}
export { sightStep };
