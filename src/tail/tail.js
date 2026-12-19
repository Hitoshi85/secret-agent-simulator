// The Night Tail on screen: a standalone mission in San Gimignano at night. A courier crosses town on
// foot by a different route every play; follow him without being noticed and see which door he goes
// into. Tap to walk (double-tap to run), drag to look. He stops to look back now and then (a warning
// shows first): get out of his sight round a corner, press against a wall, slip into a dark doorway
// or behind a cart, or crouch low and walk on bent knees. Heat rises while he sees you (worse in lamplight and up close) and when
// you tail too close; at full Heat he bolts and you get a short sprint to catch sight of him again.
// Lose sight of him for 10 s and he is gone. Its own scene and camera; the rules are in rules.js.
import * as THREE from 'three';
import { buildTown } from './town.js';
import { makeFigure, randomLook, setPose, crouchFrames, PEOPLE_MATERIAL } from '../people/figure.js';
import { AGENT_LOOK } from '../agent.js';
import { BOUNDS, EDGES, PIAZZAS, WELL, SPOTS, NAMES, cellAt, walkable, findPath, lightAt, wallNear, SHADOW, tuneFor, makeRoute, newVillain, stepVillain, looking, exposure, heatStep, youSee, sightStep, sampleRoute } from './rules.js';

