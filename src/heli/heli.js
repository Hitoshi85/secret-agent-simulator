// The bonus mission: a helicopter chase over Florence at night. It flies over the same city as the
// cases (the main scene, turned to night while it runs: moonlight, lit windows, glowing streets,
// floodlit landmarks) with its own camera, and reuses the car chase's HUD: hold either side to steer
// (the slider shows it), hold Climb or Descend to match his height (he climbs and dives as he flies)
// and to get over the dome and the towers; let go and you hold your height. Keep the black helicopter
// in sight for 30 s straight, or catch right up behind him, and he is yours; lose him for 12 s and the
// flight restarts. About a minute, one loop of the centre.
import * as THREE from 'three';
import { footprints } from '../world/buildings.js';
import { WALK, areaAt } from '../world/city.js';
import { nightSkyTex, glowTex } from '../world/textures.js';
import { speedometer } from '../chase/chase.js';
import { makePlayerHeli, makeVillainHeli, animate } from './craft.js';
import { makeRoute, sampleRoute, newCraft, flyPlayer, flyVillain, bump, lineClear, sightStep, gapTo, OBSTACLES, CRUISE, KMH, TOP, ALT } from './flight.js';
import { secondsLeft } from '../chase/drive.js';

const $ = (id) => document.getElementById(id);
export const WIN_SIGHT = 30, CATCH_GAP = 14;
// Feel to try with ?variant= (Hitoshi picks by playing): calmer, the default, or faster and twistier;
// and how hard his climbs and dives are (alt: metres either way, altRate: how quickly they come,
// window: how far above or below you he can be and still be seen). No alt variant: medium (ALT).
export const HELI_VARIANTS = {
  'heli-calm': { top: 36, turn: 1.9, weave: 0.6 }, 'heli-fast': { top: 48, turn: 1.5, weave: 1.25 },
  'alt-gentle': { alt: 14, altRate: 0.8, window: 18 }, 'alt-steep': { alt: 30, altRate: 1.25, window: 14 },
};
const v3 = new THREE.Vector3(), look = new THREE.Vector3(), r1 = {};

