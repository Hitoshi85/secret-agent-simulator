// The Night Tail's San Gimignano in 3D: houses and tall square towers of dark stone filling every
// metre that is not street, the paving, the well in Piazza della Cisterna, the town gates, doorways,
// carts and barrels, wall lanterns, lit windows and the night sky. Lamp light is baked into vertex
// colours from the same light map the rules use, so what looks dark is dark to the villain too.
// A handful of meshes in all, so it stays cheap on a phone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOUNDS, W, H, grid, lightAt, LAMPS, SPOTS, TOWERS, WELL, NODES, MOON } from './rules.js';
import { stoneTex, pavingTex, nightSkyTex, glowTex } from '../world/textures.js';

const WARM = [1.0, 0.62, 0.3], NIGHT = [0.05, 0.065, 0.11];
// A baked colour: the surface's own tone under moonlight plus lamp light L.
const lit = (L, k = 1, out = []) => { const w = Math.max(0, L - MOON) * 1.25; out[0] = (NIGHT[0] + WARM[0] * w) * k; out[1] = (NIGHT[1] + WARM[1] * w) * k; out[2] = (NIGHT[2] + WARM[2] * w) * k; return out; };

function hash(i, j) { let h = (i * 374761393 + j * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// Building height of a cell: houses of about 7 x 6 m, 8 to 15 m tall; towers inside their squares.
export function heightAt(i, j) {
  if (i < 0 || j < 0 || i >= W || j >= H) return 12;
  if (grid[j * W + i] !== 0) return 0;
  const x = BOUNDS.x0 + i + 0.5, z = BOUNDS.z0 + j + 0.5;
  for (const [tx, tz, side, h] of TOWERS) if (Math.abs(x - tx) < side / 2 && Math.abs(z - tz) < side / 2) return h;
  return 8 + Math.floor(hash(Math.floor((x + 300) / 7), Math.floor((z + 300) / 6)) * 8);
}

class Builder {
  constructor() { this.p = []; this.c = []; this.uv = []; }
  // A quad from four corners (counter-clockwise seen from the front), per-corner colours and uvs.
  quad(a, b, c, d, ca, cb, cc, cd, ua, ub, uc, ud) {
    for (const [v, col, u] of [[a, ca, ua], [b, cb, ub], [c, cc, uc], [a, ca, ua], [c, cc, uc], [d, cd, ud]]) { this.p.push(...v); this.c.push(...col); this.uv.push(...u); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

// The light at a grid corner: the average of the open cells round it.
function cornerLight(i, j) {
  let s = 0, n = 0;
  for (const [di, dj] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < W && b < H && grid[b * W + a] !== 0) { s += lightAt(BOUNDS.x0 + a + 0.5, BOUNDS.z0 + b + 0.5); n++; } }
  return n ? s / n : MOON;
}

function buildGround() {
  const b = new Builder(), X = (i) => BOUNDS.x0 + i, Z = (j) => BOUNDS.z0 + j, cl = [];
  for (let j = 0; j <= H; j++) { cl[j] = new Float32Array(W + 1); for (let i = 0; i <= W; i++) cl[j][i] = cornerLight(i, j); }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (grid[j * W + i] === 0) continue;
    const u = (x, z) => [x / 3, z / 3];
    b.quad([X(i), 0, Z(j)], [X(i), 0, Z(j + 1)], [X(i + 1), 0, Z(j + 1)], [X(i + 1), 0, Z(j)],
      lit(cl[j][i], 0.8), lit(cl[j + 1][i], 0.8), lit(cl[j + 1][i + 1], 0.8), lit(cl[j][i + 1], 0.8),
      u(X(i), Z(j)), u(X(i), Z(j + 1)), u(X(i + 1), Z(j + 1)), u(X(i + 1), Z(j)));
  }
  const tex = pavingTex(); tex.repeat.set(1, 1);
  return new THREE.Mesh(b.geometry(), new THREE.MeshBasicMaterial({ map: tex, vertexColors: true }));
}

// Walls and roofs. A street-facing wall gets two bands (lamp light up to 4.5 m, fading to moonlight
// above); walls between houses of different heights and the roofs are moonlit only.
function buildHouses() {
  const walls = new Builder(), roofs = new Builder(), wins = [], winCol = [];
  const hs = new Uint8Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) hs[j * W + i] = heightAt(i, j);
  const hAt = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 12 : hs[j * W + i]);
  const X = (i) => BOUNDS.x0 + i, Z = (j) => BOUNDS.z0 + j, moon = lit(MOON, 0.9), roofC = [0.07, 0.06, 0.07];
  let wseed = 5; const rand = () => ((wseed = (wseed * 16807) % 2147483647) / 2147483647);
  // [di, dj, edge corners from the cell's (i, j): two points (dx, dz) in cell units, wall normal]
  const SIDES = [[1, 0, [1, 1], [1, 0]], [-1, 0, [0, 0], [0, 1]], [0, 1, [0, 1], [1, 1]], [0, -1, [1, 0], [0, 0]]];
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const h = hs[j * W + i]; if (!h) continue;
      for (const [di, dj, p0, p1] of SIDES) {
        const hn = hAt(i + di, j + dj); if (hn >= h) continue;
        const ax = X(i + p0[0]), az = Z(j + p0[1]), bx = X(i + p1[0]), bz = Z(j + p1[1]);
        const ua = (di ? az : ax) / 4, ub = (di ? bz : bx) / 4;
        if (hn === 0) { // onto the street
          const L = lightAt(X(i + di) + 0.5, Z(j + dj) + 0.5), base = lit(L), low = lit(L, 0.7), top = Math.min(h, 4.5);
          walls.quad([ax, 0, az], [bx, 0, bz], [bx, top, bz], [ax, top, az], low, low, base, base, [ua, 0], [ub, 0], [ub, top / 4], [ua, top / 4]);
          if (h > top) walls.quad([ax, top, az], [bx, top, bz], [bx, h, bz], [ax, h, az], base, base, moon, moon, [ua, top / 4], [ub, top / 4], [ub, h / 4], [ua, h / 4]);
          // Lit windows, here and there on the upper floors.
          if ((di ? (j % 4) : (i % 4)) === 1) for (let y = 6; y < h - 1.5; y += 4) if (rand() < (h > 20 ? 0.05 : 0.14)) {
            wins.push((ax + bx) / 2 + di * 0.12, y, (az + bz) / 2 + dj * 0.12); const warm = rand() < 0.7; winCol.push(1, warm ? 0.7 : 0.85, warm ? 0.38 : 0.6);
          }
        } else walls.quad([ax, hn, az], [bx, hn, bz], [bx, h, bz], [ax, h, az], moon, moon, moon, moon, [ua, hn / 4], [ub, hn / 4], [ub, h / 4], [ua, h / 4]);
      }
    }
    // Roofs: one quad per run of equal height along the row.
    for (let i = 0; i < W;) {
      const h = hs[j * W + i]; if (!h) { i++; continue; }
      let k = i; while (k < W && hs[j * W + k] === h) k++;
      roofs.quad([X(i), h, Z(j)], [X(i), h, Z(j + 1)], [X(k), h, Z(j + 1)], [X(k), h, Z(j)], roofC, roofC, roofC, roofC, [0, 0], [0, 0], [0, 0], [0, 0]);
      i = k;
    }
  }
  const stone = stoneTex('#9b8462', 10);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(walls.geometry(), new THREE.MeshBasicMaterial({ map: stone, vertexColors: true })));
  g.add(new THREE.Mesh(roofs.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true })));
  const glow = glowTex(), wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wins, 3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(winCol, 3));
  g.add(new THREE.Points(wg, new THREE.PointsMaterial({ size: 1.3, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  // The lanterns: a bright glow at the lamp and an iron bracket on the wall.
  const lp = []; for (const l of LAMPS) lp.push(l.x, 3.6, l.z);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  g.add(new THREE.Points(lg, new THREE.PointsMaterial({ size: 2.4, color: '#ffc46e', map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  return g;
}

// Small solid things, coloured by the light where they stand: doorways, carts, barrels, the well, gates, lamp boxes.
function buildProps() {
  const parts = [];
  const add = (geo, hex, m, L) => {
    const g = (geo.index ? geo.toNonIndexed() : geo); g.applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
    const c = new THREE.Color(hex), col = lit(L, 1), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { a[k * 3] = col[0] * c.r * 2.4; a[k * 3 + 1] = col[1] * c.g * 2.4; a[k * 3 + 2] = col[2] * c.b * 2.4; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g);
  };
  const M = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
  for (const s of SPOTS) {
    const L = lightAt(s.x, s.z), ry = Math.atan2(s.fx, s.fz);
    if (s.kind === 'door') { // an arched doorway: stone frame, dark recess, wooden door
      const wx = s.x - s.fx * 0.55, wz = s.z - s.fz * 0.55;
      add(new THREE.BoxGeometry(1.9, 3.0, 0.16), '#b8a27e', M(wx, 1.5, wz, ry), L);
      add(new THREE.CircleGeometry(0.95, 12, 0, Math.PI), '#b8a27e', M(wx + s.fx * 0.08, 3.0, wz + s.fz * 0.08, ry), L);
      add(new THREE.CircleGeometry(0.7, 12, 0, Math.PI), '#2a1a10', M(wx + s.fx * 0.13, 2.7, wz + s.fz * 0.13, ry), L * 0.6);
      add(new THREE.BoxGeometry(1.4, 2.7, 0.2), '#2a1a10', M(wx + s.fx * 0.02, 1.35, wz + s.fz * 0.02, ry), L * 0.6);
    } else if (s.kind === 'cart') {
      add(new THREE.BoxGeometry(2.0, 0.7, 1.3), '#6b4a2a', M(s.x, 1.0, s.z, 0.3), L);
      for (const side of [-1, 1]) add(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 12), '#3a2a1a', M(s.x + Math.sin(0.3) * side * 0.72, 0.55, s.z + Math.cos(0.3) * side * 0.72, 0.3, 0, Math.PI / 2).multiply(new THREE.Matrix4().makeRotationZ(0)), L);
      add(new THREE.BoxGeometry(2.2, 0.1, 0.1), '#5a3d22', M(s.x + Math.cos(0.3) * 1.6, 0.8, s.z - Math.sin(0.3) * 1.6, 0.3, 0, -0.35), L);
      add(new THREE.BoxGeometry(1.8, 0.5, 1.1), '#8a6a4a', M(s.x, 1.55, s.z, 0.3), L); // sacks
    } else {
      for (const [dx, dz, y] of [[-0.45, 0, 0], [0.45, 0.1, 0], [0, -0.5, 0], [0.05, 0, 1.0]]) add(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 10), '#6a4a2e', M(s.x + dx, 0.5 + y, s.z + dz), L);
    }
  }
  // The well: an octagonal stone basin on two steps, two columns and a beam.
  const LW = lightAt(WELL.x + 3, WELL.z);
  add(new THREE.CylinderGeometry(WELL.r + 0.3, WELL.r + 0.3, 0.3, 8), '#c4b08c', M(WELL.x, 0.15, WELL.z), LW);
  add(new THREE.CylinderGeometry(WELL.r - 0.2, WELL.r - 0.1, 1.0, 8), '#d4c09a', M(WELL.x, 0.8, WELL.z), LW);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.35, 2.6, 0.35), '#c8b48e', M(WELL.x + s * 1.6, 2.4, WELL.z), LW);
  add(new THREE.BoxGeometry(3.8, 0.35, 0.4), '#c8b48e', M(WELL.x, 3.8, WELL.z), LW);
  // Town gates at the ends of Via San Giovanni and Via San Matteo: an arch over the street.
  for (const [k, ry] of [['g3', 0.17], ['m3', -0.23]]) {
    const [x, z] = NODES[k], L = lightAt(x, z);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(2.4, 11, 3), '#7d6a50', M(x + Math.cos(ry) * s * 3.7, 5.5, z - Math.sin(ry) * s * 3.7, ry), L);
    add(new THREE.BoxGeometry(9.8, 4, 3), '#7d6a50', M(x, 9, z, ry), L);
    add(new THREE.BoxGeometry(5, 7, 0.3), '#120c08', M(x + Math.sin(ry) * 1.6, 3.5, z + Math.cos(ry) * 1.6, ry), 0); // the dark beyond the gate
  }
  // Lantern boxes on the walls.
  for (const l of LAMPS) add(new THREE.BoxGeometry(0.25, 0.4, 0.25), '#ffd9a0', M(l.x, 3.6, l.z), 1.4);
  const g = mergeGeometries(parts, false);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
}

export function buildTown() {
  const group = new THREE.Group();
  group.add(buildGround(), buildHouses(), buildProps());
  // The hills beyond the walls, the night sky and a low moon.
  const hill = new THREE.Mesh(new THREE.CircleGeometry(900, 48), new THREE.MeshBasicMaterial({ color: '#06080d' }));
  hill.rotation.x = -Math.PI / 2; hill.position.y = -0.05; group.add(hill);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 24, 12), new THREE.MeshBasicMaterial({ map: nightSkyTex(), side: THREE.BackSide, fog: false, depthWrite: false }));
  { const uv = sky.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, Math.min(1, Math.max(0, (uv.getY(i) - 0.5) * 2.2))); }
  sky.renderOrder = -1; group.add(sky);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#dfe8ff', fog: false, depthWrite: false }));
  moon.scale.set(60, 60, 1); moon.position.set(-420, 300, -620); sky.add(moon);
  group.userData.sky = sky;
  return group;
}
