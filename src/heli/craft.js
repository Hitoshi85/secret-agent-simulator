// The two helicopters, original designs in the shape of a light twin-engine utility helicopter: a
// rounded pod fuselage with a wrap-round canopy, engine cowling and exhausts on the roof, a tapered
// tail boom with a swept fin, a stabiliser with end plates and red and green navigation lights, curved
// skids on arched cross tubes, a four-blade main rotor and a two-blade tail rotor. Yours is dark blue
// over white with a searchlight pod under the nose; his is matte black over charcoal. The body is merged
// to one mesh per material; the main and tail rotors stay separate so they spin.
import * as THREE from 'three';
import { mergeByMaterial } from '../world/merge.js';

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2, ...o });
const glass = std({ color: '#6f8aa8', emissive: '#22384f', roughness: 0.06, metalness: 0.55 });
const metal = std({ color: '#3a3f47', roughness: 0.45, metalness: 0.6 });
const dark = std({ color: '#16181c', roughness: 0.7 });
const red = new THREE.MeshBasicMaterial({ color: '#ff3030' }), green = new THREE.MeshBasicMaterial({ color: '#3cff7a' });
const bladeMat = std({ color: '#1b1d21', roughness: 0.6, side: THREE.DoubleSide });

function m(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; }

// The pod's profile: radius at each point along its length (z, nose at +2.75).
const POD = [[2.75, 0.02], [2.68, 0.42], [2.45, 0.78], [2.05, 1.05], [1.5, 1.22], [0.6, 1.3], [-0.6, 1.3], [-1.4, 1.22], [-2.1, 0.98], [-2.7, 0.62], [-3.0, 0.46]];
const H = 0.92, W = 0.86; // flattened a little, sides more than top
// A lathe of the pod between z0 (front) and z1 (back), around its length, over the angle band [a0, a1]
// (0 points down, PI up, PI / 2 to the side), grown by `grow` metres so a skin sits on the body.
function pod(z0, z1, a0 = 0, a1 = Math.PI * 2, grow = 0) {
  const pts = [];
  for (let i = 0; i < POD.length - 1; i++) {
    const [za, ra] = POD[i], [zb, rb] = POD[i + 1];
    for (let k = 0; k < 4; k++) { const t = k / 4, z = za + (zb - za) * t; if (z <= z0 && z >= z1) pts.push(new THREE.Vector2(ra + (rb - ra) * t + grow, z)); }
  }
  const [zl, rl] = POD[POD.length - 1]; if (zl >= z1) pts.push(new THREE.Vector2(rl + grow, zl));
  const g = new THREE.LatheGeometry(pts.reverse(), 20, a0, a1 - a0);
  g.rotateX(Math.PI / 2); g.scale(W, H, 1); // lathe axis y -> z; flatten
  return g;
}

