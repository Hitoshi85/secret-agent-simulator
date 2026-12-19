// The Maui coast at sunset golden hour: a warm sky with the sun low over the island, a blue sea, reef shallows, green slopes rising to a volcano summit,
// a beach with palms and dark lava rocks off the shore, and the marked drop zone over the water.
import * as THREE from 'three';
import { skyTex } from '../world/textures.js';
import { mergeByMaterial } from '../world/merge.js';
import { coastX, height, DZ } from './drop.js';

export const SUN = new THREE.Vector3(-600, 200, 120).normalize(); // low in the west, behind the island
let seed = 11; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export function buildIsland(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 24, 12), new THREE.MeshBasicMaterial({ map: skyTex(['#2c3f78', '#7a6aa0', '#e89a6a', '#ffc978', '#ffd99a']), side: THREE.BackSide, fog: false, depthWrite: false }));
  { const uv = sky.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, Math.min(1, Math.max(0, (uv.getY(i) - 0.5) * 2.6))); }
  sky.renderOrder = -1; scene.add(sky);
  scene.fog = new THREE.Fog('#f2b98a', 1200, 12000);
  scene.add(new THREE.HemisphereLight('#ffd2a8', '#6a5070', 1.9));
  const sun = new THREE.DirectionalLight('#ffb066', 3.4);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 1500 });
  scene.add(sun, sun.target);
  // The sun's disc and glow, low over the island; kept at a fixed bearing from the camera (sunAt).
  const sc = document.createElement('canvas'); sc.width = sc.height = 128; const sg = sc.getContext('2d'), gr = sg.createRadialGradient(64, 64, 4, 64, 64, 64);
  for (const [k, col] of [[0, 'rgba(255,250,220,1)'], [0.18, 'rgba(255,220,150,1)'], [0.35, 'rgba(255,170,90,.45)'], [1, 'rgba(255,140,60,0)']]) gr.addColorStop(k, col);
  sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
  const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(sc), fog: false, depthWrite: false, transparent: true })); disc.scale.set(2600, 2600, 1); scene.add(disc);

  // The sea: a sparkling blue texture.
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#2a7ab0'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,${190 + rand() * 50 | 0},120,${rand() * 0.22})`; g.fillRect(rand() * 256, rand() * 256, 3 + rand() * 7, 1); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(320, 320); t.colorSpace = THREE.SRGBColorSpace;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000), new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, metalness: 0, emissive: '#1d5a88', emissiveIntensity: 0.55 }));
  sea.rotation.x = -Math.PI / 2; sea.receiveShadow = true;

  // The land: one flat-shaded height field coloured by height (reef, sand, forest, scrub, red earth).
  const N = 180, S = 9000, lg = new THREE.PlaneGeometry(S, S, N, N); lg.rotateX(-Math.PI / 2); lg.translate(-S / 2 + 400, 0, 0);
  const p = lg.attributes.position, col = [], c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), h = height(x, z), d = coastX(z) - x; p.setY(i, h);
    c.set(h < 0.2 ? '#4aa59a' : d < 30 ? '#f0c890' : h > 650 ? '#9a5a45' : h > 420 ? '#7a7040' : rand() < 0.5 ? '#4f8a35' : '#5a9338');
    col.push(c.r, c.g, c.b);
  }
  lg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); lg.computeVertexNormals();
  const land = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
  land.receiveShadow = true;
  const reef = new THREE.Mesh(new THREE.PlaneGeometry(90, 9000), new THREE.MeshBasicMaterial({ color: '#6ab8a8', transparent: true, opacity: 0.45, depthWrite: false }));
  reef.rotation.x = -Math.PI / 2; reef.position.set(40, 0.3, 0);

  // Palms along the beach and lava rocks just offshore, merged.
  const deco = new THREE.Group(), trunk = new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.9 }), leaf = new THREE.MeshStandardMaterial({ color: '#2f7a2a', roughness: 0.8 }), rock = new THREE.MeshStandardMaterial({ color: '#3a3330', roughness: 0.9, flatShading: true });
  const tg = new THREE.CylinderGeometry(0.25, 0.35, 9, 5); tg.translate(0, 4.5, 0);
  const fg = new THREE.ConeGeometry(3.5, 2, 6); fg.translate(0, 9.5, 0);
  for (let i = 0; i < 160; i++) {
    const z = -1500 + i * 18 + rand() * 8, x = coastX(z) - 18 - rand() * 40;
    for (const [geo, mat] of [[tg, trunk], [fg, leaf]]) { const o = new THREE.Mesh(geo, mat); o.position.set(x, height(x, z), z); o.rotation.set(0.1 * rand(), rand() * 6, 0.12 * rand()); deco.add(o); }
  }
  for (let i = 0; i < 40; i++) {
    const z = -900 + rand() * 1400, x = coastX(z) + 10 + rand() * 60, s = 2 + rand() * 6;
    const o = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rock); o.position.set(x, s * 0.2, z); o.rotation.set(rand(), rand(), 0); deco.add(o);
  }
  // The drop zone: a gold ring on the water and a faint column of light above it.
  const zone = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(DZ.r * 0.9, DZ.r, 48), new THREE.MeshBasicMaterial({ color: '#e9c95a', transparent: true, opacity: 0.85, side: THREE.DoubleSide, fog: false, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 2;
  const column = new THREE.Mesh(new THREE.CylinderGeometry(DZ.r * 0.95, DZ.r * 0.95, 1600, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#e9c95a', transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  column.position.y = 800; zone.add(ring, column); zone.position.set(DZ.x, 0, DZ.z);
  scene.add(sea, land, reef, mergeByMaterial(deco), zone);
  const sunAt = (cam) => { disc.position.copy(cam).addScaledVector(SUN, 7000); };
  return { sky, sun, zone, sunAt };
}
