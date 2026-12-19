// The Night Tail's rules, with no 3D or page code: a small night San Gimignano laid out in metres
// (x east, z south) as streets between junctions and two piazzas, its 1 m walkability grid, the lamps
// and the light they cast, the hiding places, the villain's route (a fresh random walk every play),
// how he walks and looks back, what he can see of you, Heat, and the sprint when he bolts.

// ---- The town ----
export const BOUNDS = { x0: -84, z0: -150, x1: 112, z1: 118 };
// Junctions. c* sit on the edges of Piazza della Cisterna, d* on Piazza del Duomo.
export const NODES = {
  cs: [0, 13], ce: [16, 3], cw: [-16, 5], cn: [9, -13], cd: [-12, -13],
  dp: [-26, -22], dn: [-40, -46], ds: [-46, -20],
  g1: [2, 42], g2: [-2, 72], g3: [3, 102],
  e1: [42, 6], e2: [70, -2], e3: [98, 4], e4: [34, 46], e5: [64, 38], e6: [30, 74], e7: [62, 70], e8: [44, -38], e9: [74, -30],
  m1: [-44, -76], m2: [-38, -106], m3: [-45, -136],
  n2: [14, -42], n3: [8, -72], n4: [-12, -100],
  w1: [-30, 40], w2: [-62, 32], w3: [-34, 74], w4: [-66, 0], w5: [-40, 4], w6: [-70, -30], w7: [-66, -62],
};
// Streets: [from, to, width in metres]. Width 0 means the piazza itself is the street.
export const STREETS = [
  ['cs', 'g1', 5], ['g1', 'g2', 5], ['g2', 'g3', 5],                      // Via San Giovanni, down to its gate
  ['ce', 'e1', 4.2], ['e1', 'e2', 4.2], ['e2', 'e3', 4.2],                 // Via del Castello
  ['dn', 'm1', 5], ['m1', 'm2', 5], ['m2', 'm3', 5],                      // Via San Matteo, up to its gate
  ['cn', 'n2', 3.6], ['n2', 'n3', 3.6], ['n3', 'n4', 3.6], ['n4', 'm2', 3.6],
  ['cw', 'w5', 3.8], ['w5', 'w4', 3.8], ['w4', 'w2', 3.4], ['w2', 'w1', 3.4], ['w1', 'g1', 3.8],
  ['w1', 'w3', 3.2], ['w3', 'g2', 3.4], ['w5', 'w1', 3.2], ['ds', 'w5', 3.6],
  ['w4', 'w6', 3.4], ['w6', 'w7', 3.4], ['w7', 'm1', 3.4], ['m1', 'n3', 3.2],
  ['g1', 'e4', 3.6], ['e4', 'e5', 3.6], ['e5', 'e2', 3.2], ['e1', 'e4', 3.2], ['g2', 'e6', 3.4], ['e6', 'e4', 3.2], ['e6', 'e7', 3.2], ['e7', 'e5', 3.2],
  ['n2', 'e8', 3.2], ['e8', 'e9', 3.2], ['e9', 'e2', 3.2],
  ['cd', 'dp', 4.4],
  // Across the piazzas (walked, never drawn: the piazza is open paving).
  ['cs', 'ce', 0], ['cs', 'cw', 0], ['cs', 'cn', 0], ['cs', 'cd', 0], ['ce', 'cn', 0], ['cw', 'cd', 0], ['cw', 'ce', 0], ['ce', 'cd', 0], ['cn', 'cd', 0], ['cw', 'cn', 0],
  ['dp', 'dn', 0], ['dp', 'ds', 0], ['dn', 'ds', 0],
];
export const PIAZZAS = [
  { id: 'cisterna', name: 'Piazza della Cisterna', r: [-16, -13, 16, 13] },
  { id: 'duomo', name: 'Piazza del Duomo', r: [-56, -46, -24, -20] },
];
export const WELL = { x: 0, z: 0, r: 2.6 };
// The tall towers, square, inside the blocks: [x, z, side, height].
export const TOWERS = [[-8, -26, 7, 54], [26, -18, 6, 46], [-30, -6, 6, 42], [-64, -40, 7, 50], [-20, -60, 6, 38], [24, 22, 6, 44],
  [-18, 26, 6, 40], [-52, 52, 6, 36], [48, 58, 6, 34], [-22, -88, 6, 44], [56, 18, 6, 40], [30, -56, 6, 36]];

