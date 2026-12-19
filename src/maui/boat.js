// The Maui mission's last stage, no 3D or page code: the contact hands over the wheel and you run the
// speedboat north along one stretch of coast to a remote dock before the clock runs out. Hold either
// side to steer, Throttle to go faster, Slow to ease off; lava rocks knock your speed away and the beach
// turns you back. Come alongside the end of the pier slowly to dock. Metres, x east, z south.
import { coastX, height } from './drop.js';

export const RUN = { cruise: 12, full: 21, slow: 5, turn: 0.9, time: 40, dockSpeed: 10, maxHits: 3 }; // the third hit on rocks or the pier ends the run (owner's pick, 2026-12-19)
// Feel to try with ?variant= (Hitoshi picks by playing): more time, or less.
export const RUN_VARIANTS = { 'boat-easy': { time: 50 }, 'boat-hard': { time: 34, full: 23 } };
export const DOCK = { z: -830, len: 34 }; // a pier straight out from the beach; its end is the berth
export const dockEnd = () => ({ x: coastX(DOCK.z) + DOCK.len, z: DOCK.z });

// The lava rocks off the shore, the same every run: [x, z, radius].
let seed = 23; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export const ROCKS = [];
for (let i = 0; i < 46; i++) { const z = -950 + rand() * 1500, x = coastX(z) + 12 + rand() * 75; ROCKS.push([x, z, 2 + rand() * 5]); }
// Channel buoys every 70 m from the handover to the dock, red to seaward and green to shore.
export const BUOYS = [];
for (let z = -400; z > DOCK.z + 30; z -= 70) { const x = coastX(z) + 55; BUOYS.push([x + 22, z, 'red'], [x - 22, z, 'green']); }

export function newRun(x, z, t0 = 0, tune = RUN) {
  return { x, z, heading: 0, v: 4, steer: 0, hits: 0, aground: 0, t: 0, left: tune.time, state: 'running', hitCool: 0, t0, bump: 0 };
}
function hit(b) {
  if (b.hitCool > 0) return;
  b.hits++; b.hitCool = 1; b.v *= 0.3; b.bump = 0.6;
}
export function sail(b, dt, steer, throttle, slow, tune = RUN, rocks = ROCKS) {
  if (b.state !== 'running') return b;
  b.t += dt; b.left = tune.time - b.t; b.hitCool = Math.max(0, b.hitCool - dt); b.bump = Math.max(0, b.bump - dt);
  const want = slow ? tune.slow : throttle ? tune.full : tune.cruise;
  b.v += (want - b.v) * Math.min(1, dt * (want < b.v ? 1.6 : 0.7));
  b.steer += (steer - b.steer) * Math.min(1, dt * 4);
  b.heading += b.steer * tune.turn * dt * Math.min(1, 0.4 + b.v / 12);
  const nx = b.x + Math.sin(b.heading) * b.v * dt, nz = b.z - Math.cos(b.heading) * b.v * dt;
  // The beach and the shallows: you run aground and slide back out.
  if (height(nx, nz) > -0.8) { b.v *= 0.4; b.aground++; b.heading += (Math.sin(b.heading) < 0 ? 1 : -1) * 0.25; b.bump = 0.5; }
  else { b.x = nx; b.z = nz; }
  for (const [rx, rz, r] of rocks) {
    const dx = b.x - rx, dz = b.z - rz, d = Math.hypot(dx, dz);
    if (d < r + 1.6) {
      b.x = rx + dx / d * (r + 1.7); b.z = rz + dz / d * (r + 1.7);
      hit(b);
    }
  }
  const e = dockEnd(), ex = b.x - e.x, ez = b.z - e.z;
  // The pier itself, short of the berth at its end: solid, you glance off its side.
  if (ex <= -4 && ex > -DOCK.len - 2 && Math.abs(ez) < 3.8) {
    b.z = e.z + (ez < 0 ? -3.9 : 3.9);
    hit(b);
  }
  if (Math.abs(ez) < 9 && ex > -4 && ex < 14) {
    if (b.v <= tune.dockSpeed) b.state = 'docked';
    else hit(b); // too fast: you bounce off the pier
  }
  if (b.state === 'running' && b.hits >= (tune.maxHits || RUN.maxHits)) b.state = 'wrecked';
  if (b.state === 'running' && b.left <= 0) { b.state = 'late'; b.left = 0; }
  return b;
}
export const toDock = (b) => { const e = dockEnd(); return Math.hypot(e.x - b.x, e.z - b.z); };
