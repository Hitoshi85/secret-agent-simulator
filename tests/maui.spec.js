// The Maui mission (src/maui/): picked on the title, Start the drop flies the transport; Jump only
// works over the gold ring at jump height (1,800 to 2,600 m), so an autopilot banks to the ring and
// climbs; the cargo-hold cutscene lasts about 10 s; freefall falls to the green band and Pull there
// opens the canopy, and an autopilot that aims where the boat will be lands on its deck; pulling too early or falling through the band ends on a fail card whose retry
// replays only the freefall; splashing down off the boat retries just the canopy; Back to the title; every view stays within the phone budget.
const { test, expect } = require('@playwright/test');

async function open(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/index.html');
  await page.waitForFunction(() => window.__agent && window.__agent.stats.frames > 2, null, { timeout: 60000 });
  return errors;
}

// Under the canopy: aims where the boat will be at touchdown, circles off spare height, brakes to steepen.
const LAND = `(A) => {
  const M = A.maui; let t = 0;
  while (M.status === 'playing' && M.stage === 'canopy' && t < 120) {
    const k = M.canopy, B = M.boat, secs = k.y / Math.max(1, k.sink), tx = B.x, tz = B.z - 4 * secs, d = Math.hypot(tx - k.x, tz - k.z);
    let a = Math.atan2(tx - k.x, -(tz - k.z)) - k.heading; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
    const reach = secs * k.fwd, circle = reach > d + 60;
    M.input.keys.left = !circle && a < -0.08; M.input.keys.right = circle || a > 0.08;
    M.input.keys.dive = !circle && (reach > d * 1.1 || (k.y < 12 && d < 20));
    A.step(1 / 30); t += 1 / 30;
  }
  M.input.keys.left = M.input.keys.right = M.input.keys.dive = false;
  return t;
}`;

// Banks toward the ring and climbs to 2,000 m; returns when the green light is on (or time runs out).
const FLY = `(A, climb = true) => {
  const M = A.maui; let t = 0, refused = null;
  for (let i = 0; i < 30 * 90 && !M.plane.inZone; i++) {
    const p = M.plane; let a = Math.atan2(220 - p.x, -(-260 - p.z)) - p.heading;
    while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
    M.input.keys.left = a < -0.05; M.input.keys.right = a > 0.05; M.input.keys.climb = climb && p.y < 2000;
    A.step(1 / 30); t += 1 / 30;
    if (!climb && p.overZone && refused === null) refused = M.action('jump');
  }
  return { t, refused };
}`;

test('the title picks Maui Drop: fly to the ring at jump height, the hold cutscene, freefall and Pull in the window', async ({ page }) => {
  test.setTimeout(180000);
  const errors = await open(page);
  await page.click('#cases [data-place="maui"]');
  await expect(page.locator('#cases [data-place="maui"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#begin')).toHaveText('Start the drop');
  await expect(page.locator('#start')).toBeHidden();
  await page.click('#begin');
  await expect(page.locator('#chaseBody')).toContainText('speedboat');
  const r = await page.evaluate(([src, landSrc]) => {
    const A = window.__agent, M = A.maui, fly = eval(src), land = eval(landSrc);
    A.paused = true; M.action('go');
    const buttons = [document.getElementById('cBrake').textContent, document.getElementById('cDown').textContent, document.getElementById('mJump').hidden];
    const early = M.action('jump'); // nowhere near the ring yet
    const f = fly(A);
    A.render(); const planeCalls = A.stats.calls, planeTris = A.stats.triangles;
    const y0 = M.plane.y; M.action('jump');
    const hold = M.stage; let cut = 0;
    while (M.stage === 'hold' && cut < 20) { A.step(1 / 30); cut += 1 / 30; }
    let fallT = 0, maxCalls = 0, maxTris = 0;
    while (M.status === 'playing' && M.diver.y > M.tune.top - 40) {
      A.step(1 / 30); fallT += 1 / 30;
      if (Math.round(fallT * 30) % 30 === 0) { A.render(); maxCalls = Math.max(maxCalls, A.stats.calls); maxTris = Math.max(maxTris, A.stats.triangles); }
    }
    const sawPill = document.getElementById('cPill').textContent;
    const pulled = M.action('pull');
    const canopy = { stage: M.stage, brake: document.getElementById('cBrake').textContent };
    A.step(1 / 30); A.render(); const canopyCalls = A.stats.calls, canopyTris = A.stats.triangles;
    const canopyT = land(A);
    return { buttons, early, t: f.t, y0, hold, cut, fallT, pulled, canopy, canopyT, landed: M.canopy.state, status: M.status, sawPill, planeCalls, planeTris, maxCalls, maxTris, canopyCalls, canopyTris, card: document.getElementById('chaseBody').textContent };
  }, [FLY, LAND]);
  expect(r.buttons).toEqual(['▲ Climb', '▼ Descend', false]);
  expect(r.early, 'no jump before the ring').toBe(false);
  expect(r.t, 'the drop run takes well under a minute').toBeLessThan(45);
  expect(r.y0).toBeGreaterThanOrEqual(1800);
  expect(r.hold).toBe('hold');
  expect(r.cut, 'about a 10 s cutscene').toBeGreaterThan(9.5);
  expect(r.cut).toBeLessThan(10.5);
  expect(r.fallT, 'freefall to the window').toBeGreaterThan(8);
  expect(r.fallT).toBeLessThan(35);
  expect(r.sawPill).toContain('PULL NOW');
  expect(r.pulled).toBe('open');
  expect(r.canopy).toEqual({ stage: 'canopy', brake: 'Brake' });
  expect(r.landed, 'the autopilot lands on the deck').toBe('landed');
  expect(r.canopyT, 'under a minute under the canopy').toBeLessThan(60);
  expect(r.status).toBe('open');
  expect(r.card).toContain('ON DECK');
  for (const [calls, tris] of [[r.planeCalls, r.planeTris], [r.maxCalls, r.maxTris], [r.canopyCalls, r.canopyTris]]) {
    expect(calls).toBeLessThan(250);
    expect(tris).toBeLessThan(400000);
  }
  await page.click('#chaseBody [data-maui="quit"]');
  await expect(page.locator('#title')).toBeVisible();
  expect(await page.evaluate(() => window.__agent.state.state)).toBe('title');
  expect(errors).toEqual([]);
});

