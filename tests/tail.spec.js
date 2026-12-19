// The Night Tail mission (src/tail/): picked on the title, it starts a night San Gimignano; the AI
// playtester's efficient follower sees his door after 30–45 s; every play takes another route;
// lamplight, closeness and standing make him notice you, while shadows, crouching, doorways and walls
// hide you; full Heat makes him bolt and a missed sprint fails the mission; pause shows the map; Back
// to the title leaves cleanly; every view stays within the phone budget.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { SEEDED } = require('./playtest/report.js');

async function open(page, q = '?case=tail') {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`/index.html${q}`);
  await page.waitForFunction(() => window.__agent && window.__agent.stats.frames > 2, null, { timeout: 60000 });
  return errors;
}

test('the title picks Night Tail; a careful follower sees his door after 30–45 s, within the phone budget', async ({ page }) => {
  test.setTimeout(180000);
  await page.addInitScript(SEEDED);
  const errors = await open(page, '');
  await page.click('#cases [data-place="tail"]');
  await expect(page.locator('#cases [data-place="tail"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#begin')).toHaveText('Start the tail');
  await expect(page.locator('#start')).toBeHidden();
  await page.click('#begin');
  await expect(page.locator('#chaseBody')).toContainText('which door he goes into');
  await expect(page.locator('#tCrouch')).toBeHidden(); // under the card
  await page.click('#chaseBody [data-tail="go"]');
  await expect(page.locator('#tCrouch')).toBeVisible();
  await expect(page.locator('#tHeat')).toBeVisible();
  const r = await page.evaluate(async () => {
    const A = window.__agent; A.paused = true;
    const P = await import('/tests/playtest/drivers.js');
    let maxCalls = 0, maxTris = 0, n = 0;
    const step = A.step; A.step = (dt) => { step(dt); if (n++ % 20 === 0) { A.render(); maxCalls = Math.max(maxCalls, A.stats.calls); maxTris = Math.max(maxTris, A.stats.triangles); } };
    const run = P.PLAY.tail(A, 'efficient', 3); A.step = step;
    return { run, maxCalls, maxTris, status: A.tail.status, card: document.getElementById('chaseBody').textContent, state: A.state.state };
  });
  expect(r.state).toBe('tail');
  expect(r.run.result, 'the careful follower wins').toBe('won');
  expect(r.run.perTry[0].s, 'about 30 to 45 s of following').toBeGreaterThan(30);
  expect(r.run.perTry[0].s).toBeLessThan(47);
  expect(r.run.perTry[0].looks, 'he looked back on the way').toBeGreaterThan(0);
  expect(r.card).toContain('UNSEEN');
  expect(r.card).toContain('Follow another route');
  expect(r.maxCalls, 'draw calls').toBeLessThan(250);
  expect(r.maxTris, 'triangles').toBeLessThan(400000);
  expect(errors).toEqual([]);
});

test('every play takes another route, along the streets', async ({ page }) => {
  const errors = await open(page);
  const r = await page.evaluate(() => {
    const A = window.__agent; A.paused = true; A.act('chase');
    const T = A.tail, routes = new Set(); let off = 0, len = 0;
    for (let k = 0; k < 8; k++) {
      T.action('retry'); routes.add(T.route.nodes.join('>')); len = Math.max(len, T.route.len);
      for (let i = 0; i < T.route.x.length; i++) if (!T.walkable(T.route.x[i], T.route.z[i])) off++;
    }
    return { routes: routes.size, off, len };
  });
  expect(r.routes, 'different routes').toBeGreaterThanOrEqual(5);
  expect(r.off, 'every route point is on a street').toBe(0);
  expect(r.len).toBeLessThan(90);
  expect(errors).toEqual([]);
});

