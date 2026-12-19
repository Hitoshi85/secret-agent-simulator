// The Maui mission on screen: its own sunny scene and camera, and the chase HUD reused. Fly the
// transport to the marked drop zone (hold either side to bank, Climb or Descend to jump height) and press Jump; a short cutscene runs
// down the cargo hold and off the ramp; then freefall: steer, hold Dive to fall and move faster, and
// press Pull inside the green band of the altimeter. Too early or too late is a short fail card and
// a retry of the freefall alone. Under the canopy, steer and hold Brake onto the contact's
// speedboat deck (she holds about 700 m down-coast in freefall and trails orange smoke; coaching lines say
// which way to turn, when you're high or low and when to brake); a splash anywhere else retries the canopy. Then she hands over the wheel: run the
// boat up the coast to the dock before the clock runs out (a late run, or a third hit on the rocks or the pier, retries just the boat).
import * as THREE from 'three';
import { makeFigure, setPose } from '../people/figure.js';
import { buildIsland, SUN } from './island.js';
import { makePlane, makeHold, makeDiver, makeBoat, makeCanopy } from './craft.js';
import { newCanopy, glide, CANOPY, CANOPY_VARIANTS } from './canopy.js';
import { newRun, sail, toDock, dockEnd, ROCKS, RUN, RUN_VARIANTS } from './boat.js';
import { newPlane, flyPlane, zoneBearing, newDiver, fall, pull, band, boatAt, boatLead, jumpHeight, height, coastX, DZ, JUMP, TUNE, DROP_VARIANTS, KMH } from './drop.js';

const $ = (id) => document.getElementById(id);
const v3 = new THREE.Vector3(), look = new THREE.Vector3(), aim = new THREE.Vector3();
export const CUTSCENE = 10;
const PLANE_MAX = 3000; // the altimeter's scale in freefall // seconds from the green light to clear of the ramp