const $ = (id) => document.getElementById(id);
export const SPEED = { walk: 3.0, run: 5.6, crouch: 1.5, sprint: 6.4 };
const v3 = new THREE.Vector3(), ex = {}, r1 = {};
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function makeTail({ renderer, toast, variant, onDone, onSting }) {
  const tune = tuneFor(variant);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#070a12', 30, 190);
  const town = buildTown(); scene.add(town);
  scene.add(new THREE.HemisphereLight('#9aaad6', '#2a2018', 2.2));
  const moonLight = new THREE.DirectionalLight('#9db4e6', 0.6); moonLight.position.set(-0.5, 0.8, -0.6); scene.add(moonLight);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 1200);

  // You and him: each with its own copy of the people material, tinted by the light where they stand.
  const fig = (look) => { const m = makeFigure(look); m.material = PEOPLE_MATERIAL.clone(); m.castShadow = false; m.rotation.order = 'YXZ'; const g = new THREE.Group(); g.add(m); scene.add(g); return { g, m }; };
  const me = fig(AGENT_LOOK), meCrouch = crouchFrames(AGENT_LOOK);
  const him = fig(randomLook({ top: '#2a2420', bottom: '#1d1a18', coat: true, hat: '#151312', skirt: false, longHair: false, hair: '#1a1410', skin: '#c99a78', bag: '#3a2614', scale: 1.02 }));
  // A gold ring on the hiding place you are near, and the tap marker.
  const ringM = new THREE.MeshBasicMaterial({ color: '#f2c14e', transparent: true, opacity: 0.9, depthWrite: false, fog: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 28), ringM); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.visible = false; scene.add(ring);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.47, 24), new THREE.MeshBasicMaterial({ color: '#7fc8ff', transparent: true, opacity: 0, depthWrite: false, fog: false }));
  marker.rotation.x = -Math.PI / 2; marker.position.y = 0.05; scene.add(marker);

  const cam = { yaw: 0, pitch: -0.12, lastDrag: -1e9, actual: 6 };
  const c = { status: 'off', tune, variant: variant || 'normal', route: null, villain: null, p: null, heat: 0, sight: null, total: 0, clock: 0, sprint: 0, ex, spot: null, stats: null, seed: 0, me: me.g, him: him.g, camera, cam };
  const input = { keys: { crouch: false, hide: false } };

  function load() {
    c.route = makeRoute(tune);
    c.villain = newVillain(c.route, tune);
    const r = sampleRoute(c.route, 0, r1);
    c.p = { x: r.x, z: r.z, heading: Math.atan2(r.tx, r.tz), path: null, stance: 'walk', crouch: false, spot: null, walking: false, running: false, walked: 0, phase: 0, speedScale: 1 };
    c.heat = 0; c.sight = { value: 1, visible: true, wasVisible: true, losses: 0 }; c.total = 0; c.sprint = 0; c.sawDoor = false; c.why = '';
    c.stats = { maxHeat: 0, closest: 1e9, bolts: 0, hides: 0, looks: 0, seenLooks: 0 };
    cam.yaw = c.p.heading; cam.pitch = -0.12; cam.lastDrag = -1e9;
    $('locName').textContent = 'San Gimignano'; $('locSub').textContent = 'Night tail · 23:40';
    place(0); fitCam(0, true);
  }

  // ---- Moving ----
  function stand() { c.p.stance = c.p.crouch ? 'crouch' : 'walk'; c.p.spot = null; }
  c.walkTo = (x, z, run = false) => {
    if (c.status !== 'tailing') return false;
    const path = findPath(c.p.x, c.p.z, x, z);
    if (!path) { toast('You can’t get there from here'); return false; }
    if (c.p.stance === 'hidden' || c.p.stance === 'wall') { if (c.p.stance === 'hidden') { const s = c.p.spot; c.p.x = s.hx + s.fx * 0.6; c.p.z = s.hz + s.fz * 0.6; } stand(); }
    if (run) c.p.crouch = false;
    c.p.path = path; c.p.running = run || c.villain.state === 'bolt';
    const end = path[path.length - 1]; marker.position.set(end[0], 0.05, end[1]); marker.material.opacity = 1;
    $('hint').classList.add('done');
    return true;
  };
  c.crouch = () => {
    if (c.status !== 'tailing') return false;
    c.p.crouch = !c.p.crouch; if (c.p.crouch) c.p.running = false;
    if (c.p.stance === 'walk' || c.p.stance === 'crouch' || c.p.stance === 'run') c.p.stance = c.p.crouch ? 'crouch' : 'walk';
    return c.p.crouch;
  };
  // Hide: into the hiding place you are near, else flat against a wall; again to step out.
  c.hide = () => {
    if (c.status !== 'tailing') return false;
    const p = c.p;
    if (p.stance === 'hidden' || p.stance === 'wall') { if (p.stance === 'hidden') { p.x = p.spot.hx + p.spot.fx * 0.6; p.z = p.spot.hz + p.spot.fz * 0.6; } stand(); return 'out'; }
    const s = nearSpot();
    if (s) { p.path = null; p.stance = 'hidden'; p.spot = s; p.x = s.hx; p.z = s.hz; p.heading = Math.atan2(s.fx, s.fz); c.stats.hides++; return s.kind; }
    const w = wallNear(p.x, p.z);
    if (w) { p.path = null; p.stance = 'wall'; p.heading = Math.atan2(-w[0], -w[1]); c.stats.hides++; return 'wall'; }
    toast('Nothing to hide behind here: find a doorway, a cart or a wall');
    return false;
  };
  function nearSpot() {
    let best = null, bd = 2.4;
    for (const s of SPOTS) { const d = Math.hypot(s.hx - c.p.x, s.hz - c.p.z); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  c.nearSpot = nearSpot;

  function moveP(dt, k) {
    const p = c.p, bolt = c.villain.state === 'bolt';
    let dir = null;
    if (k && (k.forward || k.right)) { const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw); dir = [fx * k.forward - fz * k.right, fz * k.forward + fx * k.right]; }
    if (dir && (p.stance === 'hidden' || p.stance === 'wall')) { if (p.stance === 'hidden') { p.x = p.spot.hx + p.spot.fx * 0.6; p.z = p.spot.hz + p.spot.fz * 0.6; } stand(); }
    if (dir) { p.path = null; p.running = !!k.run || bolt; if (p.running) p.crouch = false; }
    const speed = p.crouch ? SPEED.crouch : p.running ? (bolt ? SPEED.sprint : SPEED.run) : SPEED.walk;
    let moved = 0;
    if (dir) {
      const l = Math.hypot(dir[0], dir[1]), sx = dir[0] / l * speed * dt, sz = dir[1] / l * speed * dt;
      for (const [nx, nz] of [[p.x + sx, p.z + sz], [p.x + sx, p.z], [p.x, p.z + sz]]) if (walkable(nx, nz)) { moved = Math.hypot(nx - p.x, nz - p.z); p.x = nx; p.z = nz; break; }
      p.heading = Math.atan2(dir[0], dir[1]);
    } else if (p.path) {
      let budget = speed * dt;
      while (budget > 0 && p.path.length) {
        const [tx, tz] = p.path[0], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
        if (d < 1e-3) { p.path.shift(); continue; }
        const s = Math.min(d, budget); p.x += dx / d * s; p.z += dz / d * s; budget -= s; moved += s; p.heading = Math.atan2(dx, dz);
        if (s >= d) p.path.shift();
      }
      if (!p.path.length) p.path = null;
    }
    p.walking = moved > 0; if (!p.walking && !p.path) p.running = false;
    if (p.stance !== 'hidden' && p.stance !== 'wall') p.stance = p.crouch ? 'crouch' : p.running && p.walking ? 'run' : 'walk';
    p.walked += moved; p.phase += moved / (p.crouch ? 1.0 : p.running ? 2.6 : 1.6); // a crouched step is short: about 0.5 m
  }

  // ---- Drawing ----
  const tint = (m, L, k = 1) => { const w = Math.max(0, L - 0.06) * 2.2; m.material.color.setRGB((0.55 + w) * k, (0.58 + w * 0.7) * k, (0.72 + w * 0.36) * k); };
  function place() {
    const p = c.p, v = c.villain;
    me.g.position.set(p.x, 0, p.z); me.m.rotation.y = Math.atan2(-Math.sin(p.heading), -Math.cos(p.heading));
    const crouch = p.stance === 'crouch', hid = p.stance === 'hidden', wall = p.stance === 'wall';
    me.m.scale.set(1, hid || wall ? 0.8 : 1, 1);
    setPose(me.m, p.walking ? p.phase : 0.25, crouch ? meCrouch : null);
    tint(me.m, lightAt(p.x, p.z), hid ? 0.45 : 1);
    him.g.position.set(v.x, 0, v.z); him.g.visible = v.state !== 'gone';
    him.m.rotation.y = Math.atan2(-Math.sin(v.face), -Math.cos(v.face));
    setPose(him.m, v.state === 'walk' || v.state === 'bolt' || v.state === 'cue' ? v.phase : 0.25);
    tint(him.m, lightAt(v.x, v.z));
    const s = c.status === 'tailing' && p.stance !== 'hidden' ? nearSpot() : null;
    ring.visible = !!s; if (s) { ring.position.set(s.hx, 0.05, s.hz); ringM.opacity = 0.6 + 0.3 * Math.sin(c.clock * 6); }
    c.spot = s;
  }
  function fitCam(dt, snap) {
    const p = c.p;
    // Walking: swing round behind you. Standing still or hiding: turn to watch him.
    if (p.walking || p.path) { p.still = 0; if (c.clock - cam.lastDrag > 2.5) cam.yaw += angDiff(p.heading, cam.yaw) * Math.min(1, dt * 1.5); }
    else if ((p.still = (p.still || 0) + dt) > 0.6 && c.clock - cam.lastDrag > 2.5 && c.sight.visible && c.villain.state !== 'gone') cam.yaw += angDiff(Math.atan2(c.villain.x - p.x, c.villain.z - p.z), cam.yaw) * Math.min(1, dt * 2);
    const bx = -Math.sin(cam.yaw), bz = -Math.cos(cam.yaw), want = p.crouch ? 4.6 : 6;
    let d = 1.2; while (d < want && cellAt(p.x + bx * (d + 0.4), p.z + bz * (d + 0.4)) !== 0) d += 0.25;
    cam.actual = snap ? d : cam.actual + (d - cam.actual) * Math.min(1, dt * (d < cam.actual ? 14 : 3));
    const h = p.crouch ? 2.2 : 2.9;
    camera.position.set(p.x + bx * cam.actual, h, p.z + bz * cam.actual);
    camera.lookAt(camera.position.x - bx * 20, h + Math.tan(cam.pitch) * 20 + 1.2, camera.position.z - bz * 20);
    town.userData.sky.position.copy(camera.position);
  }

  // ---- HUD ----
  function tag(w, h) {
    const t = $('tTag'), v = c.villain;
    if (v.state === 'gone' || c.status !== 'tailing') { t.hidden = true; return; }
    t.hidden = false; v3.set(v.x, 2.3, v.z).project(camera);
    const on = v3.z < 1 && Math.abs(v3.x) < 0.95 && v3.y < 0.95 && v3.y > -0.9;
    const d = Math.round(Math.hypot(v.x - c.p.x, v.z - c.p.z));
    const what = v.state === 'cue' ? '⚠ ' : v.state === 'look' ? '👁 ' : v.state === 'bolt' ? '» ' : '';
    t.textContent = `${on ? '' : v3.z >= 1 ? '▼ ' : v3.x < -0.95 ? '◀ ' : v3.x > 0.95 ? '▶ ' : '▲ '}${what}${d} m`;
    const x = Math.max(44, Math.min(w - 44, (v3.x + 1) / 2 * w)), y = Math.max(150, Math.min(h * 0.7, (1 - v3.y) / 2 * h));
    t.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    t.classList.toggle('edge', !on); t.classList.toggle('warn', v.state === 'cue' || v.state === 'look' || v.state === 'bolt');
  }
  function hud(w, h) {
    tag(w, h);
    const s = c.sight, v = c.villain, p = c.p;
    $('cSightBar').style.width = `${(s.value * 100).toFixed(1)}%`;
    $('cSight').classList.toggle('alarm', !s.visible);
    $('cSightL').textContent = s.visible ? 'IN SIGHT' : 'LOST';
    $('cSightN').textContent = s.visible ? `${Math.round(c.villain.s - c.route.start)}/${Math.round(c.route.len - c.route.start)} m` : `${Math.ceil(s.value * tune.lost)} s`;
    $('tHeatBar').style.width = `${Math.max(3, c.heat).toFixed(1)}%`;
    $('tHeatL').textContent = c.heat >= 99.9 ? 'BLOWN' : c.heat >= 65 ? 'ALARMED' : c.heat >= 30 ? 'SUSPICIOUS' : 'UNNOTICED';
    $('tHeat').classList.toggle('hot', c.heat >= 65);
    const L = lightAt(p.x, p.z);
    $('tStance').textContent = p.stance === 'hidden' ? (p.spot.kind === 'door' ? 'HIDDEN · DOORWAY' : 'HIDDEN · BEHIND CART') : p.stance === 'wall' ? 'FLAT AGAINST THE WALL' : `${L < SHADOW ? 'IN SHADOW' : 'IN LAMPLIGHT'}${p.crouch ? ' · CROUCHING' : p.stance === 'run' ? ' · RUNNING' : ''}`;
    $('tStance').className = `tstance ${p.stance === 'hidden' || p.stance === 'wall' ? 'hid' : L < SHADOW ? 'dark' : 'lit'}`;
    const hb = $('tHide'); hb.textContent = p.stance === 'hidden' || p.stance === 'wall' ? 'Step out' : 'Hide'; hb.classList.toggle('on', !!c.spot || p.stance === 'hidden' || p.stance === 'wall');
    $('tCrouch').classList.toggle('on', p.crouch);
    const pill = $('tPill');
    let msg = null, cls = 'cpill red';
    if (v.state === 'bolt') msg = `He’s running! Catch sight of him · ${Math.ceil(c.sprint)} s`;
    else if (!s.visible) msg = `Out of sight · ${Math.ceil(s.value * tune.lost)} s`;
    else if (ex.seen > 0) msg = 'He can see you! Hide';
    else if (ex.close > 0) msg = ex.why === 'run' ? 'He can hear you running' : 'Too close!';
    else if (v.state === 'cue') { msg = '⚠ He’s about to look back'; cls = 'cpill air'; }
    else if (v.state === 'look') { msg = 'He’s looking back. Stay hidden'; cls = 'cpill air'; }
    pill.hidden = !msg; if (msg) { pill.textContent = msg; pill.className = cls; }
    const left = Math.max(0, c.route.len - v.s) / tune.speed;
    $('locSub').textContent = `Night tail · ${Math.ceil(left)} s to his door`;
  }

  // ---- Cards ----
  function card(html) { $('chaseBody').innerHTML = html; $('chaseCard').hidden = !html; $('tail').classList.toggle('carded', !!html); }
  const QUIT = '<button type="button" class="close" data-tail="quit">Back to the title</button>';
  c.start = () => {
    document.body.classList.add('tailing'); $('tail').hidden = false; $('hint').classList.remove('done');
    $('hint').textContent = 'Tap to walk · double-tap to run · drag to look';
    load(); c.status = 'card';
    card(`<div class="gadget"><p class="kicker">Mission · Night tail · Handler</p><p class="msg">San Gimignano, twenty to midnight. The courier who brought the crate out of Florence is crossing town on foot to hand something over.</p>
      <p class="msg">Follow him and see <b>which door he goes into</b>. If he spots you, he runs and the contact is gone.</p>
      <p class="small">Tap the street to walk, double-tap to run. When he stops to look back (⚠ warns you first), get out of his sight: round a corner, into a dark doorway or behind a cart (Hide), flat against a wall, or Crouch and creep on. Lamplight gives you away, shadows hide you, and tailing too close makes him nervous.</p>
      <button type="button" data-tail="go">Start the tail</button>${QUIT}</div>`);
  };
  c.action = (a) => {
    if (a === 'go') { card(''); c.status = 'tailing'; return true; }
    if (a === 'retry') { load(); c.action('go'); return true; }
    if (a === 'quit') { c.stop(); onDone(); return true; }
    if (a === 'crouch') return c.crouch();
    if (a === 'hide') return c.hide();
    return false;
  };
  c.stop = () => {
    c.status = 'off'; card(''); $('tail').hidden = true; document.body.classList.remove('tailing');
    $('locName').textContent = 'Piazza della Signoria'; $('locSub').textContent = 'Firenze · 17:40';
  };
  const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
  function end(won, why) {
    c.status = won ? 'won' : 'lost'; c.why = why; $('tPill').hidden = true; $('tTag').hidden = true;
    const S = c.stats, rows = `<p class="stat"><span>Time on his tail</span><b>${mmss(c.total)}</b></p><p class="stat"><span>Highest Heat</span><b>${Math.round(S.maxHeat)}%</b></p>
      <p class="stat"><span>Times he looked back</span><b>${S.looks}</b></p><p class="stat"><span>Times he bolted</span><b>${S.bolts}</b></p>`;
    if (won) card(`<p class="kicker">Mission · Night tail</p><div class="stamp ok">UNSEEN</div><h2>A door on ${doorName()}</h2>
      <p>He knocks twice and the door opens a hand's width. Before it shuts you see a parcel change hands, sealed with a disc of black wax stamped with nothing at all.</p>${rows}
      <button type="button" data-tail="retry">Follow another route</button>${QUIT}`);
    else card(`<p class="kicker">Mission · Night tail</p><h2>${{ blown: 'He shook you off', sight: 'You lost him', door: 'You missed his door' }[why]}</h2>
      <p>${{ blown: 'He ran when he knew he was followed, and the lanes swallowed him. The contact will not come now.', sight: 'He turned a corner and was gone into the dark lanes.', door: 'He went in somewhere along that street, but you didn’t see which door.' }[why]}</p>${rows}
      <button type="button" data-tail="retry">Try again</button>${QUIT}`);
  }
  function doorName() { // the street or piazza of his last junction
    const k = c.route.nodes[c.route.nodes.length - 1];
    return k[0] === 'c' ? 'Piazza della Cisterna' : k[0] === 'd' ? 'Piazza del Duomo' : NAMES[k[0]];
  }

  // ---- The loop ----
  c.step = (dt, w, h, keys) => {
    c.clock += dt;
    if (c.status !== 'tailing') { place(); fitCam(dt); return; }
    c.total += dt;
    if (keys && keys.turn) { cam.yaw += keys.turn * dt * 1.8; cam.lastDrag = c.clock; }
    moveP(dt, keys);
    const v = c.villain, was = v.state, looks = v.looks;
    stepVillain(v, c.route, dt, tune);
    if (v.looks > looks) c.stats.looks++;
    exposure(v, c.p, tune, ex);
    const before = c.heat;
    if (v.state !== 'bolt') c.heat = heatStep(c.heat, ex, dt, tune);
    c.stats.maxHeat = Math.max(c.stats.maxHeat, c.heat);
    if (before < 50 && c.heat >= 50 && onSting) onSting();
    const sees = youSee(v, c.p);
    c.stats.closest = Math.min(c.stats.closest, ex.d);
    if (v.state === 'door' && sees) c.sawDoor = true;
    // Heat full: he bolts, and you get a short sprint to catch sight of him again.
    if (c.heat >= 100 && v.state !== 'bolt' && v.state !== 'door' && v.state !== 'gone') {
      v.state = 'bolt'; v.t = 0; c.sprint = tune.sprint; c.stats.bolts++; c.p.crouch = false; if (c.p.stance !== 'walk') stand(); c.p.running = true;
      if (onSting) onSting(); if (navigator.vibrate) navigator.vibrate(120);
    }
    if (v.state === 'bolt') {
      c.sprint -= dt;
      if (sees && ex.d < tune.regain && c.sprint < tune.sprint - 3) { v.state = 'walk'; v.t = 0; v.nextLook = tune.look[0]; c.heat = 55; toast('He thinks he lost you. Hang back'); }
      else if (c.sprint <= 0) return end(false, 'blown');
    }
    if (was === 'bolt' && v.state === 'gone') return end(false, 'blown');
    if (v.state === 'gone') return end(c.sawDoor, 'door');
    // While he stands still looking back he isn't getting away: the meter only drains while he moves.
    if (sightStep(c.sight, sees || v.state === 'door' && c.sawDoor, v.state === 'cue' || v.state === 'look' ? 0 : dt, tune)) return end(false, 'sight');
    place(); fitCam(dt);
    if (!c.p.path) marker.material.opacity = Math.max(0, marker.material.opacity - dt * 2);
    hud(w, h);
  };
  c.render = () => renderer.render(scene, camera);
  c.resize = (w, h) => { camera.aspect = w / h; camera.fov = w < h ? 68 : 54; camera.setViewOffset(w, h, 0, h * (w < h ? 0.08 : 0.12), w, h); camera.updateProjectionMatrix(); };

  // Tap: walk where the street was tapped. Drag: look around.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  c.tap = (px, py, run) => {
    if (c.status !== 'tailing') return false;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return false;
    return c.walkTo(hit.x, hit.z, run);
  };
  c.drag = (dx, dy) => { cam.yaw -= dx * 0.006; cam.pitch = Math.max(-0.45, Math.min(0.5, cam.pitch + dy * 0.004)); cam.lastDrag = c.clock; };

  // Pausing shows the town from above: the streets, you and him (not where he is going).
  c.pauseMap = (on) => {
    const m = $('pausedMap'); if (!on) { m.innerHTML = ''; return; }
    const S = 0.95, X = (x) => ((x - BOUNDS.x0) * S + 8).toFixed(1), Z = (z) => ((z - BOUNDS.z0) * S + 6).toFixed(1);
    const streets = EDGES.filter((e) => e.w).map((e) => `<line x1="${X(e.A[0])}" y1="${Z(e.A[1])}" x2="${X(e.B[0])}" y2="${Z(e.B[1])}" stroke-width="${(e.w * S).toFixed(1)}"/>`).join('');
    const pz = PIAZZAS.map(({ r }) => `<rect x="${X(r[0])}" y="${Z(r[1])}" width="${((r[2] - r[0]) * S).toFixed(1)}" height="${((r[3] - r[1]) * S).toFixed(1)}" fill="#4a4030"/>`).join('');
    const dot = (x, z, col) => `<circle cx="${X(x)}" cy="${Z(z)}" r="5" fill="${col}" stroke="#fff" stroke-width="1.5"/>`;
    m.innerHTML = `<svg viewBox="0 0 202 272" class="routemap" aria-label="Map of San Gimignano"><rect width="202" height="272" rx="12" fill="#0d1018"/>
      <g stroke="#4a4030" stroke-linecap="round">${streets}</g>${pz}<circle cx="${X(WELL.x)}" cy="${Z(WELL.z)}" r="2.5" fill="#c4b08c"/>
      ${c.villain.state !== 'gone' ? dot(c.villain.x, c.villain.z, '#16181b') : ''}${dot(c.p.x, c.p.z, '#2f6fd0')}
      <g font-family="Georgia,serif" font-size="10" fill="#e9dcbf"><text x="${+X(18) + 2}" y="${Z(18)}">Cisterna</text><text x="${X(-62)}" y="${Z(-50)}">Duomo</text></g></svg>`;
  };

  // Buttons and keys: Crouch (C), Hide (Space or H).
  $('tCrouch').addEventListener('click', () => c.crouch());
  $('tHide').addEventListener('click', () => c.hide());
  addEventListener('keydown', (e) => {
    if (c.status !== 'tailing' || e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'c') c.crouch(); else if (k === ' ' || k === 'h') c.hide();
  });
  document.addEventListener('click', (e) => { const b = e.target.closest('button[data-tail]'); if (b) c.action(b.dataset.tail); });
  c.halt = () => { if (c.p) c.p.path = null; };
  c.input = input; c.SPOTS = SPOTS; c.lightAt = lightAt; c.walkable = walkable; c.findPath = findPath; c.looking = () => looking(c.villain); c.sampleRoute = sampleRoute;
  return c;
}