export const NAMES = { g: 'Via San Giovanni', e: 'Via del Castello', m: 'Via San Matteo', n: 'Vicolo delle Romite', w: 'Via degli Innocenti' };

// ---- The 1 m grid: 0 wall, 1 street, 2 the well or a cart (open to the eye, closed to the feet) ----
export const W = BOUNDS.x1 - BOUNDS.x0, H = BOUNDS.z1 - BOUNDS.z0;
export const grid = new Uint8Array(W * H);
const ci = (x) => Math.floor(x - BOUNDS.x0), cj = (z) => Math.floor(z - BOUNDS.z0);
export const cellAt = (x, z) => { const i = ci(x), j = cj(z); return i < 0 || j < 0 || i >= W || j >= H ? 0 : grid[j * W + i]; };
export const walkable = (x, z) => cellAt(x, z) === 1;
export const open = (x, z) => cellAt(x, z) !== 0; // nothing solid at eye height
const centre = (i, j) => [BOUNDS.x0 + i + 0.5, BOUNDS.z0 + j + 0.5];

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export const EDGES = STREETS.map(([a, b, w]) => ({ a, b, w, A: NODES[a], B: NODES[b], len: Math.hypot(NODES[b][0] - NODES[a][0], NODES[b][1] - NODES[a][1]) }));
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const [x, z] = centre(i, j);
  let on = PIAZZAS.some(({ r }) => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
  if (!on) for (const e of EDGES) if (e.w && segDist(x, z, e.A[0], e.A[1], e.B[0], e.B[1]) < e.w / 2) { on = true; break; }
  if (on && Math.hypot(x - WELL.x, z - WELL.z) < WELL.r) grid[j * W + i] = 2; else if (on) grid[j * W + i] = 1;
}
// Every junction joined to its streets (for the route's random walk).
export const LINKS = {};
for (const e of EDGES) { (LINKS[e.a] ||= []).push(e.b); (LINKS[e.b] ||= []).push(e.a); }

// ---- Lamps and light ----
// Wall lanterns along the streets (every 20 to 26 m, sides alternating) and in the piazzas. The light
// at a point is the faint moonlight plus each lamp's pool; under 0.3 counts as shadow.
export const MOON = 0.06, SHADOW = 0.3, LAMP_R = 8;
function townRand(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
export const LAMPS = (() => {
  const out = [], r = townRand(11);
  for (const e of EDGES) {
    if (!e.w) continue;
    const dx = (e.B[0] - e.A[0]) / e.len, dz = (e.B[1] - e.A[1]) / e.len;
    let side = r() < 0.5 ? 1 : -1;
    for (let t = 6 + r() * 8; t < e.len - 4; t += 20 + r() * 6, side = -side) {
      const k = e.w / 2 - 0.3;
      out.push({ x: e.A[0] + dx * t - dz * k * side, z: e.A[1] + dz * t + dx * k * side, i: 0.95 });
    }
  }
  for (const [x, z] of [[-14, -11], [14, 11], [-14, 11], [-54, -44], [-26, -44], [-54, -22]]) out.push({ x, z, i: 0.9 });
  return out;
})();
const light = new Float32Array(W * H);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const [x, z] = centre(i, j); let L = MOON;
  for (const l of LAMPS) { const d2 = ((x - l.x) ** 2 + (z - l.z) ** 2) / (LAMP_R * LAMP_R); if (d2 < 1) L += l.i * (1 - d2) ** 2; }
  light[j * W + i] = Math.min(1, L);
}
export function lightAt(x, z) { const i = ci(x), j = cj(z); return i < 0 || j < 0 || i >= W || j >= H ? MOON : light[j * W + i]; }

