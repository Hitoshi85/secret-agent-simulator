// The story scene before the chase: from a rooftop below Pienza the agent watches two men carry a crate
// out of an old stone barn and load it into the black off-roader. Inside is Botticelli's Birth of Venus, stolen
// from the Uffizi. Five shots, each a slow camera move with one line of dialogue; tap to go on, Skip to
// jump to the handler's call. Pure cutscene: no controls. The props are built once, a few draw calls,
// and shown only while the scene plays. Rules for timing live here; the chase owns the scene and cars.
import * as THREE from 'three';
import { sampleRoad } from './land.js';
import { makeFigure, randomLook, setPose } from '../people/figure.js';
import { AGENT_LOOK } from '../agent.js';

const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

// The scene's words. who: shown above the line; kicker on the first shot only.
export const SHOTS = [
  { id: 'watch', dur: 5, kicker: "Below Pienza · Val d'Orcia · 7:10 a.m.", who: 'Handler · on the phone',
    line: 'Two nights ago someone walked out of the Uffizi with Botticelli\'s <b>Birth of Venus</b>. Our tip says it was hidden in that barn.' },
  { id: 'carry', dur: 5, who: 'The dealer',
    line: 'Slowly. She is five hundred years old and worth more than this whole valley.' },
  { id: 'look', dur: 4.5, who: 'You',
    line: 'The Birth of Venus. The goddess on her shell, five hundred years old. She belongs in the Uffizi, not in the back of a car.' },
  { id: 'load', dur: 4.5, who: 'The dealer',
    line: 'Florence by tonight. The buyer does not like to wait.' },
  { id: 'go', dur: 5, who: 'Handler · on the phone',
    line: 'He\'s moving. Get to the car, and <b>don\'t let him out of your sight.</b>' },
];

