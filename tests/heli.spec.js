// The bonus night flight (src/heli/): picked on the title, Take off flies a helicopter over Florence at
// night; an autopilot that follows him and climbs when warned wins within about a minute; flying into
// the dome without climbing knocks you back; Climb rises and letting go sinks to rooftop height; losing
// him for 12 s ends the flight with a retry; Back to the title turns the city back to day; every view
// stays within the phone budget.
const { test, expect } = require('@playwright/test');

async function open(page, q = '') {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`/index.html${q}`);
  await page.waitForFunction(() => window.__agent && window.__agent.stats.frames > 2, null, { timeout: 60000 });
  return errors;
}

// Follows his line across the route, straightening up, and climbs while the warning shows.
const FLY = `(A, steps, each) => {
  const H = A.heli;
  for (let i = 0; i < steps && H.status === 'flying'; i++) {
    const p = H.player, want = (H.villain.d - p.d) * 0.03 - p.psi * 2;
    H.input.keys.left = want < -0.05; H.input.keys.right = want > 0.05; H.input.keys.climb = !!H.warn;
    A.step(1 / 30); if (each) each(i);
  }
}`;

test('the title picks Night Flight and Take off flies the night chase, won within about a minute', async ({ page }) => {
  test.setTimeout(180000);
  const errors = await open(page);
  await page.click('#cases [data-place="heli"]');
  await expect(page.locator('#cases [data-place="heli"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#begin')).toHaveText('Take off');
  await expect(page.locator('#start')).toBeHidden();
  await page.click('#begin');
  await expect(page.locator('#chaseBody')).toContainText('black helicopter');
  await expect(page.locator('#cBrake')).toHaveText('Climb');
  const r = await page.evaluate((src) => {
    const A = window.__agent, H = A.heli, fly = eval(src);
    A.paused = true; H.action('fly');
    let maxCalls = 0, maxTris = 0, maxY = 0, maxHim = 0;
    fly(A, 30 * 80, (i) => { if (i % 15 === 0) { A.render(); maxCalls = Math.max(maxCalls, A.stats.calls); maxTris = Math.max(maxTris, A.stats.triangles); } maxY = Math.max(maxY, H.player.y); maxHim = Math.max(maxHim, H.villain.y); });
    return { state: A.state.state, status: H.status, t: H.total, maxCalls, maxTris, maxY, maxHim, crashes: H.player.crashes, card: document.getElementById('chaseBody').textContent };
  }, FLY);
  expect(r.state).toBe('heli');
  expect(r.status, 'the flight is won').toBe('done');
  expect(r.card).toContain('Back to the title');
  expect(r.t, 'about a minute').toBeLessThan(75);
  expect(r.maxHim, 'he climbs over the dome').toBeGreaterThan(110);
  expect(r.maxY, 'the autopilot climbed when warned').toBeGreaterThan(60);
  expect(r.crashes, 'climbing on the warning clears every landmark').toBe(0);
  expect(r.maxCalls, 'draw calls').toBeLessThan(250);
  expect(r.maxTris, 'triangles').toBeLessThan(400000);
  expect(errors).toEqual([]);
});