// ---- Hiding places: dark doorways along the streets, carts and barrels in the wider places ----
export const SPOTS = (() => {
  const out = [], r = townRand(29);
  const near = (x, z, d) => out.some((s) => Math.hypot(s.x - x, s.z - z) < d);
  // Doorways: on a wall, every 9 to 14 m, only where it is dark.
  for (const e of EDGES) {
    if (!e.w) continue;
    const dx = (e.B[0] - e.A[0]) / e.len, dz = (e.B[1] - e.A[1]) / e.len;
    for (let t = 4 + r() * 5, side = r() < 0.5 ? 1 : -1; t < e.len - 3; t += 9 + r() * 5, side = -side) {
      const k = e.w / 2 - 0.5, x = e.A[0] + dx * t - dz * k * side, z = e.A[1] + dz * t + dx * k * side;
      if (!walkable(x, z) || lightAt(x, z) > 0.42 || near(x, z, 6)) continue;
      // The door faces into the street: from the wall toward the centreline.
      out.push({ id: out.length, kind: 'door', x, z, fx: dz * side, fz: -dx * side });
    }
  }
  // Carts and barrels: beside the piazzas' edges and in the wider streets, off every walked line.
  for (const [x, z, kind] of [[-13.5, 11, 'cart'], [13.6, 10.6, 'barrels'], [-13.6, -10.8, 'barrels'], [-52, -42, 'cart'], [-28.5, -43.5, 'barrels'], [-52.5, -23, 'barrels'], [-31, -38, 'cart'], [13.5, -6, 'cart']]) {
    const clear = EDGES.every((e) => segDist(x, z, e.A[0], e.A[1], e.B[0], e.B[1]) > 2.6);
    if (!walkable(x, z) || !clear) continue;
    out.push({ id: out.length, kind, x, z, fx: 0, fz: 1 });
    const R = kind === 'cart' ? 1.1 : 0.7; // what it blocks on the grid
    for (let j = cj(z - R); j <= cj(z + R); j++) for (let i = ci(x - R); i <= ci(x + R); i++) if (grid[j * W + i] === 1) grid[j * W + i] = 2;
  }
  return out;
})();
// Where you stand when hidden by a cart: on its far side from the street's centre.
for (const s of SPOTS) if (s.kind !== 'door') {
  const R = s.kind === 'cart' ? 1.9 : 1.4;
  let best = null, bd = 1e9;
  for (let a = 0; a < 16; a++) { const x = s.x + Math.cos(a / 16 * Math.PI * 2) * R, z = s.z + Math.sin(a / 16 * Math.PI * 2) * R; if (!walkable(x, z)) continue;
    const d = Math.min(...EDGES.map((e) => segDist(x, z, e.A[0], e.A[1], e.B[0], e.B[1]))); if (-d < bd) { bd = -d; best = [x, z]; } }
  [s.hx, s.hz] = best || [s.x, s.z + R];
}
for (const s of SPOTS) if (s.kind === 'door') { s.hx = s.x; s.hz = s.z; }

// Is there a wall within `r` metres (to press against)?
export function wallNear(x, z, r = 1.3) {
  for (let a = 0; a < 8; a++) { const dx = Math.cos(a * Math.PI / 4), dz = Math.sin(a * Math.PI / 4); if (cellAt(x + dx * r, z + dz * r) === 0) return [dx, dz]; }
  return null;
}