test('lamplight, standing and closeness give you away; shadows, crouching, doorways and walls hide you', async ({ page }) => {
  const errors = await open(page);
  const r = await page.evaluate(async () => {
    const R = await import('/src/tail/rules.js');
    const tune = R.tuneFor(), out = {};
    // He stands on Via San Giovanni at (2, 40) looking north, back up the street toward the piazza.
    const v = { x: 2, z: 40, face: Math.PI, state: 'look', turnK: 1 };
    // A lit point and a dark point 9 to 15 m up the street from him.
    let lit = null, dark = null;
    for (let z = 25; z <= 31; z += 0.5) for (let x = -0.8; x <= 2.8; x += 0.4) {
      if (!R.walkable(x, z) || !R.sightClear(v.x, v.z, x, z)) continue;
      const L = R.lightAt(x, z); if (!lit || L > R.lightAt(...lit)) lit = [x, z]; if (!dark || L < R.lightAt(...dark)) dark = [x, z];
    }
    const ex = (x, z, stance, vv = v) => R.exposure(vv, { x, z, stance }, tune, {});
    out.litL = R.lightAt(...lit); out.darkL = R.lightAt(...dark);
    out.litWalk = ex(...lit, 'walk').seen; out.darkWalk = ex(...dark, 'walk').seen; out.darkCrouch = ex(...dark, 'crouch').seen;
    out.litWall = ex(...lit, 'wall').seen; out.hidden = ex(...lit, 'hidden').seen;
    out.backTurned = ex(...lit, 'walk', { ...v, state: 'walk', turnK: 0, face: 0 }).seen;
    out.tooClose = ex(2, 36.5, 'walk', { ...v, state: 'walk', turnK: 0, face: 0 }).close;
    out.closeCrouch = ex(2, 36.5, 'crouch', { ...v, state: 'walk', turnK: 0, face: 0 }).close;
    out.running = ex(2, 30, 'run', { ...v, state: 'walk', turnK: 0, face: 0 }).close;
    out.corner = R.sightClear(2, 40, 40, 6); // Via del Castello is round the corner from him
    // Heat: rises while seen, cools when not.
    let h = 0; for (let i = 0; i < 30; i++) h = R.heatStep(h, { seen: out.litWalk, close: 0 }, 1 / 30, tune); out.heat1s = h;
    for (let i = 0; i < 60; i++) h = R.heatStep(h, { seen: 0, close: 0 }, 1 / 30, tune); out.cooled = h;
    out.spots = R.SPOTS.length; out.doors = R.SPOTS.filter((s) => s.kind === 'door').length; out.carts = R.SPOTS.filter((s) => s.kind !== 'door').length;
    out.darkDoors = R.SPOTS.filter((s) => s.kind === 'door').every((s) => R.lightAt(s.x, s.z) <= 0.42);
    return out;
  });
  expect(r.litL, 'a lamp lights part of the street').toBeGreaterThan(0.5);
  expect(r.darkL, 'and part of it is in shadow').toBeLessThan(0.3);
  expect(r.litWalk, 'standing in lamplight in his view').toBeGreaterThan(0.4);
  expect(r.darkWalk, 'shadow hides you better').toBeLessThan(r.litWalk * 0.75);
  expect(r.darkCrouch, 'crouching in shadow hides you best').toBeLessThan(r.darkWalk * 0.5);
  expect(r.litWall, 'flat against the wall').toBeLessThan(r.litWalk * 0.5);
  expect(r.hidden, 'in a doorway or behind a cart').toBe(0);
  expect(r.backTurned, 'his back turned: he does not see you').toBe(0);
  expect(r.tooClose, 'tailing too close gets noticed').toBeGreaterThan(0);
  expect(r.closeCrouch, 'unless you crouch').toBe(0);
  expect(r.running, 'running footsteps carry').toBeGreaterThan(0);
  expect(r.corner, 'corners block his view').toBe(false);
  expect(r.heat1s, 'a second in plain lamplight is a lot of Heat').toBeGreaterThan(25);
  expect(r.cooled, 'Heat cools while unseen').toBeLessThan(r.heat1s);
  expect(r.doors, 'dark doorways to hide in').toBeGreaterThan(30);
  expect(r.carts, 'carts and barrels').toBeGreaterThan(3);
  expect(r.darkDoors).toBe(true);
  expect(errors).toEqual([]);
});