test('Maui Drop: no green light below jump height; too early or too late fails and retries the freefall; a splash off the boat retries the canopy', async ({ page }) => {
  test.setTimeout(180000);
  const errors = await open(page);
  await page.click('#cases [data-place="maui"]');
  await page.click('#begin');
  const r = await page.evaluate((src) => {
    const A = window.__agent, M = A.maui, fly = eval(src);
    A.paused = true; M.action('go');
    const low = fly(A, false); // over the ring at 1,400 m: refused
    // Turn back round and climb.
    M.action('again'); fly(A, true); M.action('jump'); M.action('skip');
    const jump = { x: M.jump.x, z: M.jump.z };
    const early = M.action('pull');
    const earlyCard = document.getElementById('chaseBody').textContent;
    M.action('retry');
    const back = { stage: M.stage, status: M.status, y: M.diver.y, x: M.diver.x - jump.x };
    let t = 0; while (M.status === 'playing' && t < 60) { M.input.keys.dive = true; A.step(1 / 30); t += 1 / 30; }
    M.input.keys.dive = false;
    const late = M.status, lateCard = document.getElementById('chaseBody').textContent;
    // Now open in the window and steer round in circles: a splash off the boat.
    M.action('retry'); while (M.diver.y > 900) A.step(1 / 30); M.action('pull');
    const open = { x: M.canopy.x, y: M.canopy.y };
    t = 0; while (M.status === 'playing' && t < 120) { M.input.keys.right = true; A.step(1 / 30); t += 1 / 30; }
    M.input.keys.right = false;
    const missCard = document.getElementById('chaseBody').textContent, missed = M.canopy.state;
    M.action('recanopy');
    const again = { stage: M.stage, status: M.status, x: M.canopy.x - open.x, y: M.canopy.y - open.y };
    // Steer inland: the canopy comes down on the hillside, not under it.
    let worst = 1e9; t = 0;
    while (M.status === 'playing' && t < 120) { const k = M.canopy; let a = -Math.PI / 2 - k.heading; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; M.input.keys.left = a < -0.1; M.input.keys.right = a > 0.1; A.step(1 / 30); t += 1 / 30; worst = Math.min(worst, M.canopy.y - M.ground(M.canopy.x, M.canopy.z)); }
    M.input.keys.left = M.input.keys.right = false;
    const ashore = { state: M.canopy.state, ashore: M.canopy.ashore, x: M.canopy.x, above: worst, card: document.getElementById('chaseBody').textContent };
    return { refused: low.refused, early, earlyCard, back, late, lateCard, missCard, missed, again, ashore };
  }, FLY);
  expect(r.refused, 'Jump is refused over the ring below 1,800 m').toBe(false);
  expect(r.early).toBe('early');
  expect(r.earlyCard).toContain('Too high');
  expect(r.earlyCard).toContain('Jump again (freefall only)');
  expect(r.back.stage).toBe('fall');
  expect(r.back.status).toBe('playing');
  expect(Math.abs(r.back.x), 'the retry starts from the same jump').toBeLessThan(1);
  expect(r.late).toBe('failed');
  expect(r.lateCard).toContain('Too low');
  expect(r.missed).toBe('missed');
  expect(r.missCard).toContain('Missed the boat');
  expect(r.again.stage).toBe('canopy');
  expect(r.again.status).toBe('playing');
  expect(Math.abs(r.again.x) + Math.abs(r.again.y), 'the canopy restarts where it opened').toBeLessThan(1);
  expect(r.ashore.state).toBe('missed');
  expect(r.ashore.ashore, 'came down on the land').toBe(true);
  expect(r.ashore.x, 'west of the beach').toBeLessThan(-60);
  expect(r.ashore.above, 'never below the ground').toBeGreaterThan(-0.5);
  expect(r.ashore.card).toContain('Down on the island');
  expect(errors).toEqual([]);
});