// ---- Seeing: a straight line at eye height that crosses no wall ----
export function sightClear(ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2);
  for (let k = 1; k < n; k++) { const t = k / n; if (!open(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
  return true;
}

// ---- Walking: A* over the grid (8 directions, no corner cutting), string-pulled into straight legs ----
function lineWalk(ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2.5);
  for (let k = 0; k <= n; k++) { const t = n ? k / n : 0; if (!walkable(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
  return true;
}
export function nearestWalkable(x, z, radius = 6) {
  if (walkable(x, z)) return [x, z];
  let best = null, bd = 1e9;
  for (let j = cj(z) - radius; j <= cj(z) + radius; j++) for (let i = ci(x) - radius; i <= ci(x) + radius; i++) {
    if (i < 0 || j < 0 || i >= W || j >= H || grid[j * W + i] !== 1) continue;
    const [px, pz] = centre(i, j), d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = [px, pz]; }
  }
  return best;
}
let G = null, FROM = null, CLOSED = null;
export function findPath(ax, az, bx, bz) {
  const end = nearestWalkable(bx, bz, 8), start = nearestWalkable(ax, az, 3);
  if (!end || !start) return null;
  if (lineWalk(start[0], start[1], end[0], end[1])) return [end];
  if (!G) { G = new Float32Array(W * H); FROM = new Int32Array(W * H); CLOSED = new Uint8Array(W * H); }
  G.fill(Infinity); FROM.fill(-1); CLOSED.fill(0);
  const si = ci(start[0]), sj = cj(start[1]), ei = ci(end[0]), ej = cj(end[1]), s = sj * W + si, e = ej * W + ei;
  const heap = [];
  const push = (f, idx) => { heap.push([f, idx]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  const hEst = (i, j) => { const dx = Math.abs(i - ei), dz = Math.abs(j - ej); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  G[s] = 0; push(hEst(si, sj), s);
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  while (heap.length) {
    const [, cur] = pop();
    if (cur === e) break;
    if (CLOSED[cur]) continue; CLOSED[cur] = 1;
    const i = cur % W, j = (cur - i) / W;
    for (const [di, dj, cost] of D) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const n = nj * W + ni; if (grid[n] !== 1 || CLOSED[n]) continue;
      if (di && dj && (grid[j * W + ni] !== 1 || grid[nj * W + i] !== 1)) continue;
      const ng = G[cur] + cost; if (ng < G[n]) { G[n] = ng; FROM[n] = cur; push(ng + hEst(ni, nj), n); }
    }
  }
  if (FROM[e] === -1 && e !== s) return null;
  const cells = []; for (let c = e; c !== -1 && c !== s; c = FROM[c]) cells.push(centre(c % W, Math.floor(c / W)));
  cells.reverse(); if (cells.length) cells[cells.length - 1] = end; else return [end];
  const out = []; let px = start[0], pz = start[1], k = 0;
  while (k < cells.length) {
    let far = k; for (let m = cells.length - 1; m > k; m--) if (lineWalk(px, pz, cells[m][0], cells[m][1])) { far = m; break; }
    out.push(cells[far]); [px, pz] = cells[far]; k = far + 1;
  }
  return out;
}

// ---- Feel: Hitoshi picks by playing (?variant=tail-easy / tail-hard; the default is in between) ----
export const TUNE = { speed: 2.0, len: 58, lead: 15, look: [6, 10], hold: [1.6, 2.4], cue: 1.2, cornerLook: 0.5, heat: 70, range: 28, close: 5, cool: 4, bolt: 4.8, sprint: 8, regain: 12, lost: 12 };
export const TAIL_VARIANTS = {
  'tail-easy': { speed: 1.85, cue: 1.6, heat: 50, range: 24, look: [7, 12], sprint: 9.5 },
  'tail-hard': { speed: 2.25, cue: 0.85, heat: 95, range: 32, look: [4.5, 8], cornerLook: 0.75, sprint: 7 },
};
export const tuneFor = (variant) => ({ ...TUNE, ...(TAIL_VARIANTS[variant] || {}) });

// ---- The route: a random walk over the streets, a different one every play ----
// The player starts at s = 0 and the villain `lead` metres ahead; he walks `len` metres more and then
// stops at a door. Sampled every 0.5 m. rand is Math.random unless a test passes its own.
export function makeRoute(tune = TUNE, rand = Math.random) {
  const want = tune.len + tune.lead;
  for (let tries = 0; tries < 200; tries++) {
    const keys = Object.keys(LINKS), first = keys[Math.floor(rand() * keys.length)];
    const nodes = [first], seen = new Set([first]); let len = 0, turns = 0;
    while (len < want) {
      const here = nodes[nodes.length - 1], prev = nodes[nodes.length - 2];
      let next = LINKS[here].filter((n) => n !== prev && !seen.has(n));
      if (!next.length) break;
      next = next[Math.floor(rand() * next.length)];
      if (prev) {
        const a = Math.atan2(NODES[here][1] - NODES[prev][1], NODES[here][0] - NODES[prev][0]), b = Math.atan2(NODES[next][1] - NODES[here][1], NODES[next][0] - NODES[here][0]);
        if (Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) > 0.6) turns++;
      }
      len += Math.hypot(NODES[next][0] - NODES[here][0], NODES[next][1] - NODES[here][1]);
      nodes.push(next); seen.add(next);
    }
    // Long enough, with at least two corners after the first street (the first is the player's).
    if (len < want || turns < 2) continue;
    const pts = nodes.map((n) => NODES[n]), x = [], z = [];
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], l = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t < l; t += 0.5) { x.push(ax + (bx - ax) * t / l); z.push(az + (bz - az) * t / l); }
    }
    const n = Math.min(x.length, Math.round(want / 0.5) + 1);
    return { nodes, x: Float32Array.from(x.slice(0, n)), z: Float32Array.from(z.slice(0, n)), len: (n - 1) * 0.5, start: tune.lead, turns };
  }
  throw new Error('no route');
}
export function sampleRoute(r, s, out = {}) {
  const N = r.x.length, f = Math.max(0, Math.min(N - 1.001, s / 0.5)), i = Math.floor(f), t = f - i;
  out.x = r.x[i] + (r.x[i + 1] - r.x[i]) * t; out.z = r.z[i] + (r.z[i + 1] - r.z[i]) * t;
  const i0 = Math.max(0, i - 1), i1 = Math.min(N - 1, i + 2), dx = r.x[i1] - r.x[i0], dz = r.z[i1] - r.z[i0], l = Math.hypot(dx, dz) || 1;
  out.tx = dx / l; out.tz = dz / l;
  return out;
}
// Corners on the route after s: the s of each node where it turns.
export function cornersOf(r) {
  const out = []; let s = 0;
  for (let k = 1; k < r.nodes.length - 1; k++) {
    const [ax, az] = NODES[r.nodes[k - 1]], [bx, bz] = NODES[r.nodes[k]], [cx, cz] = NODES[r.nodes[k + 1]];
    s += Math.hypot(bx - ax, bz - az);
    const a = Math.atan2(bz - az, bx - ax), b = Math.atan2(cz - bz, cx - bx);
    if (Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) > 0.6 && s < r.len) out.push(s);
  }
  return out;
}

