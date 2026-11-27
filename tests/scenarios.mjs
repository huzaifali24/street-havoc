// Shared Playwright helpers that drive the game (via window.__sh16) into specific
// presentation states: VS screen, round banner, combo counter, win quote, match end.
// Used by tests/qa.mjs (assertions) and tests/screenshots.mjs (captures).
export const BASE = process.env.BASE || 'http://localhost:5173/';
/** Production builds only expose the test hooks / debug overlay when asked via the URL. */
export const withTest = (query) => (query.includes('?') ? query + '&' : (query || '') + '?') + 'test=1&debug=1';

export const H = (page, fn, ...args) => page.evaluate(([fn, args]) => window.__sh16[fn](...args), [fn, args]);
export const raf = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
export const inter = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export const inside = (r, W, H) => r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= W + 0.5 && r.y + r.h <= H + 0.5;

/**
 * Navigate and wait for the game's test hooks. Retries the load once (a cold page load under
 * software WebGL can be slow), and records any navigation after load as an error so an
 * unexpected reload is reported instead of surfacing as a confusing "context destroyed".
 */
export async function gotoReady(page, url, errors) {
  for (let attempt = 0; ; attempt++) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(() => window.__sh16?.ready, null, { timeout: 60000 });
      break;
    } catch (e) {
      if (attempt >= 1) throw e;
    }
  }
  page.on('framenavigated', (f) => { if (f === page.mainFrame() && errors) errors.push(`unexpected navigation: ${f.url()}`); });
}

export async function openPaused(browser, query, viewport, errors) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  if (errors) {
    page.on('pageerror', (e) => errors.push(`${query}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${query}: ${m.text()}`); });
  }
  await gotoReady(page, BASE + withTest(query), errors);
  await H(page, 'pause');
  return { page, ctx };
}

/** Screen rects of both fighters (union of their hurtboxes). */
export function fighterRects(s) {
  return s.fighters.map((f) => {
    const z = s.camera.zoom;
    const xs = f.hurtboxes.flatMap((r) => [r.x, r.x + r.w]), ys = f.hurtboxes.flatMap((r) => [r.y, r.y + r.h]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    return { x: (minX - s.camera.cx) * z + s.screen.W / 2, y: (minY - s.camera.cy) * z + s.screen.H / 2, w: (maxX - minX) * z, h: (maxY - minY) * z };
  });
}

export async function stepUntil(page, pred, max = 400) {
  let s = await H(page, 'snapshot');
  for (let i = 0; i < max && !pred(s); i++) s = await H(page, 'step', 1);
  return s;
}

/** Fresh page is in the VS phase; step to `tick` of it. */
export async function toVs(page, tick = 50) {
  return stepUntil(page, (s) => s.phase !== 'vs' || s.vs.t >= tick);
}

/** Step to the given banner text, in its 'hold' phase. */
export async function toBanner(page, text) {
  return stepUntil(page, (s) => s.banner && s.banner.text === text && s.banner.phase === 'hold', 600);
}

/** Kessa (P1) lands two Snap Kicks on Brom inside the combo window. */
export async function toCombo(page) {
  await H(page, 'setup', { p1x: 1100, p2x: 1230 });
  let s = await H(page, 'snapshot');
  for (let k = 0; k < 4 && !s.combo.visible; k++) {
    const before = s.hits.length;
    await H(page, 'tap', 0, 'light');
    s = await stepUntil(page, (q) => q.hits.length > before, 40);
    if (s.combo.visible) break;
    s = await stepUntil(page, (q) => q.fighters[0].state === 'idle' && !q.fighters[1].invulnerable && q.fighters[1].state !== 'hurt', 60);
  }
  return s;
}

/** P1 KOs P2 and the win banner + quote is on screen (hold phase). */
export async function toWin(page, { finalRound = false } = {}) {
  await H(page, 'setup', { p1x: 1100, p2x: 1230, hp: [950, 30] });
  if (finalRound) await page.evaluate(() => { window.__game.scene.getScene('fight').hud.wins = [1, 0]; });
  await H(page, 'tap', 0, 'light');
  await stepUntil(page, (s) => s.phase === 'ko', 60);
  return stepUntil(page, (s) => s.banner && s.banner.text.endsWith('WINS') && s.banner.phase === 'hold', 200);
}

export async function toMatchEnd(page) {
  await toWin(page, { finalRound: true });
  return stepUntil(page, (s) => s.phase === 'matchEnd' && s.banner?.phase === 'hold', 260);
}