// Night dressing for the city, built once: lit windows on the facades along the streets, a warm glow
// on the paving, street lamps and a few floodlights on the landmarks.
function nightDressing() {
  const g = new THREE.Group(), glow = glowTex();
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const win = [], winCol = [], warm = new THREE.Color('#ffc477'), cool = new THREE.Color('#ffe3b0');
  const faceStreet = (x, z) => !!areaAt(x, z);
  for (const [x0, z0, x1, z1] of footprints()) {
    for (const [ax, az, bx, bz, nx, nz] of [[x0, z1, x1, z1, 0, 1], [x1, z1, x1, z0, 1, 0], [x1, z0, x0, z0, 0, -1], [x0, z0, x0, z1, -1, 0]]) {
      if (!faceStreet((ax + bx) / 2 + nx * 3, (az + bz) / 2 + nz * 3)) continue;
      const bays = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 4.6));
      for (let b = 0; b < bays; b++) for (let f = 0; f < 4; f++) {
        if (rand() > (f === 0 ? 0.55 : 0.3)) continue;
        const t = (b + 0.5) / bays;
        win.push(ax + (bx - ax) * t + nx * 0.3, f === 0 ? 2 : 2.6 + f * 4.5, az + (bz - az) * t + nz * 0.3);
        const c = f === 0 ? warm : cool; winCol.push(c.r, c.g, c.b);
      }
    }
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(win, 3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(winCol, 3));
  const windows = new THREE.Points(wg, new THREE.PointsMaterial({ size: 2.6, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  // Street lamps every 14 m along both sides of every street and piazza, and the warm pool under them.
  const lamps = [], pools = [];
  for (const { r: [x0, z0, x1, z1] } of WALK) {
    for (let x = x0 + 4; x < x1; x += 14) lamps.push(x, 5, z0 + 0.8, x, 5, z1 - 0.8);
    for (let z = z0 + 4; z < z1; z += 14) lamps.push(x0 + 0.8, 5, z, x1 - 0.8, 5, z);
    const p = new THREE.PlaneGeometry(x1 - x0, z1 - z0); p.rotateX(-Math.PI / 2); p.translate((x0 + x1) / 2, 0.12, (z0 + z1) / 2); pools.push(p);
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3));
  const lampPts = new THREE.Points(lg, new THREE.PointsMaterial({ size: 7, color: '#ffbf6a', map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const merged = new THREE.BufferGeometry();
  { const pos = []; for (const p of pools) { const a = p.attributes.position, idx = p.index.array; for (const i of idx) pos.push(a.getX(i), a.getY(i), a.getZ(i)); }
    merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); }
  const streets = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ color: '#7a4a1c', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  g.add(windows, lampPts, streets);
  // Floodlights: the Duomo, the campanile, Palazzo Vecchio and Ponte Vecchio.
  for (const [x, y, z, i] of [[-70, 10, 55, 9000], [55, 10, -40, 9000], [-150, 10, -45, 6000], [-80, 10, 455, 8000], [-120, 8, 660, 5000]]) {
    const l = new THREE.PointLight('#ffd29a', i, 150, 1.6); l.position.set(x, y, z); g.add(l);
  }
  return g;
}

export function makeHeli({ renderer, scene, sky, sun, hemi, onDone, toast, variant }) {
  const tune = { ...ALT, ...HELI_VARIANTS[variant] };
  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 2600);
  const me = makePlayerHeli(), him = makeVillainHeli();
  for (const o of [me, him]) o.rotation.order = 'YXZ';
  // The searchlight: a spot under your nose aimed at the street ahead, and a faint beam you can see.
  const spot = new THREE.SpotLight('#eaf2ff', 4000, 200, 0.26, 0.6, 1.5);
  spot.position.set(0, 1.2, 2.4); me.add(spot); spot.target.position.set(0, -45, 60); me.add(spot.target);
  const beamGeo = new THREE.ConeGeometry(15, 60, 20, 1, true); beamGeo.translate(0, -30, 0); beamGeo.rotateX(-0.7);
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: '#cfe0ff', transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  beam.position.set(0, 1.2, 2.4); me.add(beam);
  let dressing = null, saved = null, nightSky = null;

  const c = { status: 'off', route: makeRoute(), player: null, villain: null, sight: null, gap: 0, clock: 0, total: 0, steer: 0, climb: false, lift: 0, above: 0, wheel: 0, streak: 0, tune, variant: variant || 'normal' };
  const input = { left: 0, right: 0, keys: { left: false, right: false, climb: false, down: false }, climbBtn: false, downBtn: false };

  // Turn the city to night and back.
  function night(on) {
    if (on && !saved) {
      if (!dressing) { dressing = nightDressing(); nightSky = nightSkyTex(); }
      saved = { map: sky.material.map, fog: [scene.fog.color.getHex(), scene.fog.near, scene.fog.far], hemi: [hemi.color.getHex(), hemi.groundColor.getHex(), hemi.intensity], sun: [sun.color.getHex(), sun.intensity, sun.castShadow], exp: renderer.toneMappingExposure };
      sky.material.map = nightSky; sky.material.needsUpdate = true;
      scene.fog.color.set('#0b1324'); scene.fog.near = 160; scene.fog.far = 1300;
      hemi.color.set('#5d74a8'); hemi.groundColor.set('#1c140e'); hemi.intensity = 0.38;
      sun.color.set('#9db4e6'); sun.intensity = 0.45; sun.castShadow = false;
      scene.add(dressing, me, him);
    } else if (!on && saved) {
      sky.material.map = saved.map; sky.material.needsUpdate = true;
      scene.fog.color.setHex(saved.fog[0]); [, scene.fog.near, scene.fog.far] = saved.fog;
      hemi.color.setHex(saved.hemi[0]); hemi.groundColor.setHex(saved.hemi[1]); hemi.intensity = saved.hemi[2];
      sun.color.setHex(saved.sun[0]); sun.intensity = saved.sun[1]; sun.castShadow = saved.sun[2];
      scene.remove(dressing, me, him); saved = null;
    }
  }

  function load() {
    c.player = newCraft(10, 0); c.player.v = 30; c.villain = newCraft(70, 0); c.villain.v = 34;
    c.sight = { value: 1, visible: true, wasVisible: true, losses: 0 }; c.clock = 0; c.streak = 0; c.wheel = 0; c.crashes = 0;
    flyVillain(c.villain, c.route, 0, 60, 30, tune); flyPlayer(c.player, c.route, 0, 0, false, tune);
    $('locName').textContent = 'Florence by night'; put(); fitCam(true);
  }

  // A craft to the scene: heading from the route and psi, banking into turns, nose down when fast.
  function heading(k) { const r = sampleRoute(c.route, k.s, r1); return [r.tx * Math.cos(k.psi) + r.rx * Math.sin(k.psi), r.tz * Math.cos(k.psi) + r.rz * Math.sin(k.psi)]; }
  function putOne(o, k) {
    const [hx, hz] = heading(k);
    o.position.set(k.x, k.y, k.z);
    o.rotation.set(0.08 + k.v / TOP * 0.1 - Math.max(-0.15, Math.min(0.15, k.vy * 0.02)), Math.atan2(hx, hz), k.bank);
  }
  function put() { putOne(me, c.player); putOne(him, c.villain); }
  function fitCam(snap) {
    const [hx, hz] = heading(c.player), p = me.position;
    const sh = c.player.shake > 0 ? (Math.random() - 0.5) * c.player.shake * 1.2 : 0;
    v3.set(p.x - hx * 21 + sh, p.y + 7.5, p.z - hz * 21);
    if (snap) camera.position.copy(v3); else camera.position.lerp(v3, 0.12);
    look.set(p.x + hx * 40, p.y - 6, p.z + hz * 40); camera.lookAt(look);
    sky.position.copy(camera.position);
  }

  const speedo = speedometer($('cSpeedo'));
  function tag(w, h) {
    const t = $('cTag'); v3.copy(him.position); v3.y += 5; v3.project(camera);
    const on = v3.z < 1 && Math.abs(v3.x) < 0.95 && v3.y < 0.95 && v3.y > -0.9;
    t.textContent = `${on ? '' : v3.z >= 1 ? '▼ ' : v3.x < -0.95 ? '◀ ' : v3.x > 0.95 ? '▶ ' : '▲ '}${Math.round(c.gap)} m`;
    const x = Math.max(44, Math.min(w - 44, (v3.x + 1) / 2 * w)), y = Math.max(180, Math.min(h * 0.62, (1 - v3.y) / 2 * h));
    t.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    t.classList.toggle('edge', !on);
    return on && v3.z < 1;
  }
  function hud(w, h) {
    const on = tag(w, h), s = c.sight;
    speedo(Math.round(c.player.v * KMH));
    $('cSightBar').style.width = `${(s.value * 100).toFixed(1)}%`;
    $('cSight').classList.toggle('alarm', !s.visible);
    $('cSightL').textContent = s.visible ? 'IN SIGHT' : 'LOST';
    $('cSightN').textContent = s.visible ? `${Math.min(WIN_SIGHT, Math.floor(c.streak))}/${WIN_SIGHT} s` : `${secondsLeft(s)} s`;
    const left = Math.max(0, (c.route.end - c.player.s) / 38);
    $('locSub').textContent = `Night flight · ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} left`;
    $('cAlt').textContent = `ALT ${Math.round(c.player.y)} m`;
    const pill = $('cPill');
    if (!s.visible) { pill.hidden = false; pill.className = 'cpill red'; pill.textContent = `${c.tooFar ? (c.above > 0 ? '▲ Climb, he\'s above you' : '▼ Descend, he\'s below you') : 'Out of sight'} · ${secondsLeft(s)} s`; }
    else if (c.player.hitCool > 0.4 && c.player.lastHit) { pill.hidden = false; pill.className = 'cpill red'; pill.textContent = `Hit ${c.player.lastHit}!`; }
    else if (c.warn) { pill.hidden = false; pill.className = 'cpill air'; pill.textContent = `▲ CLIMB · ${c.warn}`; }
    else if (c.above) { pill.hidden = false; pill.className = `cpill ${c.tooFar ? 'red' : 'air'}`; pill.textContent = c.above > 0 ? `▲ He's above you · Climb` : `▼ He's below you · Descend`; }
    else pill.hidden = true;
    $('cBrake').classList.toggle('on', c.lift > 0);
    $('cDown').classList.toggle('on', c.lift < 0);
    $('cWheel').lastChild.style.left = `calc(${(50 + c.wheel * 36).toFixed(1)}% - 9px)`;
    $('chase').querySelector('.steer.l').classList.toggle('on', c.steer < 0);
    $('chase').querySelector('.steer.r').classList.toggle('on', c.steer > 0);
    return on;
  }
  // Something tall dead ahead within 3 seconds at this height: warn.
  function warning() {
    const p = c.player, [hx, hz] = heading(p);
    for (let t = 0.5; t <= 3; t += 0.5) {
      const x = p.x + hx * p.v * t, z = p.z + hz * p.v * t;
      for (const o of OBSTACLES) if (gapTo(o, x, p.y - 4, z) < 4) return o.name;
    }
    return null;
  }

  function card(html) { $('chaseBody').innerHTML = html; $('chaseCard').hidden = !html; $('chase').classList.toggle('carded', !!html); }
  const QUIT = '<button type="button" class="close" data-heli="quit">Back to the title</button>';
  c.start = () => {
    document.body.classList.add('chasing', 'heli'); $('chase').hidden = false; $('cBrake').textContent = 'Climb'; $('cDown').hidden = false;
    night(true); c.total = 0; c.closest = 1e9; c.lostCount = 0; load(); c.status = 'card';
    card(`<div class="gadget"><p class="kicker">Bonus · Night flight · Handler</p><p class="msg">Midnight over Florence. A black helicopter just lifted off a roof behind Palazzo Pitti with a crate from a restorer's workshop on board.</p>
      <p class="msg">The police helicopter on the Boboli lawn is yours, engine running. He'll fly low between the towers. <b>Don't lose sight of him.</b></p>
      <p class="small">Hold the left or right side of the screen to steer (or ← → / A D). He climbs and dives as he flies: hold Climb (Space or ↑) or Descend (↓ or S) to stay level with him, or he drops out of sight above or below you. Let go and you hold your height. Climbing costs speed, and a landmark stops you dead.</p>
      <button type="button" data-heli="go">Take off</button>${QUIT}</div>`);
  };
  c.action = (a) => {
    if (a === 'go') { card(''); c.status = 'count'; c.count = 3; return true; }
    if (a === 'fly') { card(''); c.status = 'flying'; return true; } // tests: straight to flying
    if (a === 'retry') { load(); c.action('go'); return true; }
    if (a === 'quit') { c.stop(); onDone(); return true; }
    return false;
  };
  c.stop = () => {
    c.status = 'off'; card(''); $('chase').hidden = true; document.body.classList.remove('chasing', 'heli'); $('cBrake').textContent = 'Brake'; $('cDown').hidden = true;
    night(false); $('locName').textContent = 'Piazza della Signoria'; $('locSub').textContent = 'Firenze · 17:40';
  };
  function finish(why) {
    c.status = 'done';
    const t = Math.round(c.total);
    card(`<p class="kicker">Bonus · Night flight</p><div class="stamp ok">${why === 'caught' ? 'CAUGHT UP' : 'IN SIGHT'}</div><h2>${{ caught: 'Right on his tail rotor', sight: 'He never shook you off' }[why] || 'You followed him all the way'}</h2>
      <p>With your searchlight on him he gives up and sets down on the gravel by the river. The crate is still sealed, a disc of black wax on the lid stamped with nothing at all.</p>
      <p class="stat"><span>Time</span><b>${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</b></p><p class="stat"><span>Closest gap</span><b>${Math.round(c.closest)} m</b></p>
      <p class="stat"><span>Times out of sight</span><b>${c.lostCount}</b></p><p class="stat"><span>Landmarks hit</span><b>${c.player.crashes}</b></p>
      <button type="button" data-heli="retry">Fly again</button>${QUIT}`);
  }

  c.step = (dt, w, h) => {
    c.clock += dt; animate(me, dt, c.clock); animate(him, dt, c.clock + 0.5);
    const cnt = $('cCount');
    if (c.status === 'count') { c.count -= dt; cnt.textContent = Math.ceil(c.count); if (c.count <= 0) { c.status = 'flying'; cnt.textContent = ''; } }
    if (c.status !== 'flying') { put(); fitCam(false); return; }
    c.total += dt;
    const k = input.keys;
    c.steer = (input.right || k.right ? 1 : 0) - (input.left || k.left ? 1 : 0);
    c.lift = (input.climbBtn || k.climb ? 1 : 0) - (input.downBtn || k.down ? 1 : 0); c.climb = c.lift > 0;
    flyPlayer(c.player, c.route, dt, c.steer, c.lift, tune);
    c.gap = c.villain.s - c.player.s;
    flyVillain(c.villain, c.route, dt, c.gap, c.player.v, tune); bump(c.player, c.villain);
    c.gap = c.villain.s - c.player.s;
    if (c.player.crashes !== c.crashes) { c.crashes = c.player.crashes; if (navigator.vibrate) navigator.vibrate(80); }
    c.wheel += (c.steer - c.wheel) * Math.min(1, dt * 12);
    c.warn = warning();
    put(); fitCam(false);
    const dist = Math.hypot(c.villain.x - c.player.x, c.villain.y - c.player.y, c.villain.z - c.player.z);
    c.closest = Math.min(c.closest, dist);
    const on = hud(w, h), cp = camera.position;
    // Too far above or below you and he's lost against the sky or the rooftops; warn before that.
    const dy = c.villain.y - c.player.y;
    c.tooFar = Math.abs(dy) > tune.window;
    c.above = Math.abs(dy) > tune.window * 0.6 ? Math.sign(dy) : 0;
    const seen = !c.tooFar && c.gap < 380 && on && lineClear(cp.x, cp.y, cp.z, c.villain.x, c.villain.y + 1.5, c.villain.z);
    const before = c.sight.losses;
    if (sightStep(c.sight, seen, dt)) { c.status = 'lost'; card(`<p class="kicker">Bonus · Night flight</p><h2>He's gone</h2><p>He slipped away into the dark over the rooftops. Try again.</p><button type="button" data-heli="retry">Retry</button>${QUIT}`); }
    if (c.sight.losses > before) c.lostCount++;
    c.streak = seen ? c.streak + dt : 0;
    if (c.status === 'flying') {
      if (dist < CATCH_GAP) finish('caught');
      else if (c.streak >= WIN_SIGHT) finish('sight');
      else if (c.player.s >= c.route.end) finish('end');
    }
  };
  // Pausing shows the loop from above: you, him and the landmarks.
  c.pauseMap = (on) => {
    const m = $('pausedMap'); if (!on) { m.innerHTML = ''; return; }
    const X = (x) => ((x + 330) * 0.42 + 12).toFixed(1), Z = (z) => ((z + 60) * 0.26 + 10).toFixed(1), R = c.route;
    let d = ''; for (let i = 0; i < R.x.length; i += 10) d += `${i ? 'L' : 'M'}${X(R.x[i])} ${Z(R.z[i])}`;
    const dot = (k, col) => `<circle cx="${X(k.x)}" cy="${Z(k.z)}" r="6" fill="${col}" stroke="#fff" stroke-width="1.5"/>`;
    m.innerHTML = `<svg viewBox="0 0 220 270" class="routemap" aria-label="Route map"><rect width="220" height="270" rx="12" fill="#101828"/>
      <rect x="0" y="${Z(623)}" width="220" height="${(89 * 0.26).toFixed(1)}" fill="#1f3550"/>
      <path d="${d}" fill="none" stroke="#e8c45c" stroke-width="2.5" stroke-dasharray="5 4"/>
      ${OBSTACLES.map((o) => `<circle cx="${X(o.x)}" cy="${Z(o.z)}" r="4" fill="#c9a24a" opacity=".7"/>`).join('')}
      ${dot(c.villain, '#16181b')}${dot(c.player, '#2f6fd0')}
      <g font-family="Georgia,serif" font-size="11" fill="#e9dcbf"><text x="${+X(0) + 8}" y="${Z(-30)}">Duomo</text><text x="${+X(-30) + 8}" y="${Z(470)}">Palazzo Vecchio</text><text x="${+X(-140) + 8}" y="${Z(700)}">Ponte Vecchio</text></g>
      <text x="12" y="262" font-size="10" fill="#9aa4b5" font-family="Helvetica">One loop of the centre · about a minute</text></svg>`;
  };
  c.render = () => renderer.render(scene, camera);
  c.resize = (w, h) => { camera.aspect = w / h; camera.fov = w < h ? 66 : 52; camera.updateProjectionMatrix(); };

  // Touch: hold either half of the screen; the Climb button; keys.
  const pointers = new Map();
  const zones = () => { input.left = 0; input.right = 0; for (const x of pointers.values()) { if (x < innerWidth / 2) input.left = 1; else input.right = 1; } };
  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (e) => { if (c.status !== 'flying') return; pointers.set(e.pointerId, e.clientX); zones(); });
  canvas.addEventListener('pointermove', (e) => { if (pointers.has(e.pointerId)) { pointers.set(e.pointerId, e.clientX); zones(); } });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) canvas.addEventListener(ev, (e) => { pointers.delete(e.pointerId); zones(); });
  for (const [id, key] of [['cBrake', 'climbBtn'], ['cDown', 'downBtn']]) {
    const btn = $(id);
    btn.addEventListener('pointerdown', (e) => { if (c.status === 'off') return; e.preventDefault(); input[key] = true; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, () => { input[key] = false; });
  }
  const KEYS = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', ' ': 'climb', arrowup: 'climb', w: 'climb', arrowdown: 'down', s: 'down' };
  addEventListener('keydown', (e) => { const k = KEYS[e.key.toLowerCase()]; if (k && c.status !== 'off') { input.keys[k] = true; e.preventDefault(); } });
  addEventListener('keyup', (e) => { const k = KEYS[e.key.toLowerCase()]; if (k) input.keys[k] = false; });
  addEventListener('blur', () => { input.keys = { left: false, right: false, climb: false, down: false }; input.climbBtn = input.downBtn = false; pointers.clear(); zones(); });
  document.addEventListener('click', (e) => { const b = e.target.closest('button[data-heli]'); if (b) c.action(b.dataset.heli); });
  c.input = input; c.toast = toast; c.me = me; c.him = him; c.camera = camera; c.CRUISE = CRUISE;
  return c;
}