// ---- The villain ----
// States: walk, cue (slows, about to look back), look (facing back down his route), bolt (running
// after Heat maxed out), door (at the end, knocking), gone (inside).
const tmp = {};
export function newVillain(route, tune, rand = Math.random) {
  const v = { s: route.start, x: 0, z: 0, face: 0, state: 'walk', t: 0, nextLook: tune.look[0] + rand() * (tune.look[1] - tune.look[0]), hold: 0, looks: 0, corners: cornersOf(route), turnK: 0, phase: 0 };
  placeV(v, route); return v;
}
function placeV(v, route) { const r = sampleRoute(route, v.s, tmp); v.x = r.x; v.z = r.z; v.tx = r.tx; v.tz = r.tz; }
const DOOR_TIME = 3, TURN = 0.4; // he knocks and waits 3 s at his door
export function stepVillain(v, route, dt, tune, rand = Math.random) {
  v.t += dt;
  const ahead = Math.atan2(v.tx, v.tz);
  if (v.state === 'walk') {
    v.s = Math.min(route.len, v.s + tune.speed * dt); v.nextLook -= dt;
    // Just round a corner he may glance back the way he came.
    if (v.corners.length && v.s > v.corners[0] + 2.5) { v.corners.shift(); if (rand() < tune.cornerLook && route.len - v.s > 6) { v.state = 'cue'; v.t = 0; } }
    if (v.nextLook <= 0 && route.len - v.s > 6) { v.state = 'cue'; v.t = 0; }
    if (v.s >= route.len) { v.state = 'door'; v.t = 0; }
  } else if (v.state === 'cue') {
    v.s = Math.min(route.len, v.s + tune.speed * 0.35 * dt);
    if (v.t >= tune.cue) { v.state = 'look'; v.t = 0; v.hold = tune.hold[0] + rand() * (tune.hold[1] - tune.hold[0]); v.looks++; }
  } else if (v.state === 'look') {
    if (v.t >= v.hold + TURN) { v.state = 'walk'; v.t = 0; v.nextLook = tune.look[0] + rand() * (tune.look[1] - tune.look[0]); }
  } else if (v.state === 'bolt') {
    v.s = Math.min(route.len, v.s + tune.bolt * dt);
    if (v.s >= route.len) { v.state = 'gone'; v.t = 0; }
  } else if (v.state === 'door') {
    if (v.t >= DOOR_TIME) { v.state = 'gone'; v.t = 0; }
  }
  // Facing: turns round over TURN seconds to look back, and back again after.
  let k = 0;
  if (v.state === 'look') k = v.t < TURN ? v.t / TURN : v.t > v.hold ? Math.max(0, 1 - (v.t - v.hold) / TURN) : 1;
  v.turnK = k; v.face = ahead + Math.PI * k;
  if (v.state !== 'look') placeV(v, route); else { const r = sampleRoute(route, v.s, tmp); v.x = r.x; v.z = r.z; }
  v.phase += (v.state === 'walk' || v.state === 'bolt' ? (v.state === 'bolt' ? tune.bolt : tune.speed) : v.state === 'cue' ? tune.speed * 0.35 : 0) * dt / 1.6;
  return v;
}
// Looking back means fully round (k > 0.6): his view cone faces back down his route.
export const looking = (v) => v.state === 'look' && v.turnK > 0.6;

