// The Maui mission's rules, with no 3D or page code: the coast, the transport's drop run to the
// marked zone, the jump, freefall (steer, Dive or stay flat) and the parachute window, and the
// contact's speedboat idling north along the coast. Metres, x east, z south, y up.

export const KMH = 3.6;
// The east-facing coast: land to the west of coastX(z), open sea to the east.
export const coastX = (z) => 60 * Math.sin(z / 300) + 30 * Math.sin(z / 97);
export function height(x, z) {
  const d = coastX(z) - x; // metres inland
  if (d < -40) return -6;
  let h = d < 0 ? d * 0.15 - 1 : Math.min(d * 0.35, 30 + d * 0.12);
  h += Math.max(0, d) * 0.08 * Math.sin(x / 80) * Math.cos(z / 110);
  h += Math.max(0, 900 - Math.hypot(x + 2600, z + 1800) * 0.55); // the volcano
  h += Math.max(0, 520 - Math.hypot(x + 700, z - 1400) * 0.6);   // the west mountains
  if (d > 0 && d < 30) h = Math.min(h, d * 0.12 + 0.5);            // the beach
  return h;
}

export const PLANE = { v: 80, alt: 1400, climb: 22, min: 900, max: 3000, turn: 0.32, x: 1500, z: 950, heading: 0 }; // 290 km/h; heading 0 is north (-z)
export const JUMP = { low: 1800, high: 2600 }; // the green light only comes on at this height over the zone
export const DZ = { x: 220, z: -810, r: 190 }; // up-coast, so the canopy opens with the boat ~700 m down-coast and the handover lands the usual ~30 s from the dock
export const BOAT = { z0: -120, v: 4, off: 75, lead: 700 }; // idles north up the coast at about 15 km/h, 75 m off the beach
// lead: in freefall she holds about this far down-coast (south) of you, so the canopy opens ~700 m
// from her and she comes up the coast toward you (owner's pick, 2026-12-19).
// Feel to try with ?variant= (Hitoshi picks by playing): how wide the parachute window is.
export const DROP_VARIANTS = {
  'pull-wide': { top: 1000, bottom: 550 }, 'pull-tight': { top: 850, bottom: 650 },
};
export const TUNE = { top: 950, bottom: 600, flat: 50, dive: 72, drift: 7, glide: 22, turn: 1.3 };

export function boatAt(t, out = {}, z0 = BOAT.z0) {
  out.z = z0 - BOAT.v * t; out.x = coastX(out.z) + BOAT.off; out.heading = 0;
  return out;
}

// The boat's z0 that puts her about BOAT.lead metres from (x, z) at time t, down-coast (south) of it.
// Lower down she comes in closer, so a late pull can still reach her: at most 85% of the straight glide
// toward her (sink and fwd from the canopy's tune).
export function boatLead(x, z, y, t, sink = 17, fwd = 15) {
  const lead = Math.min(BOAT.lead, 0.85 * (y / sink) * (fwd + BOAT.v));
  let zb = z + lead;
  for (let i = 0; i < 3; i++) { const dx = x - (coastX(zb) + BOAT.off); zb = z + Math.sqrt(Math.max(0, lead * lead - dx * dx)); }
  return zb + BOAT.v * t;
}

// The transport: heading 0 flies north; steer -1..1 banks it round, lift 1 climbs and -1 descends.
// overZone once over the marked zone; inZone (the green light) when also at jump height.
export function newPlane() { return { x: PLANE.x, z: PLANE.z, y: PLANE.alt, vy: 0, heading: PLANE.heading, bank: 0, v: PLANE.v, dz: 0, overZone: false, inZone: false, passed: 0 }; }
export const jumpHeight = (y) => y >= JUMP.low && y <= JUMP.high;
export function flyPlane(p, dt, steer, lift = 0) {
  p.vy += (lift * PLANE.climb - p.vy) * Math.min(1, dt * 2);
  p.y = Math.max(PLANE.min, Math.min(PLANE.max, p.y + p.vy * dt));
  p.bank += (steer * 0.45 - p.bank) * Math.min(1, dt * 3);
  p.heading += p.bank / 0.45 * PLANE.turn * dt;
  p.x += Math.sin(p.heading) * p.v * dt; p.z -= Math.cos(p.heading) * p.v * dt; // heading 90 deg flies east
  const was = p.overZone;
  p.dz = Math.hypot(p.x - DZ.x, p.z - DZ.z); p.overZone = p.dz < DZ.r; p.inZone = p.overZone && jumpHeight(p.y);
  if (was && !p.overZone) p.passed++;
  return p;
}
// The bearing to the zone relative to the nose (-PI..PI, > 0 means turn right).
export function zoneBearing(p) {
  const want = Math.atan2(DZ.x - p.x, -(DZ.z - p.z));
  let a = want - p.heading; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

// Freefall: the jumper's heading turns with steer; Dive falls and moves forward faster than flat.
export function newDiver(p) { return { x: p.x, z: p.z, y: p.y - 10, heading: p.heading, vy: 0, fwd: 12, dive: false, state: 'falling', pulledAt: 0 }; }
export function fall(k, dt, steer, dive, tune = TUNE) {
  if (k.state !== 'falling') return k;
  k.dive = dive;
  k.heading += steer * tune.turn * dt;
  k.vy += ((dive ? tune.dive : tune.flat) - k.vy) * Math.min(1, dt * 0.55);
  k.fwd += ((dive ? tune.glide : tune.drift) - k.fwd) * Math.min(1, dt * 0.8);
  k.x += Math.sin(k.heading) * k.fwd * dt; k.z -= Math.cos(k.heading) * k.fwd * dt;
  k.y -= k.vy * dt;
  if (k.y < tune.bottom) { k.state = 'late'; k.y = tune.bottom; }
  return k;
}
// Pull: only inside the window. Returns the new state: 'open', 'early' or the state it already had.
export function pull(k, tune = TUNE) {
  if (k.state !== 'falling') return k.state;
  k.pulledAt = k.y;
  k.state = k.y > tune.top ? 'early' : 'open';
  return k.state;
}
export const band = (k, tune = TUNE) => (k.y > tune.top + 250 ? 'high' : k.y > tune.top ? 'ready' : 'pull');
