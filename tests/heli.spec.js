// The bonus night flight (src/heli/): picked on the title, Take off flies a helicopter over Florence at
// night; an autopilot that follows him, matches his climbs and dives and climbs when warned wins within
// about a minute; flying into the dome without climbing knocks you back; Climb rises, Descend sinks to
// just over the roofs and letting go holds your height; too far above or below hides him; losing him
// for 12 s ends the flight with a retry; Back to the title turns the city back to day; every view
// stays within the phone budget.
const { test, expect } = require('@playwright/test');
const H_CRUISE = 52;

async function open(page, q = '') {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`/index.html${q}`);
  await page.waitForFunction(() => window.__agent && window.__agent.stats.frames > 2, null, { timeout: 60000 });
  return errors;
}

// Follows his line across the route, straightening up, climbs while the warning shows and otherwise
// matches his height.
const FLY = `(A, steps, each) => {
  const H = A.heli;
  for (let i = 0; i < steps && H.status === 'flying'; i++) {
    const p = H.player, want = (H.villain.d - p.d) * 0.03 - p.psi * 2, dy = H.villain.y - p.y;
    H.input.keys.left = want < -0.05; H.input.keys.right = want > 0.05;
    H.input.keys.climb = !!H.warn || dy > 3; H.input.keys.down = !H.warn && dy < -3;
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
    const down = document.getElementById('cDown').getBoundingClientRect(), speedo = document.getElementById('cSpeedo').getBoundingClientRect();
    const downShown = down.width > 50 && down.left < innerWidth / 2 && down.bottom > innerHeight - 100;
    const apart = down.right <= speedo.left || down.top >= speedo.bottom || down.bottom <= speedo.top;
    let maxCalls = 0, maxTris = 0, maxY = 0, maxHim = 0, minHim = 1e9, minY = 1e9;
    fly(A, 30 * 80, (i) => { if (i % 15 === 0) { A.render(); maxCalls = Math.max(maxCalls, A.stats.calls); maxTris = Math.max(maxTris, A.stats.triangles); } maxY = Math.max(maxY, H.player.y); minY = Math.min(minY, H.player.y); maxHim = Math.max(maxHim, H.villain.y); minHim = Math.min(minHim, H.villain.y); });
    return { downShown, apart, state: A.state.state, status: H.status, t: H.total, maxCalls, maxTris, maxY, minY, maxHim, minHim, crashes: H.player.crashes, card: document.getElementById('chaseBody').textContent };
  }, FLY);
  expect(r.state).toBe('heli');
  expect(r.downShown, 'Descend in the bottom left corner').toBe(true);
  expect(r.apart, 'clear of the speedometer').toBe(true);
  expect(r.status, 'the flight is won').toBe('done');
  expect(r.card).toContain('Back to the title');
  expect(r.t, 'about a minute').toBeLessThan(75);
  expect(r.maxHim, 'he climbs over the dome').toBeGreaterThan(110);
  expect(r.minHim, 'he dives below cruise height').toBeLessThan(H_CRUISE - 10);
  expect(r.maxY, 'the autopilot climbed when warned').toBeGreaterThan(60);
  expect(r.minY, 'and descended after him').toBeLessThan(H_CRUISE - 5);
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
    // Climb for 2 s, let go for 4 s, then Descend for 6 s.
    const y0 = H.player.y; H.input.keys.climb = true; for (let i = 0; i < 60; i++) A.step(1 / 30);
    out.rose = H.player.y - y0; H.input.keys.climb = false; for (let i = 0; i < 120; i++) A.step(1 / 30);
    out.held = H.player.y - y0;
    H.input.keys.down = true; for (let i = 0; i < 180; i++) A.step(1 / 30); H.input.keys.down = false;
    out.floor = H.player.y; out.downBtn = document.getElementById('cDown').textContent;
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
  expect(r.held, 'letting go holds your height').toBeGreaterThan(15);
  expect(r.floor, 'Descend sinks to just over the roofs').toBeLessThan(31);
  expect(r.floor, 'and no lower').toBeGreaterThanOrEqual(30);
  expect(r.downBtn).toBe('Descend');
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

test('he climbs and dives more on the steeper variants, and too far above or below hides him', async ({ page }) => {
  await open(page, '?case=heli');
  const r = await page.evaluate(async () => {
    const F = await import('/src/heli/flight.js'), V = (await import('/src/heli/heli.js')).HELI_VARIANTS;
    // How far his height profile takes him from cruise, on average, over the loop.
    const swing = (t) => { let sum = 0, n = 0; for (let s = 300; s < 2400; s += 5) { sum += Math.abs(F.profile(s, t) - F.CRUISE - 4); n++; } return sum / n; };
    const out = { gentle: swing(V['alt-gentle']), medium: swing({}), steep: swing(V['alt-steep']), flat: swing({ alt: 0 }) };
    const A = window.__agent; A.paused = true; A.act('chase');
    const H = A.heli; H.action('fly');
    // Hold him 30 m above you: out of the window, so out of sight, and the pill says climb.
    for (let i = 0; i < 30; i++) { H.player.y = 30; H.villain.y = 75; A.step(1 / 30); }
    out.window = H.tune.window; out.visible = H.sight.visible || H.streak > 0; out.pill = document.getElementById('cPill').textContent;
    return out;
  });
  expect(r.flat, 'alt 0 keeps him at cruise').toBe(0);
  expect(r.medium, 'medium swings more than gentle').toBeGreaterThan(r.gentle * 1.3);
  expect(r.steep, 'steep swings more than medium').toBeGreaterThan(r.medium * 1.2);
  expect(r.window).toBe(16);
  expect(r.visible, 'out of sight').toBe(false);
  expect(r.pill).toContain("Climb, he's above you");
});

test('the Duomo front, the nave and Palazzo Vecchio block the line of sight', async ({ page }) => {
  await open(page, '?case=heli');
  const r = await page.evaluate(async () => {
    const F = await import('/src/heli/flight.js');
    return {
      front: F.lineClear(-160, 30, 0, -80, 30, 0), // west to east through the front at 30 m
      nave: F.lineClear(-72, 30, -40, -72, 30, 40), // north to south across the nave just under its roof
      palazzo: F.lineClear(-70, 35, 465, 40, 35, 465), // west to east through the palazzo's block
      over: F.lineClear(-72, 45, -40, -72, 45, 40), // over the nave's roof
      insideNave: !!F.inside(-72, 30, 0), insideNaveEdge: !!F.inside(-116.5, 30, 0),
    };
  });
  expect(r.front, 'the front hides him').toBe(false);
  expect(r.nave, 'the nave hides him').toBe(false);
  expect(r.palazzo, 'Palazzo Vecchio hides him').toBe(false);
  expect(r.over, 'over the roof you see him').toBe(true);
  expect(r.insideNave).toBe(true);
  expect(r.insideNaveEdge).toBe(true);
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
