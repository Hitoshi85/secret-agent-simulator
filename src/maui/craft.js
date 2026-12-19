// The Maui mission's craft, original designs: a four-engine high-wing military transport with an
// upswept tail and a rear ramp (nose to -z), its cargo hold for the jump, the jumper spread flat for
// freefall (head to -z), and the contact's white speedboat with a red stripe (bow to -z). Each is
// merged to one mesh per material.
import * as THREE from 'three';
import { mergeByMaterial } from '../world/merge.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
const grey = std('#8a9099', { roughness: 0.55, metalness: 0.15 }), dark = std('#3a3f46'), glass = std('#1a2a3a', { roughness: 0.15, metalness: 0.5 });
const suit = std('#1f2a33'), skin = std('#c99a78'), rig = std('#2d3a26'), hair = std('#1a1a1a');
const white = std('#f2f2f0', { roughness: 0.35 }), red = std('#c8322b'), teak = std('#b48a5a'), cream = std('#e8e2d4');
const disc = new THREE.MeshBasicMaterial({ color: '#c4cad2', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });

function m(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; }
const merged = (g) => { const out = mergeByMaterial(g); out.rotation.order = 'YXZ'; return out; };

export function makePlane() {
  const g = new THREE.Group(), cyl = (a, b, l) => new THREE.CylinderGeometry(a, b, l, 14);
  g.add(m(cyl(2.1, 2.1, 26), grey, 0, 0, 0, Math.PI / 2));
  const nose = m(new THREE.SphereGeometry(2.1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), grey, 0, 0, -13, -Math.PI / 2); nose.scale.set(1, 1.5, 1); g.add(nose);
  g.add(m(new THREE.BoxGeometry(2.6, 0.6, 1.2), glass, 0, 1.2, -14.2, 0.4));
  g.add(m(cyl(0.7, 2.1, 10), grey, 0, 0.6, 17.8, Math.PI / 2 - 0.12));
  g.add(m(new THREE.BoxGeometry(40, 0.5, 4.8), grey, 0, 2.3, -2));
  for (const x of [-13, -6.5, 6.5, 13]) {
    g.add(m(new THREE.CylinderGeometry(0.75, 0.85, 4.6, 10), dark, x, 1.8, -4.2, Math.PI / 2));
    g.add(m(new THREE.CircleGeometry(2.3, 20), disc, x, 1.8, -6.6));
  }
  g.add(m(new THREE.BoxGeometry(0.4, 7, 4.5), grey, 0, 4.6, 21, -0.35));
  g.add(m(new THREE.BoxGeometry(14, 0.35, 3), grey, 0, 1.6, 21.5));
  for (const s of [-1, 1]) g.add(m(new THREE.BoxGeometry(1.2, 1.3, 7), grey, s * 2.2, -1.4, 0));
  return merged(g);
}

// The hold, seen from inside looking aft: ribbed walls, a roller floor, the ramp down and the jump light.
export function makeHold() {
  const g = new THREE.Group(), wall = std('#5d6a5a', { side: THREE.BackSide, roughness: 0.9 }), floor = std('#3a3d40'), rail = std('#8a8a70'), ribM = std('#4a5548');
  g.add(m(new THREE.CylinderGeometry(2.4, 2.4, 22, 16, 1, true, Math.PI * 0.12, Math.PI * 1.76), wall, 0, 0, 0, Math.PI / 2, 0, Math.PI));
  g.add(m(new THREE.BoxGeometry(3.6, 0.1, 22), floor, 0, -1.6, 0));
  for (let z = -10; z < 10; z += 1.2) g.add(m(new THREE.BoxGeometry(3.2, 0.03, 0.1), rail, 0, -1.54, z));
  for (let z = -10; z < 10; z += 2.5) g.add(m(new THREE.TorusGeometry(2.35, 0.06, 4, 20, Math.PI * 1.1), ribM, 0, 0, z, 0, 0, -0.05));
  g.add(m(new THREE.BoxGeometry(3.4, 0.12, 5), floor, 0, -2.15, -13.3, -0.22));
  const hold = merged(g);
  const light = m(new THREE.BoxGeometry(0.4, 0.4, 0.1), new THREE.MeshBasicMaterial({ color: '#d03a2a' }), 1.5, 1.2, -10.8);
  const lamp = new THREE.PointLight('#ffeedd', 8, 30); lamp.position.set(0, 1.5, 0); hold.add(light, lamp);
  hold.userData.light = light;
  return hold;
}