// Built facing +z, skids on y = 0.
function build(paint, lower, lamp, searchlight) {
  const g = new THREE.Group(), body = new THREE.Group();
  const p = std({ color: paint, emissive: paint, emissiveIntensity: 0.18, metalness: 0.35, roughness: 0.35 });
  const lo = std({ color: lower, emissive: lower, emissiveIntensity: 0.12, metalness: 0.3, roughness: 0.4 });
  const Y = 1.75; // the pod's centre line
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => body.add(m(geo, mat, x, y, z, rx, ry, rz));
  add(pod(3, -3.1), p, 0, Y);
  add(pod(1.6, -2.9, -0.95, 0.95, 0.015), lo, 0, Y); // the lower body in the second colour
  add(pod(2.76, 0.35, Math.PI - 1.25, Math.PI + 1.25, 0.02), glass, 0, Y); // windscreen and roof glass
  for (const s of [1, -1]) { // the side window and the sliding door's window
    const a = s > 0 ? Math.PI / 2 : Math.PI * 1.5, b0 = a + s * 0.15, b1 = a + s * 0.85;
    add(pod(0.25, -0.55, Math.min(b0, b1), Math.max(b0, b1), 0.02), glass, 0, Y);
    add(pod(-0.75, -1.65, Math.min(b0, b1), Math.max(b0, b1), 0.02), glass, 0, Y);
    add(new THREE.BoxGeometry(0.04, 0.05, 2.4), metal, s * 1.13, Y + 0.6, -0.6); // the door's rail
  }
  // Roof: engine cowling, intakes and two exhausts.
  add(new THREE.CapsuleGeometry(0.52, 2.2, 4, 10), p, 0, Y + 1.15, -0.9, Math.PI / 2, 0, 0);
  for (const s of [1, -1]) {
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 10), dark, s * 0.5, Y + 1.25, 0.05, 0, 0, Math.PI / 2); // intakes
    add(new THREE.CylinderGeometry(0.15, 0.18, 0.55, 8), metal, s * 0.32, Y + 1.32, -2.35, Math.PI / 2 - 0.35, 0, 0); // exhausts
  }
  add(new THREE.CylinderGeometry(0.16, 0.24, 0.55, 10), metal, 0, Y + 1.85, -0.15); // rotor mast
  // Tail: tapered boom, swept fin above and below, stabiliser with end plates, the tail rotor's gearbox.
  add(new THREE.CylinderGeometry(0.2, 0.42, 5.2, 12), p, 0, Y + 0.38, -5.4, Math.PI / 2 + 0.05, 0, 0);
  const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(0.95, 0); fin.lineTo(1.6, 1.55); fin.lineTo(1.05, 1.6); fin.lineTo(0, 0);
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.1, bevelEnabled: false }); finGeo.translate(0, 0, -0.05);
  add(finGeo, p, 0, Y + 0.3, -7.25, 0, Math.PI / 2, 0);
  const vent = new THREE.Shape(); vent.moveTo(0, 0); vent.lineTo(0.8, 0); vent.lineTo(1.15, -0.65); vent.lineTo(0.75, -0.65); vent.lineTo(0, 0);
  const ventGeo = new THREE.ExtrudeGeometry(vent, { depth: 0.08, bevelEnabled: false }); ventGeo.translate(0, 0, -0.04);
  add(ventGeo, p, 0, Y + 0.25, -7.2, 0, Math.PI / 2, 0);
  add(new THREE.BoxGeometry(2.6, 0.07, 0.6), p, 0, Y + 0.45, -6.3);
  for (const s of [1, -1]) {
    add(new THREE.BoxGeometry(0.06, 0.55, 0.5), p, s * 1.3, Y + 0.5, -6.35);
    add(new THREE.SphereGeometry(0.08, 6, 4), s > 0 ? red : green, s * 1.36, Y + 0.5, -6.1); // facing +z, +x is the left side: red left, green right
  }
  add(new THREE.CylinderGeometry(0.14, 0.14, 0.3, 8), metal, 0.18, Y + 1.15, -8.5, 0, 0, Math.PI / 2); // tail gearbox
  // Skids: two tubes turned up at the front on two arched cross tubes.
  for (const s of [1, -1]) {
    const pts = [[s * 1.15, 0.1, -1.7], [s * 1.15, 0.05, 0.6], [s * 1.15, 0.12, 1.7], [s * 1.12, 0.5, 2.25]].map((q) => new THREE.Vector3(...q));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.065, 6), metal);
  }
  for (const z of [-1.1, 1.1]) {
    const arch = [[-1.15, 0.08, z], [-1.05, 0.7, z], [-0.55, 1.05, z], [0.55, 1.05, z], [1.05, 0.7, z], [1.15, 0.08, z]].map((q) => new THREE.Vector3(...q));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arch), 12, 0.06, 6), metal);
  }
  if (searchlight) { // a searchlight pod under the nose
    add(new THREE.CylinderGeometry(0.22, 0.26, 0.4, 10), metal, 0.45, Y - 1.05, 1.8, Math.PI / 2 - 0.6, 0, 0);
    add(new THREE.CircleGeometry(0.2, 10), new THREE.MeshBasicMaterial({ color: '#f4f8ff' }), 0.45, Y - 1.2, 2.0, Math.PI / 2 + 0.98, 0, 0);
  }
  g.add(mergeByMaterial(body, { castShadow: false, receiveShadow: false }));
  // Main rotor: four tapered blades with a slight droop on a hub, and a faint disc for the blur.
  const main = new THREE.Group(); main.position.set(0, Y + 2.15, -0.15);
  const bl = new THREE.BoxGeometry(5.3, 0.04, 0.3); bl.translate(2.75, 0, 0);
  { const pos = bl.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, pos.getZ(i) * (1 - x / 5.6 * 0.35)); pos.setY(i, pos.getY(i) - (x / 5.4) ** 2 * 0.18); } }
  for (let k = 0; k < 4; k++) main.add(m(bl, bladeMat, 0, 0, 0, 0, k * Math.PI / 2, 0));
  main.add(m(new THREE.CylinderGeometry(0.32, 0.38, 0.22, 10), metal));
  main.add(m(new THREE.CircleGeometry(5.4, 28), new THREE.MeshBasicMaterial({ color: '#202328', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }), 0, -0.02, 0, -Math.PI / 2));
  // Tail rotor on the left of the fin.
  const tail = new THREE.Group(); tail.position.set(0.32, Y + 1.15, -8.5);
  const tb = new THREE.BoxGeometry(0.03, 1.9, 0.16);
  tail.add(m(tb, bladeMat), m(tb, bladeMat, 0, 0, 0, Math.PI / 2, 0, 0));
  tail.add(m(new THREE.CircleGeometry(0.95, 16), new THREE.MeshBasicMaterial({ color: '#202328', transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }), 0, 0, 0, 0, Math.PI / 2, 0));
  g.add(main, tail);
  // The anti-collision beacon on the fin, blinking.
  const light = m(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: lamp, fog: false }), 0, Y + 1.95, -8.0);
  g.add(light);
  g.userData = { main, tail, light, spin: 0 };
  return g;
}

export const makePlayerHeli = () => build('#1f4c8f', '#e8ecf0', '#ffffff', true);
export const makeVillainHeli = () => build('#1a1c20', '#34383f', '#ff2a2a', false);

// Each frame: spin the rotors and blink the beacon.
export function animate(h, dt, clock) {
  const u = h.userData; u.spin += dt * 28;
  u.main.rotation.y = u.spin; u.tail.rotation.x = u.spin * 1.6;
  u.light.visible = (clock * 1.4) % 1 < 0.15;
}
