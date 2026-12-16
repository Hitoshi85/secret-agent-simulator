// The two helicopters (original designs, a few boxes and cylinders each): yours, dark blue with a white
// stripe and a searchlight under the nose, and his, matte black with a red light that blinks. The body
// is merged to one mesh per material; the main and tail rotors stay separate so they can spin.
import * as THREE from 'three';
import { mergeByMaterial } from '../world/merge.js';

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.25, ...o });
const glass = std({ color: '#1c2a3a', roughness: 0.15, metalness: 0.6 });
const metal = std({ color: '#2b2f36', roughness: 0.6 });
const blade = new THREE.MeshBasicMaterial({ color: '#15171b', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });

function m(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; }

// Built facing +z, skids on y = 0.
function build(paint, trim, lamp) {
  const g = new THREE.Group(), body = new THREE.Group();
  const p = std({ color: paint, emissive: paint, emissiveIntensity: 0.25 }), t = std({ color: trim, emissive: trim, emissiveIntensity: 0.2 });
  const cab = m(new THREE.SphereGeometry(1.5, 10, 8), p, 0, 1.9, 0.6); cab.scale.set(1, 0.95, 1.7); body.add(cab);
  const nose = m(new THREE.SphereGeometry(1.25, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 2.0, 2.0, Math.PI / 2 - 0.35, 0, 0); nose.scale.set(1, 1, 0.9); body.add(nose);
  body.add(m(new THREE.BoxGeometry(3.06, 0.32, 3.6), t, 0, 1.8, 0.4)); // the stripe
  body.add(m(new THREE.CylinderGeometry(0.22, 0.55, 5.6, 8), p, 0, 2.3, -3.8, Math.PI / 2 + 0.06, 0, 0)); // tail boom
  body.add(m(new THREE.BoxGeometry(0.16, 1.5, 0.9), p, 0, 3.0, -6.5, -0.3, 0, 0)); // fin
  body.add(m(new THREE.BoxGeometry(1.8, 0.1, 0.5), t, 0, 2.4, -5.9)); // tailplane
  body.add(m(new THREE.CylinderGeometry(0.45, 0.6, 0.6, 8), metal, 0, 3.35, 0.4)); // rotor mast
  for (const x of [-1.05, 1.05]) {
    body.add(m(new THREE.CylinderGeometry(0.08, 0.08, 3.8, 6), metal, x, 0.1, 0.5, Math.PI / 2, 0, 0)); // skids
    for (const z of [-0.4, 1.4]) body.add(m(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 5), metal, x * 0.9, 0.55, z, 0, 0, x * 0.25));
  }
  const merged = mergeByMaterial(body, { castShadow: false, receiveShadow: false });
  g.add(merged);
  // Rotors: two crossed blades on the mast, and a small tail rotor.
  const main = new THREE.Group(); main.position.set(0, 3.72, 0.4);
  for (const a of [0, Math.PI / 2]) main.add(m(new THREE.BoxGeometry(10.5, 0.05, 0.36), blade, 0, 0, 0, 0, a, 0));
  const disc = m(new THREE.CircleGeometry(5.25, 24), new THREE.MeshBasicMaterial({ color: '#0f1114', transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }), 0, 0.02, 0, -Math.PI / 2);
  main.add(disc);
  const tail = new THREE.Group(); tail.position.set(0.2, 3.0, -6.6);
  for (const a of [0, Math.PI / 2]) tail.add(m(new THREE.BoxGeometry(0.05, 1.7, 0.18), blade, 0, 0, 0, a, 0, 0));
  g.add(main, tail);
  // Lights: a lamp that blinks (his red, your white-green) on the tail.
  const light = m(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: lamp, fog: false }), 0, 3.8, -6.9);
  g.add(light);
  g.userData = { main, tail, light, spin: 0 };
  return g;
}

export const makePlayerHeli = () => build('#2a5ea8', '#eef2f6', '#c8ffd8');
export const makeVillainHeli = () => build('#121315', '#2a2c30', '#ff2a2a');

// Each frame: spin the rotors and blink the tail light.
export function animate(h, dt, clock) {
  const u = h.userData; u.spin += dt * 28;
  u.main.rotation.y = u.spin; u.tail.rotation.x = u.spin * 1.6;
  u.light.visible = (clock * 1.4) % 1 < 0.18;
}