// The jumper spread flat, belly down, head to -z, rig on the back.
export function makeDiver() {
  const g = new THREE.Group(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const limb = (p, q, t) => { const o = new THREE.Mesh(new THREE.BoxGeometry(t, t, p.distanceTo(q) + t * 0.6), suit); o.position.copy(p).add(q).multiplyScalar(0.5); o.lookAt(q); g.add(o); };
  g.add(m(new THREE.BoxGeometry(0.42, 0.24, 0.7), suit), m(new THREE.BoxGeometry(0.36, 0.14, 0.5), rig, 0, 0.18, 0.02));
  g.add(m(new THREE.SphereGeometry(0.13, 10, 8), skin, 0, 0.05, -0.47), m(new THREE.SphereGeometry(0.135, 10, 8, 0, Math.PI * 2, 0, 1.6), hair, 0, 0.08, -0.48));
  for (const sd of [-1, 1]) {
    const sh = V(sd * 0.2, 0.02, -0.28), el = V(sd * 0.62, 0.08, -0.42), ha = V(sd * 0.72, 0.16, -0.82);
    limb(sh, el, 0.12); limb(el, ha, 0.1); g.add(m(new THREE.SphereGeometry(0.06, 6, 5), skin, ha.x, ha.y, ha.z));
    const hi = V(sd * 0.12, 0, 0.32), kn = V(sd * 0.3, 0.02, 0.8), ft = V(sd * 0.36, 0.34, 1.12);
    limb(hi, kn, 0.15); limb(kn, ft, 0.12);
  }
  g.scale.setScalar(1.6);
  return merged(g);
}

export function makeBoat() {
  const g = new THREE.Group(), hull = new THREE.Shape();
  hull.moveTo(0, -5); hull.lineTo(1.4, -1.5); hull.lineTo(1.4, 4); hull.lineTo(-1.4, 4); hull.lineTo(-1.4, -1.5); hull.closePath();
  const hg = new THREE.ExtrudeGeometry(hull, { depth: 1.1, bevelEnabled: false }); hg.rotateX(Math.PI / 2); hg.translate(0, 1.1, 0);
  g.add(new THREE.Mesh(hg, white), m(new THREE.BoxGeometry(2.86, 0.2, 7.4), red, 0, 0.35, 0.3), m(new THREE.BoxGeometry(2.4, 0.06, 4.5), teak, 0, 1.12, 1.4));
  g.add(m(new THREE.BoxGeometry(2.3, 0.7, 0.08), glass, 0, 1.5, -0.6, -0.5), m(new THREE.BoxGeometry(1.8, 0.5, 0.6), cream, 0, 1.35, 0.7), m(new THREE.BoxGeometry(0.6, 1, 0.6), dark, 0, 1, 4.2));
  // The wake: two white arms spreading behind and a stripe down the middle.
  const v = []; for (const s of [-1, 1]) v.push(s * 1.2, 0.08, 3.5, s * 22, 0.08, 63, s * 18, 0.08, 63);
  v.push(-1, 0.09, 3.5, 1, 0.09, 3.5, 0, 0.09, 50);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); wg.computeVertexNormals();
  g.add(new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })));
  return merged(g);
}

// The open canopy: a curved ram-air wing of gold and red cells, its lines down to the jumper's
// harness at the origin (canopy about 8 m overhead).
export function makeCanopy() {
  const g = new THREE.Group(), cells = 9, span = 9, cols = [std('#e9c95a'), std('#c8322b')];
  for (let i = 0; i < cells; i++) {
    const a = (i / (cells - 1) - 0.5) * 1.1;
    g.add(m(new THREE.BoxGeometry(span / cells + 0.02, 0.55, 3.2), cols[i % 2], Math.sin(a) * 5.2, Math.cos(a) * 5.2 + 3, 0, 0, 0, -a));
  }
  const out = merged(g), pts = [];
  for (let i = 0; i < cells; i += 2) { const a = (i / (cells - 1) - 0.5) * 1.1; pts.push(new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(Math.sin(a) * 5, Math.cos(a) * 5 + 2.8, 0)); }
  out.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#333333' })));
  return out;
}
