// QA checks for the docs/ART_DIRECTION.md polish pass (VS screen, round banner, combo counter,
// win quotes, portrait chips, damage ghost, screen shake, hit sparks, dust, rim light, palette).
// Every check name is prefixed "[polish]" so the original 186 Milestone-1 checks stay countable.
import { H, raf, inter, inside, openPaused, fighterRects, stepUntil, toVs, toBanner, toCombo, toWin, toMatchEnd, BASE } from './scenarios.mjs';

export async function runPolishChecks(browser, checkRaw, errors) {
  const check = (name, ok, detail) => checkRaw(`[polish] ${name}`, ok, detail);
  const V = { width: 1280, height: 720 };

  // ---------------------------------------------------------------- regression: same-tick trade
  // (found during this pass: when both fighters' hitboxes connected on the same tick, applying
  // the first hit cleared the second attacker's move and the game loop threw)
  {
    const tradeErrors = [];
    const { page, ctx } = await openPaused(browser, '?cpu=off&p1=kessa&p2=brom', V, tradeErrors);
    let traded = null;
    for (let offset = -3; offset <= 3 && !traded; offset++) {
      await H(page, 'setup', { p1x: 1120, p2x: 1230 });
      // Kessa's Snap Kick goes active after 5 ticks, Brom's Hook after 6: stagger the presses
      if (offset <= 0) { await H(page, 'tap', 1, 'light'); await H(page, 'step', -offset); await H(page, 'tap', 0, 'light'); }
      else { await H(page, 'tap', 0, 'light'); await H(page, 'step', offset); await H(page, 'tap', 1, 'light'); }
      const s = await stepUntil(page, (q) => q.hits.length >= 2 || q.tick > 0 && q.fighters.every((f) => f.state === 'idle') && q.hits.length > 0, 60);
      const ticks = new Set(s.hits.map((h) => h.tick));
      if (s.hits.length >= 2 && ticks.size === 1) traded = s;
    }
    check('Trade: both fighters hitting on the same tick register both hits without an error',
      !!traded && traded.hits.map((h) => h.attacker).sort().join() === '0,1' && tradeErrors.length === 0 && traded.fighters.every((f) => f.state === 'hurt'),
      traded ? `tick ${traded.hits[0].tick}, hp ${traded.fighters.map((f) => f.hp).join('/')}` : `no same-tick trade produced; errors: ${tradeErrors.join(' | ')}`);
    errors.push(...tradeErrors);
    await ctx.close();
  }

  // ---------------------------------------------------------------- VS screen
  {
    const { page, ctx } = await openPaused(browser, '?cpu=off', V, errors);
    let s = await H(page, 'snapshot');
    check('VS screen plays at match start', s.phase === 'vs' && s.vs.visible);
    await H(page, 'tap', 0, 'special'); await H(page, 'hold', 0, { right: true });
    const startTick = s.tick;
    s = await H(page, 'step', 30);
    check('VS: fighters locked, input ignored', s.fighters.every((f) => f.locked && f.state === 'idle') && s.fighters[0].x === 980, `p1 ${s.fighters[0].state} x=${s.fighters[0].x}`);
    await H(page, 'hold', 0, {});
    s = await stepUntil(page, (q) => q.phase !== 'vs', 300);
    const held = s.tick - startTick;
    check('VS: holds ~1.5 s then cuts to the round banner', held >= 95 && held <= 110 && s.phase === 'intro' && !s.vs.visible, `${held} ticks (${(held / 60).toFixed(2)} s)`);
    // ------------------------------------------------------------ round banner sequence
    const seq = []; let lockedThroughout = true; let firstFightTick = -1;
    await H(page, 'tap', 0, 'light');
    for (let i = 0; i < 200; i++) {
      s = await H(page, 'step', 1);
      const b = s.banner ? `${s.banner.text}:${s.banner.phase}` : '-';
      if (seq[seq.length - 1] !== b) seq.push(b);
      if (s.phase === 'intro' && !s.fighters.every((f) => f.locked)) lockedThroughout = false;
      if (s.phase === 'fight') { firstFightTick = i; break; }
    }
    const expect = ['ROUND 1:in', 'ROUND 1:hold', 'ROUND 1:out', 'FIGHT!:in', 'FIGHT!:hold', 'FIGHT!:out', '-'];
    const seqNoGaps = seq.filter((x, i) => !(x === '-' && i < seq.length - 1));
    check('Banner: ROUND 1 flashes in/holds/out, then FIGHT! the same way', JSON.stringify(seqNoGaps.slice(-7)) === JSON.stringify(expect), seqNoGaps.join(' > '));
    check('Banner: fighters locked until FIGHT! has cleared', lockedThroughout && firstFightTick > 0 && !s.banner && s.fighters.every((f) => !f.locked));
    await ctx.close();
  }

  // ---------------------------------------------------------------- rematch shows the banner again (no VS)
  {
    const { page, ctx } = await openPaused(browser, '?cpu=off', V, errors);
    await toMatchEnd(page);
    await H(page, 'step', 40);
    await H(page, 'tap', 0, 'light');
    const s = await H(page, 'step', 3);
    check('Rematch: replays the ROUND 1 banner (VS only once)', s.phase === 'intro' && s.banner?.text === 'ROUND 1' && !s.vs.visible, `phase=${s.phase} banner=${s.banner?.text}`);
    await ctx.close();
  }

  // ---------------------------------------------------------------- combo, shake, sparks, trail, quotes
  {
    const { page, ctx } = await openPaused(browser, '?cpu=off&p1=kessa&p2=brom', V, errors);
    // single hit: no combo readout
    await H(page, 'setup', { p1x: 1100, p2x: 1230 });
    await H(page, 'tap', 0, 'light');
    let s = await stepUntil(page, (q) => q.hits.length > 0, 40);
    check('Combo: a single hit shows no counter', !s.combo.visible);
    // light: no shake, small spark
    const light = s.hits[0];
    check('Shake: none on Light hits', light.shakeTicks === 0 && s.shake.left === 0, `ticks=${light.shakeTicks}`);
    check('Sparks: Light = small single spark', /_small$/.test(light.spark), light.spark);
    // trail ghost
    const pct = s.fighters[1].hp / s.fighters[1].maxHp;
    check('Damage ghost: bar drops immediately, ghost stays behind', s.trail[1] > pct + 0.01, `hp ${(pct * 100).toFixed(1)}% ghost ${(s.trail[1] * 100).toFixed(1)}%`);
    const mid = await H(page, 'step', 12);
    const end = await H(page, 'step', 13);
    check('Damage ghost: drains out over ~0.4 s', mid.trail[1] < s.trail[1] && mid.trail[1] > pct && Math.abs(end.trail[1] - pct) < 1e-6,
      `t0 ${(s.trail[1] * 100).toFixed(1)}% t+12 ${(mid.trail[1] * 100).toFixed(1)}% t+25 ${(end.trail[1] * 100).toFixed(1)}%`);
    // two hits inside the window -> combo 2 on Brom's side
    s = await toCombo(page);
    const cr = s.combo.rect;
    check('Combo: 2 hits within the window shows "2 HITS"', s.combo.visible && s.combo.count === 2 && s.combo.side === 1, `count=${s.combo.count} side=${s.combo.side}`);
    check('Combo: readout sits on the damaged fighter\'s side', cr && cr.x > s.screen.W / 2, cr ? `x=${cr.x.toFixed(0)}` : 'no rect');
    const fr = fighterRects(s);
    check('Combo: readout does not cover either fighter', cr && !fr.some((r) => inter(cr, r)));
    const gone = await stepUntil(page, (q) => !q.combo.visible, 120);
    const lingered = gone.tick - s.tick;
    check('Combo: fades/clears after a gap', !gone.combo.visible && lingered >= 60 && lingered <= 75, `cleared after ${lingered} ticks`);
    // gap longer than the window restarts the count
    await H(page, 'step', 30);
    const before = gone.hits.length;
    await H(page, 'tap', 0, 'light');
    s = await stepUntil(page, (q) => q.hits.length > before, 40);
    check('Combo: resets after a gap (next hit counts as 1)', s.hits[s.hits.length - 1].combo === 1 && !s.combo.visible);
    // heavy + special: shake 2–4 ticks, <=4 px, large spark — both fighters
    for (const [p1, p2] of [['kessa', 'brom'], ['brom', 'kessa']]) {
      const { page: pg, ctx: cx } = await openPaused(browser, `?cpu=off&p1=${p1}&p2=${p2}`, V, errors);
      for (const kind of ['heavy', 'special']) {
        await H(pg, 'setup', { p1x: 1100, p2x: 1230 });
        await H(pg, 'tap', 0, kind);
        let q = await stepUntil(pg, (x) => x.hits.length > 0, 90);
        const h = q.hits[0];
        const counts = [q.shake.left];
        for (let i = 0; i < 5; i++) { q = await H(pg, 'step', 1); counts.push(q.shake.left); }
        check(`Shake: ${p1} ${kind} nudges 2–4 ticks at <=4 px, then stops`, h.shakeTicks >= 2 && h.shakeTicks <= 4 && h.shakePx > 0 && h.shakePx <= 4 && counts[counts.length - 1] === 0,
          `${h.shakePx}px x ${h.shakeTicks} ticks, countdown ${counts.join(',')}`);
        check(`Sparks: ${p1} ${kind} = larger spark`, !/_small$/.test(h.spark), h.spark);
      }
      await cx.close();
    }
    await ctx.close();
  }

  // ---------------------------------------------------------------- win quotes
  {
    const seen = { kessa: new Set(), brom: new Set() };
    let allValid = true;
    for (const [p1, p2] of [['kessa', 'brom'], ['brom', 'kessa']]) {
      for (const seed of [1, 2, 3, 4, 5, 7, 11]) {
        const { page, ctx } = await openPaused(browser, `?cpu=off&p1=${p1}&p2=${p2}&seed=${seed}`, V, errors);
        const s = await toWin(page);
        const q = s.banner?.quote || '';
        if (!s.winQuotes[0].includes(q) || !q) allValid = false;
        seen[p1].add(q);
        await ctx.close();
      }
    }
    check('Win quote: one of the winner\'s own lines appears under "<NAME> WINS"', allValid);
    check('Win quote: varies between matches (2+ distinct lines per fighter)', seen.kessa.size >= 2 && seen.brom.size >= 2, `kessa ${[...seen.kessa].join(' | ')} ;; brom ${[...seen.brom].join(' | ')}`);
  }

  // ---------------------------------------------------------------- dust kicks
  for (const [p1, p2, landKey] of [['kessa', 'brom', 'vfx_dust_small'], ['brom', 'kessa', 'vfx_dust']]) {
    const { page, ctx } = await openPaused(browser, `?cpu=off&p1=${p1}&p2=${p2}`, V, errors);
    await H(page, 'setup', { p1x: 900, p2x: 1600 });
    await H(page, 'hold', 0, { right: true });
    let s = await H(page, 'step', 80);
    await H(page, 'hold', 0, {});
    const steps = s.vfxLog.filter((v) => v.key === 'vfx_dust_small');
    check(`Dust: ${p1} kicks small dust on alternating walk steps`, steps.length >= 3, `${steps.length} puffs in 80 ticks of walking`);
    await H(page, 'tap', 0, 'up');
    s = await stepUntil(page, (q) => q.fighters[0].state === 'land', 120);
    s = await H(page, 'step', 1);
    const land = s.vfxLog[s.vfxLog.length - 1];
    check(`Dust: ${p1} landing kicks up ${landKey === 'vfx_dust' ? 'heavy' : 'light'} dust`, land && land.key === landKey, land?.key);
    await ctx.close();
  }

  // ---------------------------------------------------------------- art: palette budget, frame edges, rim light
  {
    const { page, ctx } = await openPaused(browser, '?cpu=off', V, errors);
    const art = await page.evaluate(async () => {
      const load = async (src) => { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data }; };
      const anims = ['idle', 'walk', 'jump', 'land', 'light', 'heavy', 'special', 'hurt', 'defeat', 'win'];
      const out = {};
      for (const id of ['kessa', 'brom']) {
        const cols = new Set(); const edge = [];
        const sheets = {};
        for (const a of anims) {
          const s = await load(`sprites/${id}/${a}.png`); sheets[a] = s;
          for (let i = 0; i < s.d.length; i += 4) if (s.d[i + 3]) cols.add((s.d[i] << 16) | (s.d[i + 1] << 8) | s.d[i + 2]);
          for (let f = 0; f < s.w / 128; f++) {
            let hit = false;
            for (let y = 0; y < 128; y++) for (const x of [0, 127]) if (s.d[(y * s.w + f * 128 + x) * 4 + 3]) hit = true;
            for (let x = 0; x < 128; x++) if (s.d[(f * 128 + x) * 4 + 3]) hit = true;
            if (hit) edge.push(`${a}[${f}]`);
          }
        }
        // rim fraction: share of silhouette-edge pixels in the rim colour
        const rimFrac = (s, f, rgb) => {
          let n = 0, m = 0;
          const op = (x, y) => x >= 0 && y >= 0 && x < 128 && y < 128 && s.d[(y * s.w + f * 128 + x) * 4 + 3] > 0;
          for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
            if (!op(x, y)) continue;
            if (op(x - 1, y) && op(x + 1, y) && op(x, y - 1) && op(x, y + 1)) continue;
            const k = (y * s.w + f * 128 + x) * 4; n++;
            if (((s.d[k] << 16) | (s.d[k + 1] << 8) | s.d[k + 2]) === rgb) m++;
          }
          return n ? m / n : 0;
        };
        const rimRgb = id === 'kessa' ? 0xb0f2ff : 0xff8a1c;
        const rim = id === 'kessa'
          ? { on: [3, 4].map((f) => rimFrac(sheets.special, f, rimRgb)), off: [0, 1, 2, 5, 6, 7].map((f) => rimFrac(sheets.special, f, rimRgb)).concat([0, 1].map((f) => rimFrac(sheets.idle, f, rimRgb))) }
          : { on: [3, 4].map((f) => rimFrac(sheets.heavy, f, rimRgb)).concat([4, 5].map((f) => rimFrac(sheets.special, f, rimRgb))), off: [0, 1, 2, 5, 6].map((f) => rimFrac(sheets.heavy, f, rimRgb)).concat([0, 1].map((f) => rimFrac(sheets.idle, f, rimRgb))) };
        out[id] = { colors: cols.size, edge, rim };
      }
      return out;
    });
    for (const id of ['kessa', 'brom']) {
      const a = art[id];
      check(`Art: ${id} palette within the 12–20 colour budget`, a.colors >= 12 && a.colors <= 20, `${a.colors} colours`);
      check(`Art: ${id} no frame clipped at the 128x128 frame edge`, a.edge.length === 0, a.edge.join(', '));
      check(`Art: ${id} 1px rim light on charged active frames only`, a.rim.on.every((v) => v > 0.9) && a.rim.off.every((v) => v < 0.2),
        `active ${a.rim.on.map((v) => v.toFixed(2)).join('/')}  other max ${Math.max(...a.rim.off).toFixed(2)}`);
    }
    await ctx.close();
  }

  // ---------------------------------------------------------------- layout of every new element on every bucket
  const BUCKETS = [
    { name: '16x9', w: 1280, h: 720 }, { name: '19x5-9', w: 844, h: 390 }, { name: 'tablet', w: 1200, h: 840 },
    { name: 'tablet-16x10', w: 1280, h: 800 }, { name: 'tablet-4x3', w: 1024, h: 768 },
  ];
  for (const b of BUCKETS) {
    const vp = { width: b.w, height: b.h };
    const tag = `[${b.name}]`;
    // VS
    {
      const { page, ctx } = await openPaused(browser, '?cpu=off', vp, errors);
      const s = await toVs(page, 60);
      const rs = s.vs.rects;
      const allIn = rs.every((x) => inside(x.r, s.screen.W, s.screen.H));
      const p0 = rs.find((x) => x.name === 'portrait0').r, p1 = rs.find((x) => x.name === 'portrait1').r, vsr = rs.find((x) => x.name === 'vs').r;
      check(`${tag} VS screen: portraits, names, VS mark all on screen`, allIn && rs.length === 7, rs.filter((x) => !inside(x.r, s.screen.W, s.screen.H)).map((x) => x.name).join(','));
      check(`${tag} VS screen: VS mark between the portraits, nothing overlapping`, !inter(p0, vsr) && !inter(p1, vsr) && !inter(p0, p1) && p0.x + p0.w < vsr.x && vsr.x + vsr.w < p1.x);
      // banner
      const bs = await toBanner(page, 'ROUND 1');
      const fr = fighterRects(bs);
      check(`${tag} ROUND banner on screen and clear of both fighters`, bs.bannerRects.length > 0 && bs.bannerRects.every((r) => inside(r, bs.screen.W, bs.screen.H) && !fr.some((q) => inter(r, q))));
      const fs = await toBanner(page, 'FIGHT!');
      const fr2 = fighterRects(fs);
      check(`${tag} FIGHT! banner on screen and clear of both fighters`, fs.bannerRects.every((r) => inside(r, fs.screen.W, fs.screen.H) && !fr2.some((q) => inter(r, q))));
      // chips
      const c = fs.chips;
      check(`${tag} portrait chips >= 4% from the edges`, c[0].x >= fs.screen.W * 0.04 - 0.5 && c[0].y >= fs.screen.H * 0.04 - 0.5 && fs.screen.W - (c[1].x + c[1].w) >= fs.screen.W * 0.04 - 0.5);
      await ctx.close();
    }
    // combo
    {
      const { page, ctx } = await openPaused(browser, '?cpu=off', vp, errors);
      const s = await toCombo(page);
      const cr = s.combo.rect; const fr = fighterRects(s);
      check(`${tag} combo counter on screen and clear of both fighters`, s.combo.visible && cr && inside(cr, s.screen.W, s.screen.H) && !fr.some((q) => inter(cr, q)));
      await ctx.close();
    }
    // win + quote
    {
      const { page, ctx } = await openPaused(browser, '?cpu=off', vp, errors);
      const s = await toWin(page);
      const fr = fighterRects(s);
      check(`${tag} "<NAME> WINS" + win quote on screen and clear of both fighters`, s.bannerRects.length === 2 && s.bannerRects.every((r) => inside(r, s.screen.W, s.screen.H) && !fr.some((q) => inter(r, q))),
        `quote "${s.banner?.quote}"`);
      const m = await toMatchEnd(page);
      const fr2 = fighterRects(m);
      check(`${tag} match-end banner (name, rematch prompt, quote) clear of both fighters`, m.bannerRects.length === 3 && m.bannerRects.every((r) => inside(r, m.screen.W, m.screen.H) && !fr2.some((q) => inter(r, q))));
      await ctx.close();
    }
  }
  void BASE; void raf;
}