// ---- What he notices ----
// How exposed the player is to him right now, 0..1, and why. p: { x, z, stance: 'walk'|'run'|'crouch'|'wall'|'hidden', spot }.
export const CONE = Math.cos(70 * Math.PI / 180);
export function exposure(v, p, tune, out = {}) {
  out.seen = 0; out.close = 0; out.why = '';
  const dx = p.x - v.x, dz = p.z - v.z, d = Math.hypot(dx, dz);
  out.d = d; out.light = lightAt(p.x, p.z);
  if (v.state === 'gone' || v.state === 'bolt') return out;
  if (p.stance === 'hidden') { if (d < 2) { out.seen = 1; out.why = 'close'; } return out; }
  const clear = sightClear(v.x, v.z, p.x, p.z);
  // Tailing too close (or running within earshot) gets noticed even with his back to you.
  if (clear || d < 3) {
    if (d < tune.close && p.stance !== 'crouch') { out.close = 1 - 0.5 * d / tune.close; out.why = 'close'; }
    else if (p.stance === 'run' && d < 16) { out.close = 0.6 * (1 - d / 16); out.why = 'run'; }
  }
  if (!looking(v) || !clear) return out;
  const fx = Math.sin(v.face), fz = Math.cos(v.face);
  if ((dx * fx + dz * fz) / (d || 1) < CONE) return out;
  const L = out.light, crouch = p.stance === 'crouch', wall = p.stance === 'wall';
  let range = tune.range * (0.55 + 0.45 * L) * (crouch ? 0.7 : 1) * (wall ? 0.75 : 1);
  if (d > range) return out;
  const vis = (0.45 + 0.55 * L) * (crouch ? 0.45 : 1) * (wall ? 0.35 : 1) * (p.stance === 'run' ? 1.3 : 1);
  out.seen = vis * (0.35 + 0.65 * (1 - d / range)); out.why = L < SHADOW ? 'shadow' : 'light';
  return out;
}
// Heat (0..100): rises while he sees you or you tail too close, cools slowly otherwise.
export function heatStep(h, ex, dt, tune) {
  const up = tune.heat * ex.seen + 26 * ex.close;
  return up > 0 ? Math.min(100, h + up * dt) : Math.max(0, h - tune.cool * dt);
}

// Can you see him? A clear line within 45 m (gone through his door means gone).
export function youSee(v, p) { return v.state !== 'gone' && Math.hypot(v.x - p.x, v.z - p.z) < 45 && sightClear(p.x, p.z, v.x, v.z); }
// The In Sight meter: drains over tune.lost seconds out of sight (pass dt 0 to hold it), refills in sight. True when empty.
export function sightStep(sight, visible, dt, tune) {
  sight.visible = visible;
  sight.value = visible ? Math.min(1, sight.value + 0.8 * Math.max(dt, 1 / 60)) : Math.max(0, sight.value - dt / tune.lost);
  if (!visible && sight.wasVisible) sight.losses++;
  sight.wasVisible = visible;
  return sight.value <= 0;
}