// Botticelli's Birth of Venus, loosely painted on a canvas: the pale sea and sky, the goddess on her
// scallop shell, the winds blowing in from the left, the attendant with her cloak and the orange grove on the right.
function venusTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 320; const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 190); sky.addColorStop(0, '#a9c2c4'); sky.addColorStop(1, '#d4d8c6'); g.fillStyle = sky; g.fillRect(0, 0, 512, 190);
  const sea = g.createLinearGradient(0, 180, 0, 320); sea.addColorStop(0, '#9fb7a8'); sea.addColorStop(1, '#6f9080'); g.fillStyle = sea; g.fillRect(0, 180, 512, 140);
  g.strokeStyle = 'rgba(240,240,225,.55)'; g.lineWidth = 2;
  for (let k = 0; k < 26; k++) { const x = (k * 53) % 480, y = 200 + (k * 37) % 110; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 7, y - 5); g.lineTo(x + 14, y); g.stroke(); }
  g.fillStyle = '#7d8a5a'; g.beginPath(); g.moveTo(0, 230); g.quadraticCurveTo(40, 200, 90, 210); g.lineTo(0, 215); g.fill(); // far shore, left
  // the orange grove and the shore on the right
  g.fillStyle = '#7a8458'; g.beginPath(); g.moveTo(400, 320); g.lineTo(400, 200); g.lineTo(512, 190); g.lineTo(512, 320); g.fill();
  g.fillStyle = '#3f5a36'; g.fillRect(432, 0, 80, 205); g.fillStyle = '#6a4a2e'; for (const x of [446, 478, 502]) g.fillRect(x, 0, 7, 205);
  g.fillStyle = '#2f4a2c'; for (let k = 0; k < 40; k++) { g.beginPath(); g.arc(432 + (k * 29) % 80, (k * 47) % 190, 9, 0, 7); g.fill(); }
  // the shell, ribbed, gold
  g.fillStyle = '#e2c48a'; g.beginPath(); g.moveTo(196, 292); g.quadraticCurveTo(256, 236, 316, 292); g.closePath(); g.fill();
  g.strokeStyle = '#b8955a'; g.lineWidth = 2; for (let k = 0; k <= 8; k++) { g.beginPath(); g.moveTo(256, 296); g.lineTo(200 + k * 14, 290 - Math.sin(k / 8 * Math.PI) * 44); g.stroke(); }
  // Venus: pale standing figure with long red-gold hair falling to one side
  g.fillStyle = '#f0dcc4';
  g.beginPath(); g.ellipse(258, 92, 14, 17, 0.1, 0, 7); g.fill();                         // head
  g.beginPath(); g.moveTo(246, 110); g.quadraticCurveTo(232, 160, 246, 205); g.quadraticCurveTo(250, 250, 248, 282); g.lineTo(268, 282); g.quadraticCurveTo(276, 230, 274, 200); g.quadraticCurveTo(284, 150, 270, 110); g.fill(); // body
  g.fillStyle = '#c47a3a'; g.beginPath(); g.moveTo(246, 82); g.quadraticCurveTo(226, 120, 238, 170); g.quadraticCurveTo(250, 210, 244, 230); g.quadraticCurveTo(232, 190, 226, 150); g.quadraticCurveTo(222, 100, 250, 76); g.fill(); // hair
  g.fillStyle = '#d68b48'; g.beginPath(); g.ellipse(262, 80, 16, 8, 0.2, 0, 7); g.fill();
  // the winds, left: two entwined figures in blue-green and pale drapery, flying
  g.fillStyle = '#5f8a86'; g.beginPath(); g.moveTo(40, 120); g.quadraticCurveTo(90, 60, 160, 96); g.quadraticCurveTo(120, 150, 40, 120); g.fill();
  g.fillStyle = '#e9d5bf'; g.beginPath(); g.ellipse(150, 86, 12, 14, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(132, 104, 11, 13, 0, 0, 7); g.fill();
  g.fillStyle = '#efe7d6'; g.beginPath(); g.moveTo(60, 140); g.quadraticCurveTo(110, 120, 140, 150); g.quadraticCurveTo(100, 170, 60, 140); g.fill();
  g.fillStyle = '#f2d8d8'; for (let k = 0; k < 14; k++) { g.beginPath(); g.arc(170 + (k * 23) % 60, 60 + (k * 31) % 150, 3, 0, 7); g.fill(); } // roses in the air
  // the attendant, right, in a white dress, holding out a red cloak
  g.fillStyle = '#efe9dc'; g.beginPath(); g.moveTo(352, 120); g.quadraticCurveTo(340, 200, 350, 286); g.lineTo(396, 286); g.quadraticCurveTo(400, 200, 380, 120); g.fill();
  g.fillStyle = '#e9d5bf'; g.beginPath(); g.ellipse(366, 104, 12, 14, 0, 0, 7); g.fill();
  g.fillStyle = '#b8323a'; g.beginPath(); g.moveTo(346, 140); g.quadraticCurveTo(300, 150, 292, 214); g.quadraticCurveTo(320, 200, 352, 230); g.fill();
  g.strokeStyle = '#3a2a18'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 310); g.strokeStyle = '#c9a24a'; g.lineWidth = 6; g.strokeRect(12, 12, 488, 296);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function crateTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#b98f5c'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) { g.fillStyle = y % 64 ? '#a57d4d' : '#c29a66'; g.fillRect(0, y, 256, 30); g.fillStyle = '#7c5a33'; g.fillRect(0, y + 30, 256, 2); }
  g.fillStyle = '#7c5a33'; g.fillRect(0, 0, 256, 14); g.fillRect(0, 242, 256, 14); g.fillRect(0, 0, 14, 256); g.fillRect(242, 0, 14, 256);
  g.fillStyle = 'rgba(40,22,12,.85)'; g.font = 'bold 30px Helvetica'; g.textAlign = 'center'; g.fillText('FRAGILE', 128, 112); g.font = 'bold 20px Helvetica'; g.fillText('↑ ALTO ↑', 128, 148);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeIntro({ scene, camera, suv }) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const stone = new THREE.MeshLambertMaterial({ color: '#cbb48c' }), roofM = new THREE.MeshLambertMaterial({ color: '#a7543a' });
  const dark = new THREE.MeshBasicMaterial({ color: '#17120d' }), plain = new THREE.MeshLambertMaterial({ color: '#d9c7a1' });
  const wood = new THREE.MeshLambertMaterial({ map: crateTex() }), paint = new THREE.MeshPhysicalMaterial({ color: '#0f1013', roughness: 0.22, metalness: 0.5, clearcoat: 1 });
  const velvet = new THREE.MeshLambertMaterial({ color: '#5b1420' }), art = new THREE.MeshLambertMaterial({ map: venusTex() });
  const box = (p, w, h, d, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; p.add(o); return o; };

  // A barn on the right of the road and a two-storey house on the left with a flat roof and a parapet,
  // where the agent hides. Built once (local x points across the road towards it, z along it) and only
  // moved for each road, so starting the scene makes no new geometry.
  const barnG = new THREE.Group(), houseG = new THREE.Group();
  box(barnG, 8, 6, 12, stone, 0, 2.5, 0); box(barnG, 8.8, 0.5, 12.8, roofM, 0, 5.7, 0); box(barnG, 3, 3.6, 0.1, dark, 4.04, 1.3, 0, Math.PI / 2);
  box(houseG, 9, 7, 10, plain, 0, 3, 0);
  for (const [x, z, w, d] of [[4.4, 0, 0.3, 10], [-4.4, 0, 0.3, 10], [0, 4.9, 9, 0.3], [0, -4.9, 9, 0.3]]) box(houseG, w, 0.8, d, plain, x, 6.9, z); // the parapet, 0.8 m
  root.add(barnG, houseG);
  const crate = new THREE.Group(), lid = new THREE.Group();
  // a wide, flat crate (the painting is 1.7 by 2.8 m; the crate is game-sized so it fits the off-roader)
  const CW = 2.2, CH = 1.38;
  box(crate, CW, CH, 0.2, wood, 0, 0, 0);
  box(crate, CW - 0.08, CH - 0.08, 0.02, velvet, 0, 0, 0.09);
  { const pic = new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.16, CH - 0.16), art); pic.position.z = 0.105; crate.add(pic); }
  box(lid, CW, CH, 0.04, new THREE.MeshLambertMaterial({ color: '#a57d4d' }), 0, CH / 2, 0.02); lid.position.set(0, -CH / 2, 0.12); crate.add(lid);
  // the off-roader's rear door, swung open, and the dark load space behind it
  const door = new THREE.Group(), hold = new THREE.Group();
  box(door, 0.08, 1.3, 1.62, paint, 0, 0, 0.81);
  { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.26, 24), new THREE.MeshStandardMaterial({ color: '#161617', roughness: 0.75 })); sp.rotation.z = Math.PI / 2; sp.position.set(-0.17, 0.0, 0.93); door.add(sp); }
  box(hold, 0.04, 1.25, 1.62, dark, 0, 0, 0); box(hold, 0.9, 0.04, 1.5, new THREE.MeshLambertMaterial({ color: '#3a3430' }), 0.45, -0.6, 0);
  const look = (o) => randomLook({ skirt: false, longHair: false, bag: null, coat: false, ...o });
  const agent = makeFigure(AGENT_LOOK);
  const dealer = makeFigure(look({ top: '#b8a07a', bottom: '#2b2f3a', hair: '#888888', coat: true, scale: 1.02 }));
  const movers = [makeFigure(look({ top: '#4b5d3a', bottom: '#3a3a3a', hair: '#2a1d16', scale: 1.05 })), makeFigure(look({ top: '#333333', bottom: '#5a4a3a', hair: '#1a1a1a', scale: 1.0 }))];
  root.add(crate, door, hold, agent, dealer, ...movers);

  const r1 = {}, P = new THREE.Vector3(), L = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), lf = new THREE.Vector3(), lt = new THREE.Vector3();
  const it = { status: 'off', shot: 0, t: 0, road: null, shots: SHOTS };
  const S = { car: -4, barn: -14, house: -30 }; // metres along the road (behind the start): the off-roader, the barn, the agent's roof
  // A point at s metres along the road, d metres to its right, h metres above the ground there.
  function at(out, s, d, h = 0) {
    const r = sampleRoad(it.road, Math.max(0, s), r1), e = Math.min(0, s), rx = -Math.cos(r.dir), rz = Math.sin(r.dir); // behind the start: straight on back
    const x = r.x + rx * d + Math.sin(r.dir) * e, z = r.z + rz * d + Math.cos(r.dir) * e;
    return out.set(x, (Math.abs(d) > 4.5 ? it.road.H(x, z) : r.y) + h, z);
  }
  const yawAt = (s) => sampleRoad(it.road, Math.max(0, s), r1).dir;  // the road's heading; a figure facing up the road has rotation.y = dir + PI
  function build(road) {
    it.road = road;
    const dir = yawAt(S.barn);
    at(barnG.position, S.barn, 13); barnG.rotation.y = dir;
    at(houseG.position, S.house, -13); houseG.rotation.y = dir; it.roof = houseG.position.y + 6.5;
  }

  // Places everyone for shot k at t seconds in. The off-roader is placed here while the scene plays.
  const fig = (m, s, d, face, ph = 0.25, h = 0) => { at(m.position, s, d, h); m.rotation.y = face; setPose(m, ph); };
  function pose(k, t) {
    const dir = yawAt(S.car), up = dir + Math.PI; // facing up the road (-z of a figure is its front)
    // the off-roader, parked on the right shoulder facing up the road; in the last shot it drives off
    let sCar = S.car;
    if (k === 4) { const u = Math.max(0, t - 1); sCar += 4 * u * u; }
    at(suv.position, sCar, 3.4); suv.rotation.set(0, yawAt(sCar) - Math.PI / 2, 0);
    // the rear door swings open round its hinge on the car's left; the load space sits just inside the tail
    const shut = k === 3 ? clamp01((t - 2.2) / 0.6) : k > 3 ? 1 : 0;
    door.visible = hold.visible = k < 4;
    const rear = at(P, S.car - 2.52, 3.4, 1.25);
    hold.position.copy(rear); hold.rotation.y = suv.rotation.y; hold.visible = shut < 1;
    at(door.position, S.car - 2.55, 3.4 - 0.81, 1.28); door.rotation.y = suv.rotation.y - (1 - ease(shut)) * 1.75;
    // agent on the house roof, at the parapet, looking at the car
    fig(agent, S.house + 2, -9.4, 0, 0.25); agent.position.y = it.roof;
    at(L, S.car, 3.4); agent.rotation.y = Math.atan2(-(L.x - agent.position.x), -(L.z - agent.position.z));
    // the dealer by the car, turning to look up at the roof as the door shuts
    fig(dealer, S.car - 4.8, 5.8, up + 2.4);
    if (k === 3) { const face = Math.atan2(-(agent.position.x - dealer.position.x), -(agent.position.z - dealer.position.z)); let d = face - dealer.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); dealer.rotation.y += d * ease(clamp01((t - 2.8) / 0.8)); }
    if (k === 4) { dealer.visible = t < 1.0; } else dealer.visible = true;
    // the movers carry the crate from the barn door to the car's tail
    const carry = k === 0 ? 0 : k === 1 ? ease(clamp01((t - 0.4) / 4)) : 1;
    const a = at(from, S.barn, 8.6), b = at(to, S.car - 4.2, 3.4);
    const cx = a.x + (b.x - a.x) * carry, cz = a.z + (b.z - a.z) * carry, walk = k === 1 && carry > 0 && carry < 1, ph = walk ? t * 1.6 : 0.25;
    const head = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    for (const [i, m] of movers.entries()) {
      const o = (i ? -1.35 : 1.35);
      m.position.set(cx - Math.sin(head) * o, 0, cz - Math.cos(head) * o); m.position.y = it.road.H(m.position.x, m.position.z);
      m.rotation.y = head; setPose(m, walk ? ph + i * 0.5 : 0.25);
      if (k >= 4) { m.position.x -= Math.sin(head) * -2 * t; m.position.z -= Math.cos(head) * -2 * t; m.rotation.y = head + Math.PI; setPose(m, t * 1.6); }
    }
    // the crate: on its long edge between them, then upright behind the tail with the lid open, then laid flat and slid inside
    crate.visible = k < 4;
    crate.position.set(cx, it.road.H(cx, cz) + 0.9, cz); crate.rotation.set(0, head + Math.PI / 2, 0);
    lid.rotation.x = 0;
    if (k === 2 || k === 3) {
      const slide = k === 3 ? ease(clamp01((t - 0.4) / 1.4)) : 0;
      at(crate.position, S.car - 3.6 + slide * 2.4, 3.4, 0.78 + slide * 0.2);
      crate.rotation.set(0, suv.rotation.y - Math.PI / 2 + slide * Math.PI / 2, 0); if (slide > 0) crate.rotateX(-Math.PI / 2 * slide);
      lid.rotation.x = k === 2 ? ease(clamp01((t - 0.5) / 1.2)) * 1.9 : 1.9 * (1 - slide);
    }
    // cameras
    const shot = [
      () => { at(from, S.house - 7, -15, 0); from.y = it.roof + 6.2; at(to, S.house - 5.5, -14, 0); to.y = it.roof + 5.4; at(lf, S.car - 2, 4, 0); at(lt, S.car - 3, 5, 0.6); },      // over the agent's shoulder from the roof
      () => { at(from, S.barn - 8, -1.5, 1.5); at(to, S.barn - 6, -1.2, 1.6); at(lf, S.barn + 1, 8, 1.2); at(lt, S.car - 4, 4.5, 1.2); }, // low, from up the road
      () => { at(from, S.car - 7.9, 1.9, 1.5); at(to, S.car - 7.0, 2.6, 1.35); at(lf, S.car - 3.6, 3.4, 0.8); at(lt, S.car - 3.6, 3.4, 0.75); }, // close on the open crate
      () => { at(from, S.car - 12, 7.8, 1.6); at(to, S.car - 11.2, 7.5, 1.8); at(lf, S.car - 3, 4, 1.3); at(lt, S.car - 4, 5, 1.6); },    // side on: the door shuts, he looks up
      () => { at(from, S.house - 5.5, -14, 0); from.y = it.roof + 5.4; at(to, S.house - 5, -13.6, 0); to.y = it.roof + 5.8; at(lf, S.car, 3.4, 0.5); at(lt, S.car + 40, 2.5, 0.5); }, // back on the roof as he drives off
    ][k]; shot();
    const u = ease(clamp01(t / SHOTS[k].dur));
    camera.position.lerpVectors(from, to, u); L.lerpVectors(lf, lt, u); camera.lookAt(L);
    agent.visible = k === 0 || k === 4;
  }

  const $ = (id) => document.getElementById(id);
  function caption() {
    const s = SHOTS[it.shot];
    $('sceneKick').textContent = s.kicker || ''; $('sceneKick').hidden = !s.kicker;
    $('sceneWho').textContent = s.who; $('sceneLine').innerHTML = s.line;
    $('sceneDots').innerHTML = SHOTS.map((_, i) => `<i class="${i === it.shot ? 'on' : ''}"></i>`).join('');
  }
  it.start = (road) => { build(road); it.status = 'playing'; it.shot = 0; it.t = 0; root.visible = true; $('scene').hidden = false; caption(); pose(0, 0); };
  it.step = (dt) => { if (it.status !== 'playing') return; it.t += dt; pose(it.shot, Math.min(it.t, SHOTS[it.shot].dur + 2)); };
  // A tap goes to the next shot; after the last it ends. Returns true when the scene is over.
  it.next = () => { if (it.status !== 'playing') return true; if (it.shot >= SHOTS.length - 1) { it.stop(); return true; } it.shot++; it.t = 0; caption(); pose(it.shot, 0); return false; };
  it.stop = () => { it.status = 'off'; root.visible = false; const s = $('scene'); if (s) s.hidden = true; };
  it.parts = { agent, dealer, movers, crate, door };
  return it;
}