test('Hide, Crouch and the keys; full Heat makes him bolt, a missed sprint fails; pause map; back to the title', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { const A = window.__agent; A.act('chase'); A.tail.action('go'); A.paused = true; });
  // Crouch by button and by key.
  await page.click('#tCrouch');
  expect(await page.evaluate(() => window.__agent.tail.p.crouch)).toBe(true);
  await page.keyboard.press('c');
  expect(await page.evaluate(() => window.__agent.tail.p.crouch)).toBe(false);
  const r = await page.evaluate(() => {
    const A = window.__agent, T = A.tail, out = {};
    // Next to a doorway: Hide slips into it; Hide again steps out.
    const s = T.SPOTS.find((q) => q.kind === 'door');
    T.p.x = s.hx + s.fx * 1.2; T.p.z = s.hz + s.fz * 1.2; T.p.path = null;
    A.step(1 / 30); out.near = !!T.nearSpot();
    out.hide = T.action('hide'); out.stance = T.p.stance; out.label = document.getElementById('tHide').textContent;
    A.step(1 / 30); out.label = document.getElementById('tHide').textContent;
    out.out = T.action('hide'); out.after = T.p.stance;
    // Full Heat: he bolts and the sprint starts; stand still and it runs out.
    T.action('retry'); T.heat = 101; A.step(1 / 30);
    out.bolt = T.villain.state; out.sprint = T.sprint; out.pill = document.getElementById('tPill').textContent; out.running = T.p.running;
    // Wait somewhere far from his whole route, so a route that doubles back cannot hand him back to you.
    let far = null, best = -1;
    for (let x = -80; x < 110; x += 2) for (let z = -146; z < 116; z += 2) {
      if (!T.walkable(x, z)) continue;
      let d = Infinity; for (let k = 0; k < T.route.x.length; k += 4) d = Math.min(d, Math.hypot(T.route.x[k] - x, T.route.z[k] - z));
      if (d > best) { best = d; far = [x, z]; }
    }
    for (let i = 0; i < 30 * 12 && T.status === 'tailing'; i++) { T.halt(); T.p.x = far[0]; T.p.z = far[1]; A.step(1 / 30); }
    out.status = T.status; out.why = T.why; out.card = document.getElementById('chaseBody').textContent;
    // Retry, and lose him: stay put while he walks away.
    T.action('retry'); for (let i = 0; i < 30 * 60 && T.status === 'tailing'; i++) { T.halt(); A.step(1 / 30); }
    out.lost = T.status; out.lostWhy = T.why;
    T.action('retry'); A.step(1 / 30);
    return out;
  });
  expect(r.near, 'the doorway is offered').toBe(true);
  expect(r.hide).toBe('door');
  expect(r.stance).toBe('hidden');
  expect(r.label).toBe('Step out');
  expect(r.out).toBe('out');
  expect(r.after).toBe('walk');
  expect(r.bolt, 'full Heat: he bolts').toBe('bolt');
  expect(r.sprint).toBeGreaterThan(5);
  expect(r.pill).toContain('running');
  expect(r.running, 'you sprint').toBe(true);
  expect(r.status, 'the missed sprint fails').toBe('lost');
  expect(r.why).toBe('blown');
  expect(r.card).toContain('Try again');
  expect(['sight', 'door']).toContain(r.lostWhy);
  // Space hides (or says there is nothing to hide behind), pause shows the map.
  await page.keyboard.press(' ');
  await page.evaluate(() => window.__agent.act('pause'));
  await expect(page.locator('#paused')).toBeVisible();
  await expect(page.locator('#pausedMap svg')).toHaveAttribute('aria-label', 'Map of San Gimignano');
  const back = await page.evaluate(() => { const A = window.__agent; A.tail.action('quit'); return { state: A.state.state, paused: A.state.paused, title: !document.getElementById('title').hidden, tailing: document.body.classList.contains('tailing') }; });
  expect(back).toEqual({ state: 'title', paused: false, title: true, tailing: false });
  expect(errors).toEqual([]);
});

test('the feel variants change his speed, the warning and Heat', async ({ page }) => {
  await open(page, '?case=tail&variant=tail-hard');
  const hard = await page.evaluate(() => { const A = window.__agent; A.paused = true; A.act('chase'); return A.tail.tune; });
  expect(hard.cue).toBeLessThan(1);
  expect(hard.speed).toBeGreaterThan(2.1);
});

test('phone screenshots of the tail, within budget', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(SEEDED);
  const errors = await open(page);
  const dir = path.join(__dirname, '..', 'phone-screenshots'); fs.mkdirSync(dir, { recursive: true });
  const t = await page.evaluate(() => {
    const A = window.__agent; A.paused = true; A.act('chase'); window.__reseed(5); A.tail.action('retry');
    const T = A.tail; T.walkTo(T.villain.x, T.villain.z);
    const steps = []; let calls = 0, tris = 0;
    for (let i = 0; i < 60; i++) { const t0 = performance.now(); A.step(1 / 30); steps.push(performance.now() - t0); if (i % 10 === 9) { A.render(); calls = Math.max(calls, A.stats.calls); tris = Math.max(tris, A.stats.triangles); } }
    steps.sort((a, b) => a - b);
    return { step: steps[30], calls, tris };
  });
  await page.screenshot({ path: path.join(dir, 'portrait-tail.png') });
  expect(t.calls).toBeLessThanOrEqual(250);
  expect(t.tris).toBeLessThanOrEqual(400000);
  expect(t.step, 'game work per frame').toBeLessThanOrEqual(4);
  expect(errors).toEqual([]);
});
