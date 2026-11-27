// QA checks for docs/AUDIO_DIRECTION.md. Check names are prefixed "[audio]".
//  - trigger hooks: every sound fires on its game event (SFX event log, not waveform analysis)
//  - every patch renders audible output; mix ordering (hits > footsteps, whiff < hits)
//  - cold load: audio stays silent until a real user gesture unlocks the AudioContext
//  - mute: the HUD button / M key fully silences output and persists across a reload
import { H, raf, inter, openPaused, stepUntil, toWin, toMatchEnd, BASE, withTest } from './scenarios.mjs';

// Headless Chromium does not enforce the autoplay policy on Web Audio (verified: the context
// runs before any gesture even with --autoplay-policy=user-gesture-required). This init script
// models the real rule: contexts start suspended and resume() only succeeds while the page has
// transient user activation (navigator.userActivation.isActive), i.e. inside a trusted input event.
const AUTOPLAY_POLICY_SHIM = `(() => {
  const Native = window.AudioContext;
  window.__gestureResumes = 0; window.__blockedResumes = 0;
  window.AudioContext = class extends Native {
    constructor(...a) { super(...a); super.suspend(); }
    resume() {
      if (!(navigator.userActivation && navigator.userActivation.isActive)) { window.__blockedResumes++; return new Promise(() => {}); }
      window.__gestureResumes++; return super.resume();
    }
  };
})();`;

