// The Maui mission's canopy stage, no 3D or page code: under the open canopy you glide forward and
// sink; steer left or right, hold Brake to slow down and sink slower (flare). Land on the contact's
// speedboat deck to win; touching the water or the land anywhere else is a miss. Metres, x east, z south.
import { boatAt, height } from './drop.js';

// Sinks slowly enough to cover the ~700 m to the boat from the parachute window with room to line up.
export const CANOPY = { fwd: 15, sink: 17, brakeFwd: 5, brakeSink: 11, turn: 0.75, deckY: 1.2, halfW: 1.6, halfL: 4.2 };
// Feel to try with ?variant= (Hitoshi picks by playing): an easier or a twitchier canopy.
export const CANOPY_VARIANTS = {
  'canopy-easy': { fwd: 14, sink: 13, halfW: 2.2, halfL: 5.2 }, 'canopy-fast': { fwd: 18, sink: 18, turn: 0.95 },
};

// A canopy that opened where the jumper pulled: t counts on from the freefall's clock so the boat
// keeps moving smoothly; z0 is where the boat's run started (boatLead).
export function newCanopy(k, t, z0) { return { x: k.x, z: k.z, y: k.y, heading: k.heading, turnRate: 0, fwd: 8, sink: 6, brake: false, t, z0, state: 'flying', closest: 1e9 }; }

export function glide(k, dt, steer, brake, tune = CANOPY, boat = {}) {
  if (k.state !== 'flying') return k;
  k.brake = brake;
  k.turnRate += (steer * tune.turn - k.turnRate) * Math.min(1, dt * 3);
  k.heading += k.turnRate * dt;
  k.fwd += ((brake ? tune.brakeFwd : tune.fwd) - k.fwd) * Math.min(1, dt * 1.5);
  k.sink += ((brake ? tune.brakeSink : tune.sink) - k.sink) * Math.min(1, dt * 1.5);
  k.x += Math.sin(k.heading) * k.fwd * dt; k.z -= Math.cos(k.heading) * k.fwd * dt;
  k.y -= k.sink * dt; k.t += dt;
  boatAt(k.t, boat, k.z0);
  k.closest = Math.min(k.closest, Math.hypot(boat.x - k.x, boat.z - k.z));
  const ground = Math.max(0, height(k.x, k.z));
  if (k.y <= Math.max(tune.deckY, ground)) {
    // The boat heads north (bow to -z): its frame is the world's, shifted.
    const onDeck = ground < tune.deckY && Math.abs(k.x - boat.x) <= tune.halfW && Math.abs(k.z - boat.z) <= tune.halfL;
    k.state = onDeck ? 'landed' : 'missed'; k.y = onDeck ? tune.deckY : ground;
    k.ashore = !onDeck && ground > 0.3; // came down on the beach or the hillside, not in the sea
    k.soft = brake;
  }
  return k;
}