export function makeMaui({ renderer, onDone, toast, variant }) {
  const tune = { ...TUNE, ...DROP_VARIANTS[variant] }, ctune = { ...CANOPY, ...CANOPY_VARIANTS[variant] }, rtune = { ...RUN, ...RUN_VARIANTS[variant] };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.3, 20000);
  const { sky, sun, sunAt, zone } = buildIsland(scene);
  const plane = makePlane(), hold = makeHold(), diver = makeDiver(), boat = makeBoat();
  const runner = makeFigure({ skin: '#c99a78', hair: '#1a1a1a', top: '#1f2a33', bottom: '#1f2a33', shoe: '#111111', suit: true, scale: 1, skirt: false, coat: false, longHair: false, bag: null });
  runner.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.2), new THREE.MeshStandardMaterial({ color: '#2d3a26' })));
  runner.children[0].position.set(0, 1.25, 0.16);
  const rig = new THREE.Group(); rig.add(hold, runner); rig.visible = false;
  const chute = makeCanopy(), hanger = makeFigure({ skin: '#c99a78', hair: '#1a1a1a', top: '#1f2a33', bottom: '#1f2a33', shoe: '#111111', suit: true, scale: 1, skirt: false, coat: false, longHair: false, bag: null });
  hanger.position.y = -1.7; chute.add(hanger);
  const suitLook = { skin: '#c99a78', hair: '#1a1a1a', top: '#1f2a33', bottom: '#1f2a33', shoe: '#111111', suit: true, scale: 1, skirt: false, coat: false, longHair: false, bag: null };
  const helm = makeFigure(suitLook), friend = makeFigure({ ...suitLook, skin: '#8d5a3c', hair: '#2a1d16', top: '#e8e2d4', bottom: '#2e4a7a', suit: false, longHair: true, scale: 0.95 });
  helm.position.set(0, 1.1, 0.9); friend.position.set(0, 1.1, 0.3); boat.add(helm, friend); helm.visible = false; chute.rotation.order = 'YXZ'; chute.visible = false;
  diver.rotation.order = 'YXZ';
  scene.add(plane, rig, diver, boat, chute);
  // Orange smoke trailing from her deck, so you can find her from the sky: a few soft puffs that
  // rise, swell and drift astern, on one shared material.
  const puffTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,120,20,1)'); gr.addColorStop(0.55, 'rgba(255,100,20,0.85)'); gr.addColorStop(1, 'rgba(255,90,20,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const puffMat = new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 1, fog: false });
  const smoke = new THREE.Group(), PUFFS = 12;
  for (let i = 0; i < PUFFS; i++) smoke.add(new THREE.Sprite(puffMat));
  smoke.visible = false; scene.add(smoke);
  function placeSmoke(x, z) {
    smoke.position.set(x, 0, z);
    for (let i = 0; i < PUFFS; i++) {
      const a = (c.clock * 0.25 + i / PUFFS) % 1, p = smoke.children[i];
      p.position.set(Math.sin(i * 2.4) * 4 * a, 4 + a * 150, 8 + a * 70); p.scale.setScalar(14 + a * 60);
    }
  }

  const c = { status: 'off', stage: 'plane', plane: null, diver: null, boat: {}, jump: null, clock: 0, total: 0, scene: 0, steer: 0, wheel: 0, dive: false, tune, variant: variant || 'normal', fails: 0 };
  const input = { left: 0, right: 0, keys: { left: false, right: false, dive: false, climb: false, down: false }, diveBtn: false, downBtn: false };

  function placePlane() {
    const p = c.plane; plane.position.set(p.x, p.y, p.z); plane.rotation.set(0, -p.heading, -p.bank);
  }
  function loadPlane() { zone.visible = true; smoke.visible = false; chute.visible = false; helm.visible = false; friend.position.set(0, 1.1, 0.3); $('chase').classList.remove('cut'); $('locName').textContent = 'Over Maui'; c.plane = newPlane(); c.stage = 'plane'; plane.visible = true; diver.visible = false; rig.visible = false; placePlane(); fitCam(true); }
  function loadFall() {
    zone.visible = false; smoke.visible = true; $('chase').classList.remove('cut'); $('locName').textContent = 'Above Maui';
    c.diver = newDiver(c.jump); c.stage = 'fall'; c.fallT = 0; diver.visible = true; rig.visible = false; chute.visible = false;
    c.plane = { ...c.jump }; plane.visible = true; placeFall(); fitCam(true);
  }
  function placeFall() {
    const k = c.diver; diver.position.set(k.x, k.y, k.z);
    diver.rotation.set(k.dive ? -0.5 : 0, -k.heading, -c.wheel * 0.35);
    c.boatZ0 = boatLead(k.x, k.z, k.y, c.fallT, ctune.sink, ctune.fwd); // she holds about 700 m down-coast of you until the canopy opens
    boatAt(c.fallT, c.boat, c.boatZ0); boat.position.set(c.boat.x, 0, c.boat.z); boat.rotation.y = 0; placeSmoke(c.boat.x, c.boat.z);
  }

  function loadCanopy() {
    smoke.visible = true; c.canopyAt = c.clock; c.canopy = newCanopy(c.open, c.open.t, c.open.z0); c.stage = 'canopy'; diver.visible = false; plane.visible = false; chute.visible = true;
    $('locName').textContent = 'Maui coast'; placeCanopy(); fitCam(true);
  }
  function loadBoat() {
    smoke.visible = false;
    c.run = newRun(c.boat.x, c.boat.z, c.canopy.t, rtune); c.stage = 'boat'; chute.visible = false; helm.visible = true; friend.position.set(0.7, 1.1, 2.6);
    $('locName').textContent = 'Remote dock'; placeBoat(); fitCam(true);
  }
  function placeBoat() {
    const b = c.run; boat.position.set(b.x, b.bump > 0 ? Math.sin(b.bump * 30) * 0.15 : Math.sin(c.clock * 3) * 0.05, b.z);
    boat.rotation.set(Math.min(0.12, b.v / 200), -b.heading, -b.steer * 0.12);
  }
  function placeCanopy() {
    const k = c.canopy; chute.position.set(k.x, k.y + 1.7, k.z); chute.rotation.set(k.brake ? 0.15 : -0.1, -k.heading, -k.turnRate * 0.5);
    setPose(hanger, 0.25); boat.position.set(c.boat.x, 0, c.boat.z); placeSmoke(c.boat.x, c.boat.z);
  }
  function fitCam(snap) {
    let target;
    if (c.stage === 'plane') {
      const p = c.plane, fx = Math.sin(p.heading), fz = -Math.cos(p.heading);
      // Looks further down as the ring comes close, so it stays on screen under the nose.
      const near = Math.min(1, Math.max(0, (1600 - p.dz) / 1400)); // 0 far out, 1 over the ring: the camera rises over the tail
      v3.set(p.x - fx * (62 - near * 20), p.y + 18 + near * 50, p.z - fz * (62 - near * 20)); target = look.set(p.x + fx * 400, p.y - 170 - near * 560, p.z + fz * 400);
    } else if (c.stage === 'hold') {
      v3.set(0.3, 0.3, 6.5); rig.localToWorld(v3); target = look.set(0, -0.8, -14); rig.localToWorld(look);
    } else if (c.stage === 'boat') {
      const b = c.run, fx = Math.sin(b.heading), fz = -Math.cos(b.heading);
      v3.set(b.x - fx * 20, 7, b.z - fz * 20); target = aim.set(b.x + fx * 80, 0, b.z + fz * 80);
    } else if (c.stage === 'canopy') {
      const k = c.canopy, fx = Math.sin(k.heading), fz = -Math.cos(k.heading), low = Math.max(0, Math.min(1, (60 - k.y) / 60));
      v3.set(k.x - fx * (20 - low * 6), k.y + 12 - low * 5, k.z - fz * (20 - low * 6)); target = look.set(k.x + fx * (60 - low * 30), k.y - 40 + low * 25, k.z + fz * (60 - low * 30));
    } else {
      const k = c.diver, fx = Math.sin(k.heading), fz = -Math.cos(k.heading);
      v3.set(k.x - fx * 6, k.y + 7.5, k.z - fz * 6); target = look.set(k.x + fx * 22, k.y - 40, k.z + fz * 22);
    }
    if (snap || c.stage === 'hold') camera.position.copy(v3); else camera.position.lerp(v3, 0.2);
    camera.lookAt(target); camera.updateMatrixWorld(); sky.position.copy(camera.position); sunAt(camera.position);
    const f = c.stage === 'plane' ? plane.position : c.stage === 'hold' ? camera.position : c.stage === 'canopy' ? chute.position : c.stage === 'boat' ? boat.position : diver.position;
    sun.target.position.copy(f); sun.position.copy(f).addScaledVector(SUN, 600);
  }

  // The gold distance tag over the drop zone (plane) or the boat (freefall).
  function tag(w, h, x, y, z, text) {
    const t = $('cTag'); v3.set(x, y, z).project(camera);
    const on = v3.z < 1 && Math.abs(v3.x) < 0.95 && v3.y < 0.95 && v3.y > -0.9;
    t.textContent = `${on ? '' : v3.z >= 1 || v3.y <= -0.9 ? '▼ ' : v3.y >= 0.95 ? '▲ ' : v3.x < 0 ? '◀ ' : '▶ '}${text}`;
    const half = Math.max(44, t.offsetWidth / 2 + 8), px = (v3.x + 1) / 2 * w, sx = Math.max(half, Math.min(w - half, v3.z >= 1 ? w - px : px)), sy = Math.max(180, Math.min(h * (on ? 0.86 : 0.7), (1 - v3.y) / 2 * h));
    t.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
    t.classList.toggle('edge', !on);
  }
  const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
  function pill(cls, text) { const p = $('cPill'); p.hidden = !text; if (text) { p.className = `cpill ${cls}`; p.textContent = text; } }
  function hud(w, h) {
    $('chase').querySelector('.steer.l').classList.toggle('on', c.steer < 0);
    $('chase').querySelector('.steer.r').classList.toggle('on', c.steer > 0);
    $('cWheel').lastChild.style.left = `calc(${(50 + c.wheel * 36).toFixed(1)}% - 9px)`;
    if (c.stage === 'plane') {
      const p = c.plane, b = zoneBearing(p);
      $('cSightL').textContent = 'DROP ZONE'; $('cSightN').textContent = km(p.dz);
      $('cSightBar').style.width = `${Math.max(4, 100 - p.dz / 25).toFixed(1)}%`;
      $('locSub').textContent = p.inZone ? 'Over the drop zone · jump now' : `Drop run · ${km(p.dz)} to the drop zone`;
      $('cAlt').textContent = `ALT ${Math.round(p.y).toLocaleString('en-US')} m ${c.lift > 0 ? '▲' : c.lift < 0 ? '▼' : ''} · ${Math.round(p.v * KMH)} km/h`;
      $('mJump').classList.toggle('ready', p.inZone);
      $('cBrake').classList.toggle('on', c.lift > 0); $('cDown').classList.toggle('on', c.lift < 0);
      tag(w, h, DZ.x, 30, DZ.z, `DZ ${km(p.dz)}`);
      if (p.inZone) pill('go', '● GREEN LIGHT · Jump');
      else if (!jumpHeight(p.y) && (p.overZone || p.dz < 900)) pill('air', p.y < JUMP.low ? `▲ Climb to ${JUMP.low.toLocaleString('en-US')} m` : `▼ Descend to ${JUMP.high.toLocaleString('en-US')} m`);
      else if (Math.abs(b) > 0.35) pill('air', `${b < 0 ? '◀ Bank left' : 'Bank right ▶'} to the drop zone`);
      else pill('air', '▼ Line up on the drop zone');
      return;
    }
    if (c.stage === 'boat') {
      const b = c.run, d = toDock(b), e = dockEnd(), left = Math.ceil(b.left);
      $('cSightL').textContent = 'TO THE DOCK'; $('cSightN').textContent = km(d);
      $('cSightBar').style.width = `${Math.max(4, 100 - d / 5).toFixed(1)}%`;
      $('locSub').textContent = `Coast run · 0:${String(left).padStart(2, '0')} left · hits ${b.hits}/${rtune.maxHits}`;
      $('cAlt').textContent = `${Math.round(b.v * KMH)} km/h`;
      $('cBrake').classList.toggle('on', c.throttle); $('cDown').classList.toggle('on', c.slow);
      tag(w, h, e.x, 4, e.z, `Dock ${km(d)}`);
      pill(b.bump > 0 ? 'red' : d < 90 && b.v > rtune.dockSpeed ? 'air' : c.rockAhead ? 'air' : left <= 8 ? 'red' : '',
        b.bump > 0 ? (b.aground && b.hitCool <= 0 ? 'Aground! Steer out' : 'Hit!') : d < 90 && b.v > rtune.dockSpeed ? '▼ Slow down for the dock' : c.rockAhead ? '⚠ Rocks ahead' : left <= 8 ? `${left} s left` : '');
      return;
    }
    if (c.stage === 'canopy') {
      const k = c.canopy, d = Math.hypot(c.boat.x - k.x, c.boat.z - k.z);
      $('cSightL').textContent = 'TO THE BOAT'; $('cSightN').textContent = km(d);
      $('cSightBar').style.width = `${Math.max(4, 100 - d / 6).toFixed(1)}%`;
      $('locSub').textContent = 'Canopy · land on the deck';
      $('cAlt').textContent = `ALT ${Math.round(k.y)} m · sinking ${Math.round(k.sink)} m/s`;
      $('cBrake').classList.toggle('on', k.brake);
      tag(w, h, c.boat.x, 4, c.boat.z, `Boat ${km(d)}`);
      const [cls, line] = coach(k, d); c.coach = line; pill(cls, line);
      return;
    }
    const k = c.diver, d = Math.hypot(c.boat.x - k.x, c.boat.z - k.z), where = band(k, tune);
    $('cSightL').textContent = 'TO THE BOAT'; $('cSightN').textContent = km(d);
    $('cSightBar').style.width = `${Math.max(4, 100 - d / 6).toFixed(1)}%`;
    $('locSub').textContent = `Freefall · ${Math.round(k.vy * KMH)} km/h`;
    $('cAlt').textContent = `ALT ${Math.round(k.y).toLocaleString('en-US')} m`;
    const H = PLANE_MAX, top = (1 - tune.top / H) * 100, bot = (1 - tune.bottom / H) * 100, me = Math.min(100, Math.max(0, (1 - k.y / H) * 100));
    const bar = $('mBand'); bar.style.setProperty('--top', `${top}%`); bar.style.setProperty('--h', `${bot - top}%`); bar.style.setProperty('--me', `${me}%`);
    bar.querySelector('.me').textContent = `${Math.round(k.y).toLocaleString('en-US')} m`;
    bar.classList.toggle('in', where === 'pull');
    $('cDown').classList.toggle('ready', where === 'pull');
    tag(w, h, c.boat.x, 8, c.boat.z, `Boat ${km(d)}`);
    pill(where === 'pull' ? 'go' : 'air', where === 'pull' ? 'PULL NOW' : where === 'ready' ? 'Get ready to pull' : '');
  }

  // Under the canopy: one line on how to reach her deck. Aim where she will be when you get down
  // to deck height; say which way to turn, whether you are high or low, and when to brake.
  const ahead = {};
  function coach(k, d) {
    if (c.clock - c.canopyAt < 3) return ['go', 'Canopy open · steer for the orange smoke'];
    if (d < 45 && k.y < 25) return ['go', '▼ Brake now'];
    const secs = Math.max(0, k.y - ctune.deckY) / Math.max(1, k.sink), b = boatAt(k.t + secs, ahead, k.z0);
    const dx = b.x - k.x, dz = b.z - k.z, dp = Math.hypot(dx, dz), reach = secs * k.fwd;
    let a = Math.atan2(dx, -dz) - k.heading; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
    if (dp > 30 && Math.abs(a) > 0.35) return ['air', a < 0 ? '◀ Turn left for the smoke' : 'Turn right ▶ for the smoke'];
    if (reach < dp - 30) return ['red', 'Too low: straight for her, no turns'];
    if (reach > dp + 150 && k.y > 60) return ['air', 'Too high: S-turn or hold Brake'];
    if (d < 160) return ['air', 'Line up on her stern · hold your course'];
    return ['', 'On course for the boat'];
  }

  // A rock within 2.5 s dead ahead.
  function rockAhead(b) {
    const fx = Math.sin(b.heading), fz = -Math.cos(b.heading);
    for (const [x, z, r] of ROCKS) { const dx = x - b.x, dz = z - b.z, along = dx * fx + dz * fz; if (along > 0 && along < b.v * 2.5 && Math.abs(dx * fz - dz * fx) < r + 3) return true; }
    return false;
  }
  function card(html) { $('chaseBody').innerHTML = html; $('chaseCard').hidden = !html; $('chase').classList.toggle('carded', !!html); }
  const QUIT = '<button type="button" class="close" data-maui="quit">Back to the title</button>';
  function buttons() {
    const fall = c.stage === 'fall';
    const fly = c.stage === 'plane';
    const boating = c.stage === 'boat';
    $('cBrake').textContent = fall ? 'Dive' : c.stage === 'canopy' ? 'Brake' : boating ? 'Throttle' : '▲ Climb'; $('cDown').textContent = fall ? 'Pull' : boating ? 'Slow' : '▼ Descend'; $('cDown').hidden = !fall && !fly && !boating; $('mBand').hidden = !fall; $('mJump').hidden = !fly;
    $('cBrake').classList.remove('ready', 'on'); $('cDown').classList.remove('ready', 'on'); $('mJump').classList.remove('ready');
  }
  c.start = () => {
    document.body.classList.add('chasing', 'maui'); $('chase').hidden = false;
    c.total = 0; c.fails = 0; loadPlane(); buttons(); c.status = 'card';
    $('locName').textContent = 'Over Maui'; $('locSub').textContent = 'Drop run'; $('cSightL').textContent = 'DROP ZONE'; $('cSightN').textContent = '';
    card(`<div class="gadget"><p class="kicker">Mission · Maui Drop · Handler</p><p class="msg">Golden hour over Maui's east coast, the sun going down behind the volcano. A friend of ours is idling a white speedboat along the shore below. She can't come into the harbour, so you're coming to her.</p>
      <p class="msg">Fly the transport over the gold ring, run off the ramp, and <b>open your canopy inside the window</b>. Not early, not late.</p>
      <p class="small">Hold the left or right side of the screen to bank (or ← → / A D). Hold Climb (↑ or W) or Descend (↓ or S): the green light only comes on between ${JUMP.low.toLocaleString('en-US')} and ${JUMP.high.toLocaleString('en-US')} m. Jump (Enter or Space) over the zone. In freefall, steer the same way and hold Dive (Space or ↓) to fall and move faster; Pull (Enter or ↑) when the altimeter turns green. Under the canopy, steer onto her deck and hold Brake to come down steeper.</p>
      <button type="button" data-maui="go">Take the controls</button>${QUIT}</div>`);
  };
  c.action = (a) => {
    if (a === 'go') { card(''); c.status = 'playing'; return true; }
    if (a === 'jump') { // the green light: the cargo-hold cutscene, then freefall
      if (c.status !== 'playing' || c.stage !== 'plane') return false;
      if (!c.plane.inZone) { toast(c.plane.overZone ? `Jump height is ${JUMP.low.toLocaleString('en-US')} to ${JUMP.high.toLocaleString('en-US')} m` : 'Not yet: wait for the drop zone'); return false; }
      c.jump = { ...c.plane }; c.stage = 'hold'; c.scene = 0; plane.visible = false; rig.visible = true;
      rig.position.set(c.jump.x, c.jump.y, c.jump.z); rig.rotation.set(0, -c.jump.heading + Math.PI, 0); rig.updateMatrixWorld(true);
      runner.position.set(0, -1.55, 4); runner.rotation.set(0, 0, 0); hold.userData.light.material.color.set('#d03a2a');
      $('chase').classList.add('cut'); $('locName').textContent = 'Cargo hold'; $('locSub').textContent = 'Green light · ramp open';
      pill('go', '● GREEN LIGHT · tap to skip'); fitCam(true); return true;
    }
    if (a === 'skip') { if (c.stage === 'hold') { loadFall(); buttons(); } return true; }
    if (a === 'pull') {
      if (c.status !== 'playing' || c.stage !== 'fall') return false;
      const r = pull(c.diver, tune); if (r === 'early') fail('early'); else if (r === 'open') opened(); return r;
    }
    if (a === 'wheel') { if (c.stage !== 'canopy') return false; card(''); loadBoat(); buttons(); c.status = 'playing'; return true; }
    if (a === 'reboat') { card(''); loadBoat(); buttons(); c.status = 'playing'; return true; } // the boat run again from the handover
    if (a === 'recanopy') { card(''); c.diver.pulledAt = c.open.y; loadCanopy(); buttons(); c.status = 'playing'; return true; } // the canopy again from where it opened
    if (a === 'retry') { card(''); loadFall(); buttons(); c.status = 'playing'; return true; } // freefall again from the same jump
    if (a === 'again') { card(''); c.fails = 0; loadPlane(); buttons(); c.status = 'playing'; return true; }
    if (a === 'quit') { c.stop(); onDone(); return true; }
    return false;
  };
  c.stop = () => {
    c.status = 'off'; card(''); $('chase').hidden = true; $('chase').classList.remove('cut'); document.body.classList.remove('chasing', 'maui');
    $('cBrake').textContent = 'Brake'; $('cDown').textContent = 'Descend'; $('cDown').hidden = true; $('mBand').hidden = true; $('mJump').hidden = true; pill('', '');
    $('cBrake').classList.remove('ready', 'on'); $('cDown').classList.remove('ready', 'on'); $('locName').textContent = 'Piazza della Signoria'; $('locSub').textContent = 'Firenze · 17:40';
  };
  function fail(why) {
    c.status = 'failed'; c.fails++; pill('', '');
    const k = c.diver;
    card(`<p class="kicker">Mission · Maui Drop</p><h2>${why === 'early' ? 'Too high' : 'Too low'}</h2>
      <p>${why === 'early' ? `You pulled at ${Math.round(k.pulledAt).toLocaleString('en-US')} m. The trade wind takes the canopy far out past the boat, and she can't reach you before the run is blown.`
        : `The automatic opener fires the reserve at ${tune.bottom} m over open water, far from the boat.`}</p>
      <button type="button" data-maui="retry">Jump again (freefall only)</button>${QUIT}`);
  }
  function opened() { // the canopy stage starts where the jumper pulled
    // The canopy opens turned toward her, so the smoke is the first thing you see.
    const heading = Math.atan2(c.boat.x - c.diver.x, -(c.boat.z - c.diver.z));
    c.open = { x: c.diver.x, z: c.diver.z, y: c.diver.y, heading, t: c.fallT, z0: c.boatZ0 };
    loadCanopy(); buttons();
  }
  function landed() { // on deck: she hands over the wheel
    c.status = 'card'; pill('', '');
    const k = c.canopy;
    card(`<p class="kicker">Mission · Maui Drop</p><div class="stamp ok">ON DECK</div><h2>${k.soft ? 'Feet first onto the teak' : 'A hard landing, but aboard'}</h2>
      <p>She throttles back as you come down and hauls the canopy in over the stern. "Nice timing. She's yours. The dock's round the point, and the tide's going out, so don't hang about."</p>
      <p class="small">Hold either side to steer, Throttle (↑ or W) to go faster, Slow (↓ or S) to ease off. Lava rocks knock your speed away. Come alongside the end of the pier slowly. ${rtune.time} seconds.</p>
      <button type="button" data-maui="wheel">Take the wheel</button>${QUIT}`);
  }
  function docked() {
    c.status = 'open'; pill('', '');
    const b = c.run, t = Math.round(c.total);
    card(`<p class="kicker">Mission · Maui Drop</p><div class="stamp ok">DOCKED</div><h2>Tied up at the hidden dock</h2>
      <p>You bring her in alongside the pier as the sun touches the ridge. She steps across with the bow line and grins. "Nobody followed. Welcome to Maui."</p>
      <p class="stat"><span>Opened at</span><b>${Math.round(c.diver.pulledAt).toLocaleString('en-US')} m</b></p><p class="stat"><span>Coast run</span><b>${Math.round(b.t)} s</b></p>
      <p class="stat"><span>Rocks hit</span><b>${b.hits}</b></p><p class="stat"><span>Total time</span><b>${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</b></p><p class="stat"><span>Retries</span><b>${c.fails}</b></p>
      <button type="button" data-maui="again">Fly it again</button>${QUIT}`);
  }
  function late() {
    c.status = 'failed'; c.fails++; pill('', '');
    card(`<p class="kicker">Mission · Maui Drop</p><h2>Out of time</h2>
      <p>The tide drops off the reef while you're still ${Math.round(toDock(c.run))} m from the dock. She takes the wheel and heads back out to wait for dark.</p>
      <button type="button" data-maui="reboat">Run the coast again</button>${QUIT}`);
  }
  function wrecked() {
    c.status = 'failed'; c.fails++; pill('', '');
    card(`<p class="kicker">Mission · Maui Drop</p><h2>Hull holed</h2>
      <p>The third knock opens a seam in the hull, ${Math.round(toDock(c.run))} m short of the dock. She nurses the boat back out to the handover point to try again.</p>
      <button type="button" data-maui="reboat">Run the coast again</button>${QUIT}`);
  }
  function missed() {
    c.status = 'failed'; c.fails++; pill('', '');
    const d = Math.round(Math.hypot(c.boat.x - c.canopy.x, c.boat.z - c.canopy.z));
    card(`<p class="kicker">Mission · Maui Drop</p><h2>${c.canopy.ashore ? 'Down on the island' : 'Missed the boat'}</h2>
      <p>${c.canopy.ashore ? `You come down on the slopes above the beach, ${d} m from her boat. By the time you're back to the water, the run is blown.` : `You splash down ${d} m from her deck. She circles back for you, but the run is blown.`}</p>
      <button type="button" data-maui="recanopy">Try the canopy again</button>${QUIT}`);
  }

  c.step = (dt, w, h) => {
    c.clock += dt;
    const k = input.keys;
    c.steer = (input.right || k.right ? 1 : 0) - (input.left || k.left ? 1 : 0);
    c.wheel += (c.steer - c.wheel) * Math.min(1, dt * 12);
    if (c.status !== 'playing') { fitCam(false); return; }
    c.total += dt;
    if (c.stage === 'plane') {
      c.lift = (input.diveBtn || k.climb ? 1 : 0) - (input.downBtn || k.down ? 1 : 0);
      flyPlane(c.plane, dt, c.steer, c.lift); placePlane(); fitCam(false); hud(w, h); return;
    }
    if (c.stage === 'hold') {
      c.scene += dt; const t = c.scene;
      if (t > 1.5) hold.userData.light.material.color.set('#3fd06a');
      if (t > 2 && t <= 8.5) { runner.position.z = 4 - (t - 2) / 6.5 * 19; setPose(runner, (t - 2) * 1.6); }
      if (t > 8.5) { const u = t - 8.5; runner.position.set(0, -2.6 - 4.9 * u * u, -15 - 3 * u); runner.rotation.x = -Math.min(1.4, u * 1.4); }
      fitCam(true);
      if (t >= CUTSCENE) { loadFall(); buttons(); }
      return;
    }
    if (c.stage === 'boat') {
      c.throttle = input.diveBtn || k.dive || k.climb; c.slow = input.downBtn || k.down;
      sail(c.run, dt, c.steer, c.throttle, c.slow, rtune); placeBoat(); fitCam(false);
      c.rockAhead = rockAhead(c.run); hud(w, h);
      if (c.run.state === 'docked') docked(); else if (c.run.state === 'late') late(); else if (c.run.state === 'wrecked') wrecked();
      return;
    }
    if (c.stage === 'canopy') {
      glide(c.canopy, dt, c.steer, input.diveBtn || k.dive, ctune, c.boat); placeCanopy(); fitCam(false); hud(w, h);
      if (c.canopy.state === 'landed') landed(); else if (c.canopy.state === 'missed') missed();
      return;
    }
    // Freefall: the transport flies on overhead, the boat idles north.
    c.fallT += dt; flyPlane(c.plane, dt, 0); placePlane();
    c.dive = input.diveBtn || k.dive;
    fall(c.diver, dt, c.steer, c.dive, tune); placeFall(); fitCam(false);
    $('cBrake').classList.toggle('on', c.dive);
    hud(w, h);
    if (c.diver.state === 'late') fail('late');
  };
  c.render = () => renderer.render(scene, camera);
  c.resize = (w, h) => { camera.aspect = w / h; camera.fov = w < h ? 66 : 52; camera.updateProjectionMatrix(); };
  c.pauseMap = () => {};

  // Touch: hold either half of the screen to steer, tap during the cutscene to skip; Jump/Dive and Pull; keys.
  const pointers = new Map(), canvas = renderer.domElement;
  const zones = () => { input.left = 0; input.right = 0; for (const x of pointers.values()) { if (x < innerWidth / 2) input.left = 1; else input.right = 1; } };
  canvas.addEventListener('pointerdown', (e) => { if (c.status !== 'playing') return; if (c.stage === 'hold') { c.action('skip'); return; } pointers.set(e.pointerId, e.clientX); zones(); });
  canvas.addEventListener('pointermove', (e) => { if (pointers.has(e.pointerId)) { pointers.set(e.pointerId, e.clientX); zones(); } });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) canvas.addEventListener(ev, (e) => { pointers.delete(e.pointerId); zones(); });
  const brake = $('cBrake'), down = $('cDown');
  // Climb in the plane and Dive in freefall share a button; so do Descend and Pull.
  brake.addEventListener('pointerdown', (e) => { if (c.status !== 'playing') return; e.preventDefault(); input.diveBtn = true; });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) brake.addEventListener(ev, () => { input.diveBtn = false; });
  down.addEventListener('pointerdown', (e) => { if (c.status !== 'playing') return; e.preventDefault(); if (c.stage === 'fall') c.action('pull'); else input.downBtn = true; }); // Descend in the plane, Slow on the boat
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) down.addEventListener(ev, () => { input.downBtn = false; });
  $('mJump').addEventListener('pointerdown', (e) => { if (c.status !== 'playing') return; e.preventDefault(); c.action('jump'); });
  // Plane: ↑/W climb, ↓/S descend, Enter or Space jump. Freefall: Space/↓/S dive, Enter/↑/W pull.
  const KEYS = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };
  const held = (key) => (c.stage === 'plane' || c.stage === 'boat' ? { arrowup: 'climb', w: 'climb', arrowdown: 'down', s: 'down' } : { ' ': 'dive', arrowdown: 'dive', s: 'dive' })[key] || KEYS[key];
  addEventListener('keydown', (e) => {
    if (c.status !== 'playing') return;
    const key = e.key.toLowerCase(), k = held(key);
    if (k) { input.keys[k] = true; e.preventDefault(); return; }
    const press = c.stage === 'plane' ? key === 'enter' || key === ' ' : key === 'enter' || key === 'arrowup' || key === 'w';
    if (press) { e.preventDefault(); if (c.stage !== 'canopy' && c.stage !== 'boat') c.action(c.stage === 'plane' ? 'jump' : c.stage === 'fall' ? 'pull' : 'skip'); }
  });
  addEventListener('keyup', (e) => { for (const k of ['left', 'right', 'dive', 'climb', 'down']) if ([KEYS, { arrowup: 'climb', w: 'climb', arrowdown: 'down', s: 'down' }, { ' ': 'dive', arrowdown: 'dive', s: 'dive' }].some((m) => m[e.key.toLowerCase()] === k)) input.keys[k] = false; });
  addEventListener('blur', () => { input.keys = { left: false, right: false, dive: false, climb: false, down: false }; input.diveBtn = input.downBtn = false; pointers.clear(); zones(); });
  document.addEventListener('click', (e) => { const b = e.target.closest('button[data-maui]'); if (b) c.action(b.dataset.maui); });
  c.input = input; c.camera = camera; c.meshes = { plane, diver, boat, hold, smoke }; c.ground = height; c.rocks = ROCKS; c.dockEnd = dockEnd(); c.coastX = coastX;
  return c;
}