test('the city turns to night and back; flying into the dome knocks you back; Climb rises and sinks; losing him retries', async ({ page }) => {
  const errors = await open(page, '?case=heli');
  await expect(page.locator('#cases [data-place="heli"]')).toHaveAttribute('aria-pressed', 'true');
  const r = await page.evaluate(() => {
    const A = window.__agent; A.paused = true; A.act('chase');
    const H = A.heli, out = {};
    const scene = H.me.parent; out.nightFog = scene.fog.color.getHexString();
    H.action('fly');
    // Climb for 2 s, then let go for 4 s.
    const y0 = H.player.y; H.input.keys.climb = true; for (let i = 0; i < 60; i++) A.step(1 / 30);
    out.rose = H.player.y - y0; H.input.keys.climb = false; for (let i = 0; i < 150; i++) A.step(1 / 30);
    out.sank = H.player.y;
    // Straight at the dome at cruise height.
    let best = 1e9, sd = 0; for (let i = 0; i < H.route.x.length; i++) { const q = Math.hypot(H.route.x[i], H.route.z[i]); if (q < best) { best = q; sd = i * 2; } }
    H.player.s = sd - 80; H.player.d = 0; H.player.psi = 0; H.player.y = H.CRUISE; H.player.v = 40;
    let hit = 0; for (let i = 0; i < 120 && !hit; i++) { H.villain.s = H.player.s + 60; A.step(1 / 30); hit = H.player.crashes; }
    out.hit = hit; out.slowed = H.player.v;
    // Hide him far ahead for 13 s.
    for (let i = 0; i < 400 && H.status === 'flying'; i++) { H.villain.s = H.player.s + 600; A.step(1 / 30); }
    out.lost = H.status; out.lostCard = document.getElementById('chaseBody').textContent;
    H.action('retry'); out.retried = H.status; out.restartS = H.player.s;
    H.action('quit'); out.state = A.state.state; out.dayFog = scene.fog.color.getHexString(); out.title = !document.getElementById('title').hidden;
    return out;
  });
  expect(r.nightFog, 'night fog').toBe('0b1324');
  expect(r.rose, 'Climb rises').toBeGreaterThan(15);
  expect(r.sank, 'letting go sinks back to rooftop height').toBeLessThan(56);
  expect(r.hit, 'flying into the dome').toBeGreaterThan(0);
  expect(r.slowed, 'the crash slows you right down').toBeLessThan(25);
  expect(r.lost).toBe('lost');
  expect(r.lostCard).toContain('Retry');
  expect(r.retried, 'retry counts down again').toBe('count');
  expect(r.restartS).toBeLessThan(20);
  expect(r.state, 'back on the title').toBe('title');
  expect(r.title).toBe(true);
  expect(r.dayFog, 'day fog again').toBe('e6d9c3');
  expect(errors).toEqual([]);
});

test('the feel variants change his speed and weave', async ({ page }) => {
  await open(page, '?case=heli&variant=heli-fast');
  const fast = await page.evaluate(() => { const A = window.__agent; A.paused = true; A.act('chase'); return A.heli.tune.top; });
  expect(fast).toBe(48);
});

test('quitting from a paused flight card leaves the game unpaused for the next Take off', async ({ page }) => {
  const errors = await open(page, '?case=heli');
  const r = await page.evaluate(() => {
    const A = window.__agent; A.paused = true; A.act('chase');
    A.act('pause'); const pausedOnCard = A.state.paused;
    A.heli.action('quit');
    const out = { pausedOnCard, paused: A.state.paused, overlay: !document.getElementById('paused').hidden, state: A.state.state };
    A.act('chase'); A.heli.action('go'); for (let i = 0; i < 120; i++) A.step(1 / 30);
    out.after = A.heli.status;
    return out;
  });
  expect(r.pausedOnCard).toBe(true);
  expect(r.state).toBe('title');
  expect(r.paused, 'unpaused on the title').toBe(false);
  expect(r.overlay, 'no Paused overlay behind the title').toBe(false);
  expect(r.after, 'the next count runs into flying').toBe('flying');
  expect(errors).toEqual([]);
});

test('the route turns smoothly: no heading steps between the 2 m route points (no camera judder on bends)', async ({ page }) => {
  const errors = await open(page);
  const r = await page.evaluate(async () => {
    const { makeRoute, sampleRoute } = await import('/src/heli/flight.js');
    const R = makeRoute(), o = {};
    let pa = null, pd = null, still = 0, frames = 0, jerk = 0;
    for (let s = 10; s < R.end; s += 42 / 60) { // top speed at 60 frames a second
      sampleRoute(R, s, o); const a = Math.atan2(o.tx, o.tz);
      if (pa !== null) {
        let d = a - pa; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
        d *= 180 / Math.PI; frames++; if (d === 0) still++;
        if (pd !== null) jerk = Math.max(jerk, Math.abs(d - pd));
        pd = d;
      }
      pa = a;
    }
    return { still: still / frames, jerk };
  });
  expect(r.still, 'the heading changes on almost every frame, not every third').toBeLessThan(0.02);
  expect(r.jerk, 'the turn rate never jumps by more than a quarter degree in a frame').toBeLessThan(0.25);
  expect(errors).toEqual([]);
});