export async function runAudioChecks(browser, checkRaw, errors) {
  const check = (name, ok, detail) => checkRaw(`[audio] ${name}`, ok, detail);
  const V = { width: 1280, height: 720 };
  const names = (s, since = 0) => s.audio.log.filter((e) => e.tick >= since).map((e) => e.name);

  // ---------------------------------------------------------------- stingers on banners
  {
    const { page, ctx } = await openPaused(browser, '?cpu=off&mute=0', V, errors);
    const s = await stepUntil(page, (q) => q.phase === 'fight', 400);
    const log = s.audio.log;
    const r = log.find((e) => e.name === 'stinger_round'), f = log.find((e) => e.name === 'stinger_fight');
    check('ROUND banner fires stinger_round, FIGHT! fires stinger_fight (in that order)', !!r && !!f && r.tick < f.tick, log.map((e) => e.name).join(','));
    await ctx.close();
  }

  // ---------------------------------------------------------------- hits, grunts, hurt, whiff, foley
  for (const [p1, p2] of [['kessa', 'brom'], ['brom', 'kessa']]) {
    const { page, ctx } = await openPaused(browser, `?cpu=off&mute=0&p1=${p1}&p2=${p2}`, V, errors);
    for (const kind of ['light', 'heavy', 'special']) {
      let s = await H(page, 'setup', { p1x: 1100, p2x: 1230 });
      const t0 = s.tick;
      await H(page, 'tap', 0, kind);
      s = await stepUntil(page, (q) => q.hits.length > 0, 90);
      s = await H(page, 'step', 2);
      const n = names(s, t0);
      check(`${p1} ${kind} hit fires hit_${kind}_${p1}`, n.includes(`hit_${kind}_${p1}`), n.join(','));
      if (kind === 'light') check(`${p1} light attack has no exertion grunt (light stays crisp)`, !n.includes(`grunt_${p1}`));
      else {
        check(`${p1} ${kind} start fires the exertion stand-in grunt_${p1}`, n.includes(`grunt_${p1}`));
        check(`${p1} ${kind} hit makes the defender fire hurt_${p2}`, n.includes(`hurt_${p2}`));
      }
      check(`${p1} ${kind}: a connecting attack does not also fire a whiff`, !n.includes('whiff'));
    }
    // whiff: attack into empty space
    let s = await H(page, 'setup', { p1x: 700, p2x: 1500 });
    let t0 = s.tick;
    await H(page, 'tap', 0, 'light');
    s = await H(page, 'step', 40);
    let n = names(s, t0);
    check(`${p1} missed attack fires exactly one whiff and no hit sound`, n.filter((x) => x === 'whiff').length === 1 && !n.some((x) => x.startsWith('hit_')), n.join(','));
    // footsteps + landing
    s = await H(page, 'setup', { p1x: 700, p2x: 1500 }); t0 = s.tick;
    await H(page, 'hold', 0, { right: true });
    s = await H(page, 'step', 80);
    await H(page, 'hold', 0, {});
    n = names(s, t0);
    check(`${p1} walking fires footsteps step_${p1}`, n.filter((x) => x === `step_${p1}`).length >= 3, `${n.filter((x) => x === `step_${p1}`).length} steps in 80 ticks`);
    t0 = s.tick;
    await H(page, 'tap', 0, 'up');
    s = await stepUntil(page, (q) => q.fighters[0].state === 'land', 120);
    n = names(s, t0);
    check(`${p1} landing fires land_${p1}`, n.includes(`land_${p1}`));
    await ctx.close();
  }

  // ---------------------------------------------------------------- round win / KO / match end / rematch / touch press
  {
    const { page, ctx } = await openPaused(browser, '?cpu=off&mute=0', V, errors);
    let s = await toWin(page);
    let n = s.audio.log.map((e) => e.name);
    check('K.O. fires stinger_ko', n.includes('stinger_ko'));
    check('round win fires the ui_pip blip', n.includes('ui_pip'));
    s = await toMatchEnd(page);
    check('match end fires stinger_victory', s.audio.log.some((e) => e.name === 'stinger_victory'));
    await H(page, 'step', 40);
    const t0 = s.tick + 40;
    await H(page, 'tap', 0, 'light');
    s = await H(page, 'step', 2);
    check('rematch confirm fires ui_confirm', names(s, t0).includes('ui_confirm'));
    await ctx.close();
  }
  {
    const c = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const page = await c.newPage();
    page.on('pageerror', (e) => errors.push(`audio-touch: ${e.message}`));
    await page.goto(BASE + withTest('?cpu=off&mute=0'));
    await page.waitForFunction(() => window.__sh16?.ready);
    await H(page, 'pause');
    await H(page, 'setup', { p1x: 900, p2x: 1600 });
    const t = await H(page, 'touchTargets');
    await page.touchscreen.tap(t.light.x, t.light.y);
    const s = await H(page, 'step', 1);
    check('touch attack button fires ui_press', s.audio.log.some((e) => e.name === 'ui_press'));
    await c.close();
  }

  // ---------------------------------------------------------------- every patch renders + mix ordering
  {
    const { page, ctx } = await openPaused(browser, '?cpu=off&mute=0', V, errors);
    await page.mouse.click(5, 5);   // a gesture, in case the browser gates the context
    const all = await H(page, 'soundNames');
    // offline render through the real engine + bus gains + limiter: deterministic, independent of
    // real-time sampling (short sounds like footsteps are ~20 ms and slip between animation frames)
    const peaks = {};
    for (const name of all) peaks[name] = (await H(page, 'measureSound', name)).peak;
    const silent = all.filter((n) => !(peaks[n] > 0.004));
    check(`all ${all.length} procedural sounds render audible output`, silent.length === 0, silent.length ? `silent: ${silent.join(',')}` : Object.entries(peaks).map(([k, v]) => `${k}=${v.toFixed(3)}`).join(' '));
    const hits = all.filter((n) => n.startsWith('hit_'));
    const minHit = Math.min(...hits.map((h) => peaks[h]));
    const maxFoley = Math.max(peaks.step_kessa, peaks.step_brom);
    check('mix: every hit is clearly louder than footsteps (>= 2x)', minHit >= maxFoley * 2, `quietest hit ${minHit.toFixed(3)} vs loudest step ${maxFoley.toFixed(3)}`);
    check('mix: whiff is quieter than every hit (never mistaken for a hit)', peaks.whiff < minHit, `whiff ${peaks.whiff.toFixed(3)} vs quietest hit ${minHit.toFixed(3)}`);
    check('mix: Brom landing is heavier than Kessa landing', peaks.land_brom > peaks.land_kessa, `brom ${peaks.land_brom.toFixed(3)} kessa ${peaks.land_kessa.toFixed(3)}`);
    const stMin = Math.min(peaks.stinger_round, peaks.stinger_fight, peaks.stinger_ko, peaks.stinger_victory);
    check('mix: stingers sit well above footsteps', stMin >= maxFoley * 2, `quietest stinger ${stMin.toFixed(3)}`);
    await ctx.close();
  }

  // ---------------------------------------------------------------- cold load: silent until a real gesture
  {
    const c = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await c.addInitScript(AUTOPLAY_POLICY_SHIM);
    const page = await c.newPage();
    page.on('pageerror', (e) => errors.push(`audio-cold: ${e.message}`));
    await page.goto(BASE + withTest('?cpu=off&mute=0'));
    await page.waitForFunction(() => window.__sh16?.ready);
    await page.waitForTimeout(1500);   // VS screen + banner stingers try to play before any gesture
    let s = await H(page, 'snapshot');
    const preState = s.audio.state;
    const preRendered = s.audio.log.filter((e) => e.rendered).length;
    const prePeak = await H(page, 'audioPeak', 300);
    check('cold load: AudioContext stays suspended before any user gesture', preState === 'suspended', `state=${preState}`);
    check('cold load: nothing is audible before the first gesture', preRendered === 0 && prePeak === 0, `rendered=${preRendered} peak=${prePeak}`);
    await page.touchscreen.tap(422, 150);   // first touch on the stage
    await page.waitForTimeout(250);
    s = await H(page, 'snapshot');
    const gestureResumes = await page.evaluate(() => window.__gestureResumes);
    check('cold load: first touch unlocks audio (resume() called inside the gesture)', s.audio.state === 'running' && gestureResumes >= 1, `state=${s.audio.state} gestureResumes=${gestureResumes}`);
    await H(page, 'playSound', 'stinger_fight');
    const post = await H(page, 'audioPeak', 500);
    check('cold load: sound is audible after the first touch', post > 0.01, `peak ${post.toFixed(3)}`);
    await c.close();
  }

  // ---------------------------------------------------------------- mute: HUD button + M key + persistence
  {
    const c = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const page = await c.newPage();
    page.on('pageerror', (e) => errors.push(`audio-mute: ${e.message}`));
    await page.goto(BASE + withTest('?cpu=off'));
    await page.waitForFunction(() => window.__sh16?.ready);
    await H(page, 'setup', { p1x: 900, p2x: 1600 });
    await page.waitForTimeout(200);
    await page.touchscreen.tap(5, 5);
    const m = await H(page, 'muteTarget');
    // mute button layout: inside the bottom strip, clear of the stick and attack buttons
    let s = await H(page, 'snapshot');
    const mr = { x: m.x - m.r, y: m.y - m.r, w: m.r * 2, h: m.r * 2 };
    const others = s.touchRects.slice(0, 4);
    check('mute button sits in the bottom control strip without overlapping stick/buttons', mr.y >= s.screen.H * 0.78 - 0.5 && !others.some((r) => inter(r, mr)), `at (${m.x.toFixed(0)},${m.y.toFixed(0)}) r=${m.r.toFixed(0)}`);
    await page.touchscreen.tap(m.x, m.y);
    await page.waitForTimeout(100);
    s = await H(page, 'snapshot');
    check('tapping the HUD mute button mutes', s.audio.muted === true);
    const all = await H(page, 'soundNames');
    for (const n of all) await H(page, 'playSound', n);
    const mutedPeak = await H(page, 'audioPeak', 800);
    check('mute fully silences output (all sounds played, output peak exactly 0)', mutedPeak === 0, `peak ${mutedPeak}`);
    await page.reload();
    await page.waitForFunction(() => window.__sh16?.ready);
    await page.touchscreen.tap(5, 5);
    s = await H(page, 'snapshot');
    for (const n of ['stinger_ko', 'hit_heavy_brom']) await H(page, 'playSound', n);
    const reloadPeak = await H(page, 'audioPeak', 500);
    check('mute persists across a reload in the same session, still silent', s.audio.muted === true && reloadPeak === 0, `muted=${s.audio.muted} peak=${reloadPeak}`);
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(100);
    s = await H(page, 'snapshot');
    await H(page, 'playSound', 'stinger_fight');
    const unmutedPeak = await H(page, 'audioPeak', 500);
    check('M key unmutes and sound is audible again', s.audio.muted === false && unmutedPeak > 0.01, `muted=${s.audio.muted} peak=${unmutedPeak.toFixed(3)}`);
    await c.close();
  }
  void raf;
}
