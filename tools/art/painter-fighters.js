/*
 * Fighter sprite painters + pose tables for Kessa "Voltfist" Reyes and Brom Hatch.
 * Frame counts here MUST match src/fighters/kessa.ts and src/fighters/brom.ts
 * (verified by `npm run check:assets`).
 */
(function () {
  'use strict';
  const { V, add, lerp, dd, upv, fwv, norm, rng, fillCircle, fillEllipse, fillCapsule, rig, ground } = window.SH;
  const R = Math.PI / 180;

  // ======================================================================
  // KESSA — tall, lean, cool palette (cyan / electric blue / yellow-white / navy)
  // ======================================================================
  const KC = {
    o: '#0b0e24', navyS: '#1b2a5a', navy: '#2a3f80', cyanS: '#1786c4', cyan: '#33ccf5', cyanH: '#b0f2ff',
    yelS: '#b8861e', yel: '#f2c330', yelH: '#fff4c4', white: '#ffffff',
    skinS: '#8c5236', skin: '#c07a52', skinH: '#e3a57a', hairS: '#140f28', hair: '#20183c', hairH: '#433a78',
  };
  const KPAL = Object.values(KC);
  const KR = {
    suit: { o: KC.o, s: KC.cyanS, b: KC.cyan, h: KC.cyanH },
    suitB: { o: KC.o, s: KC.navyS, b: KC.navy, h: KC.cyanS },
    glove: { o: KC.o, s: KC.yelS, b: KC.yel, h: KC.yelH },
    gloveB: { o: KC.o, s: KC.navyS, b: KC.yelS, h: KC.yel },
    boot: { o: KC.o, s: KC.navyS, b: KC.navy, h: KC.cyanS },
    bootB: { o: KC.o, s: KC.hairS, b: KC.navyS, h: KC.navy },
    skin: { o: KC.o, s: KC.skinS, b: KC.skin, h: KC.skinH },
    hair: { o: KC.o, s: KC.hairS, b: KC.hair, h: KC.hairH },
  };
  const KD = {
    thigh: 27, shin: 26, foot: 8, torso: 30, neck: 3, headR: 8, uarm: 17, farm: 16,
    shDrop: 3, shOff: 1.5, hipOff: 1.5,
    rThigh: [6, 4.4], rShin: [4.2, 3.2], rFoot: 2.9, rUarm: [3.7, 3.0], rFarm: [3.1, 2.7], rFist: 3.8,
    torsoF: [6, 5, 7.6, 3.6], torsoB: [6, 5, 6.2, 3.8],
  };

  // ---- animation-craft helpers (docs/ANIMATION_CRAFT.md) ----
  const clampN = (v, m) => Math.max(-m, Math.min(m, v));
  /**
   * Secondary motion: each frame records how far the body moved since the PREVIOUS frame
   * (torso angle + hip shift). Hair / coat-tail / apron are bent against that motion, so they
   * visibly trail one frame behind the body and catch up when it stops.
   */
  function withLag(poses, loop) {
    return poses.map((P, i) => {
      const prev = i > 0 ? poses[i - 1] : (loop ? poses[poses.length - 1] : P);
      return Object.assign({}, P, { lag: { dt: (P.t || 0) - (prev.t || 0), dx: (P.x || 64) - (prev.x || 64), hair: prev.hair || null } });
    });
  }
  /** squash: scale the whole frame about the feet anchor (64,124) — a true silhouette squash */
  function withSquash(ctx, P, fn) {
    if (!P.squash) { fn(); return; }
    ctx.save(); ctx.translate(64, 124); ctx.scale(P.squash[0], P.squash[1]); ctx.translate(-64, -124); fn(); ctx.restore();
  }
  /**
   * Smear frame: the striking limb drawn as one elongated arced silhouette sweeping from its
   * previous angles (P.smear.from) to the current ones — a solid speed shape, outlined once.
   */
  function drawSmear(ctx, J, P, D, colors) {
    const sm = P.smear; if (!sm) return;
    const isLeg = sm.limb[0] === 'l';
    const base = isLeg ? (sm.limb === 'lF' ? J.hipF : J.hipB) : (sm.limb === 'aF' ? J.shF : J.shB);
    const l1 = isLeg ? D.thigh : D.uarm, l2 = isLeg ? D.shin : D.farm;
    const r = isLeg ? D.rShin[0] : D.rFarm[1] + 1;
    const cur = P[sm.limb];
    const steps = 44, segs = [];   // dense enough that the sweep is one continuous shape
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const a1 = sm.from[0] + (cur[0] - sm.from[0]) * t, a2 = sm.from[1] + (cur[1] - sm.from[1]) * t;
      const m = add(base, dd(a1), l1), e = add(m, dd(a2), l2);
      segs.push([m, e, r * (0.45 + 0.55 * t)]);
    }
    ctx.fillStyle = colors.o; segs.forEach(([m, e, rr]) => fillCapsule(ctx, m, e, rr + 1.1, rr + 1.4));
    ctx.fillStyle = colors.b; segs.forEach(([m, e, rr]) => fillCapsule(ctx, m, e, rr, rr + 0.3));
    ctx.fillStyle = colors.h; segs.slice(Math.floor(steps / 2)).forEach(([m, e, rr]) => fillCapsule(ctx, lerp(m, e, 0.35), e, rr * 0.35, rr * 0.4));
  }

  // ---- costume silhouette helpers shared by both fighters ----
  const { shadeShape, flatShape, limbPath, shapePath, frameAt } = window.SH;
  const perp = (d) => V(-d.y, d.x);
  /** a perpendicular that points "up/forward" on screen (thumb side of a fist) */
  const upSide = (d) => { const n = perp(d); return (n.y < -0.2 || (Math.abs(n.y) <= 0.2 && n.x > 0)) ? n : V(-n.x, -n.y); };
  /** side-view boot: shaft from `top` to ankle, then foot with flat sole, heel block and arch notch */
  function bootPaths(top, ankle, toeDir, len, h, shaftR) {
    const d = toeDir;
    const dn = perp(d).y > 0 ? perp(d) : V(-perp(d).x, -perp(d).y);   // sole side (down)
    const F = frameAt(ankle, d, V(-dn.x, -dn.y));                      // x toward toe, y up from sole
    const sd = norm(top, ankle), sn = perp(sd);
    const shaft = shapePath([
      { ...add(top, sn, shaftR + 0.9), s: true }, { ...add(top, sn, -(shaftR + 0.9)), s: true },
      { ...add(ankle, sn, -(shaftR - 0.2)), s: false }, { ...add(ankle, sn, shaftR - 0.2), s: false },
    ]);
    const cuff = shapePath([
      { ...add(top, sn, shaftR + 0.9), s: true }, { ...add(top, sn, -(shaftR + 0.9)), s: true },
      { ...add(add(top, sd, 2.0), sn, -(shaftR + 0.6)), s: true }, { ...add(add(top, sd, 2.0), sn, shaftR + 0.6), s: true },
    ]);
    const foot = shapePath([
      F(-3.0, 2.2), F(-3.4, -h + 0.6, 1), F(-0.4, -h + 0.6, 1), F(0.6, -h + 1.6, 1),   // heel block + arch notch
      F(len - 3, -h + 1.2, 1), F(len, -h + 1.4, 1), F(len + 0.6, -0.4), F(len - 1.6, h - 1.4), F(1.5, h - 0.6),
    ]);
    const sole = shapePath([
      F(-4.4, -h + 0.6, 1), F(-0.2, -h + 0.6, 1), F(-0.2, -h + 2.2, 1), F(-4.4, -h + 2.2, 1),
    ]);
    const toeSole = shapePath([F(0.6, -h + 1.4, 1), F(len + 0.6, -h + 1.4, 1), F(len + 1.2, -h + 2.6, 1), F(0.8, -h + 2.8, 1)]);
    return { shaft, cuff, foot, sole, toeSole };
  }
  /** side-view fist: knuckle-squared block with a thumb bump; returns paths in a hand frame */
  function fistPaths(wr, d, scale) {
    const n = upSide(d);
    const G = frameAt(add(wr, d, 2.6 * scale), d, n);
    const S = (x, y, s) => G(x * scale, y * scale, s);
    return {
      G, S,
      body: shapePath([S(-2.4, 2.4, 1), S(-1.1, 2.9), S(-0.5, 4.1, 1), S(1.0, 3.9), S(2.0, 3.0, 1), S(3.6, 2.0, 1), S(3.9, -1.6, 1), S(2.6, -3.0, 1), S(-2.2, -2.8, 1)]),
    };
  }

  function kessaLeg(ctx, L, toe, back) {
    const [hip, knee, ankle] = L;
    const suit = back ? KR.suitB : KR.suit, boot = back ? KR.bootB : KR.boot;
    shadeShape(ctx, suit, limbPath(hip, knee, KD.rThigh[0] - 0.2, KD.rThigh[1] - 0.2));     // tapered pant leg
    shadeShape(ctx, suit, limbPath(knee, ankle, KD.rShin[0] - 0.4, KD.rShin[1] - 0.6));     // slim lower leg
    const B = bootPaths(lerp(knee, ankle, 0.4), ankle, norm(ankle, toe), KD.foot + 0.5, KD.rFoot, KD.rShin[1] + 2.0);
    shadeShape(ctx, boot, B.shaft);
    shadeShape(ctx, boot, B.foot, 0.8);
    flatShape(ctx, KC.hairS, null, B.sole); flatShape(ctx, KC.hairS, null, B.toeSole);
    flatShape(ctx, back ? KC.yelS : KC.yelH, KC.o, B.cuff);                                 // wide yellow-white boot-top cuff
  }

  function kessaArm(ctx, A, fist, back, P) {
    const [sh, el, wr] = A;
    const suit = back ? KR.suitB : KR.suit;
    const d = norm(el, wr), n = perp(d);
    shadeShape(ctx, suit, limbPath(sh, el, KD.rUarm[0] + 0.3, KD.rUarm[1]));               // sleeve, wider at shoulder
    shadeShape(ctx, suit, limbPath(el, wr, KD.rFarm[0], KD.rFarm[1] - 0.2));
    // wrist cuff band (secondary shade)
    flatShape(ctx, back ? KC.navyS : KC.navy, KC.o, shapePath([
      { ...add(lerp(el, wr, 0.8), n, KD.rFarm[1] + 0.7), s: true }, { ...add(wr, n, KD.rFarm[1] + 0.7), s: true },
      { ...add(wr, n, -(KD.rFarm[1] + 0.7)), s: true }, { ...add(lerp(el, wr, 0.8), n, -(KD.rFarm[1] + 0.7)), s: true },
    ]));
    // fingerless glove: navy hand, yellow-white knuckle plate, skin fingertips
    const H = fistPaths(wr, d, 1.0);
    shadeShape(ctx, back ? KR.bootB : KR.boot, H.body, 0.7);
    flatShape(ctx, back ? KC.skinS : KC.skin, null, shapePath([H.S(2.8, 2.1, 1), H.S(3.7, 1.9, 1), H.S(3.8, -1.5, 1), H.S(2.8, -2.4, 1)]));
    flatShape(ctx, back ? KC.yelS : KC.yelH, KC.o, shapePath([H.S(1.0, 2.9, 1), H.S(2.8, 2.6, 1), H.S(2.8, -2.6, 1), H.S(1.0, -2.8, 1)]));
    if (!back && P.point) shadeShape(ctx, KR.skin, limbPath(H.S(3.2, 1.0), add(H.S(3.2, 1.0), d, 5.5), 1.3, 1.0), 0.5);
  }

  function kessaTorso(ctx, J, P) {
    const T0 = frameAt(J.hip, J.fw, J.up), L = J.tl;
    // secondary motion: the flared coat-tail (points below the hip) lags behind the torso
    const lx = P && P.lag ? clampN(-P.lag.dx * 1.4, 4) : 0;
    const rot = P && P.lag ? clampN(-P.lag.dt * 0.9, 28) * Math.PI / 180 : 0;
    const T = (x, y, s) => {
      if (y >= -1) return T0(x, y, s);
      const k = Math.min(1, -y / 8), a = rot * k;          // tail tips lag the most
      return T0(x * Math.cos(a) - y * Math.sin(a) + lx * k, x * Math.sin(a) + y * Math.cos(a), s);
    };
    // fitted combat jacket: standing collar + V notch, waist taper, chest, flared hem that cuts up at the side
    const jacket = [
      T(-2.6, L + 3.4, 1), T(-4.6, L - 0.4), T(-7.4, L - 3.0, 1), T(-6.6, L * 0.66), T(-4.6, L * 0.4),
      T(-6.0, L * 0.18), T(-11.0, -2.0), T(-16.4, -8.6, 1), T(-9.4, -7.2), T(-2.6, 1.6, 1), T(1.0, -5.0), T(10.2, -7.0, 1), T(7.2, L * 0.02),
      T(6.0, L * 0.12), T(4.6, L * 0.38), T(7.6, L * 0.62), T(7.2, L * 0.8), T(8.0, L - 2.6, 1), T(4.8, L - 0.6),
      T(3.6, L + 3.0, 1), T(1.2, L - 1.8, 1),
    ];
    const jp = shapePath(jacket);
    shadeShape(ctx, KR.suit, jp, 1.1);
    ctx.save(); jp(ctx, 0, 0); ctx.clip();
    // navy back panel
    ctx.fillStyle = KC.navy; fillCapsule(ctx, T(-5.6, L - 5), T(-5.2, 0), 1.6, 1.4);
    // asymmetric diagonal zip seam: front shoulder -> opposite (back) hip
    ctx.fillStyle = KC.navyS; fillCapsule(ctx, T(4.4, L - 2.2), T(-3.6, -1.4), 0.55, 0.55);
    ctx.fillStyle = KC.cyanH; fillCapsule(ctx, T(5.0, L - 2.8), T(-2.8, -1.6), 0.4, 0.4);
    // chest bolt emblem
    const c = T(3.4, L * 0.62);
    ctx.fillStyle = KC.yel;
    fillCapsule(ctx, add(c, J.up, 2.2), add(add(c, J.up, 0.2), J.fw, -1.5), 0.75, 0.75);
    fillCapsule(ctx, add(add(c, J.up, 0.2), J.fw, -1.5), add(add(c, J.up, -0.2), J.fw, 1.2), 0.75, 0.75);
    fillCapsule(ctx, add(add(c, J.up, -0.2), J.fw, 1.2), add(add(c, J.up, -2.4), J.fw, -0.4), 0.75, 0.75);
    ctx.restore();
    // standing collar in trim colour
    flatShape(ctx, KC.yelH, KC.o, shapePath([T(-2.6, L + 3.4, 1), T(-1.0, L + 3.4, 1), T(0.4, L - 0.6, 1), T(-2.8, L - 0.4, 1)]));
    flatShape(ctx, KC.yelH, KC.o, shapePath([T(1.6, L - 0.8, 1), T(3.6, L + 3.0, 1), T(4.6, L - 0.4, 1)]));
    // hem trim along the flared tails
    ctx.fillStyle = KC.navy; fillCapsule(ctx, T(-15.4, -8.0), T(-9.8, -6.4), 0.6, 0.6); fillCapsule(ctx, T(1.4, -4.4), T(9.2, -6.2), 0.6, 0.6);
  }

  function kessaHead(ctx, J) {
    const Hd = frameAt(J.head, fwv(J.ht), upv(J.ht));
    // neck
    shadeShape(ctx, KR.skin, limbPath(J.neck, Hd(0.6, -5), 2.6, 2.4), 0.6);
    // face/skull profile: brow, nose, lip and a pointed chin -> asymmetric, not a circle
    shadeShape(ctx, KR.skin, shapePath([
      Hd(-6.4, 1), Hd(-5.8, 5), Hd(-2.8, 7.6), Hd(1.6, 8), Hd(5, 6.1), Hd(6.2, 3.6), Hd(6.6, 1.6, 1), Hd(6.2, 0.6),
      Hd(7.5, -1.2, 1), Hd(6.4, -2.2), Hd(6.5, -3.2), Hd(5.6, -4.3), Hd(4.8, -6.2, 1), Hd(1.8, -7.0), Hd(-1.8, -5.4), Hd(-4.2, -2.6),
    ]), 0.8);
    // swept hair mass: part of the head silhouette, ends in a forward point over the brow
    shadeShape(ctx, KR.hair, shapePath([
      Hd(-7.8, 0.4), Hd(-7.6, 6.2), Hd(-4.0, 9.8), Hd(1.6, 10.4), Hd(6.4, 8.8), Hd(10.6, 5.6, 1), Hd(6.0, 4.6),
      Hd(3.8, 3.2, 1), Hd(2.4, 4.8), Hd(0.4, 2.4, 1), Hd(-0.6, -1.6), Hd(-2.6, -3.4), Hd(-5.8, -2.4),
    ]), 0.8);
    // visor glint across the eye line
    const eye = Hd(4.7, 0.6);
    ctx.fillStyle = KC.o; ctx.fillRect(Math.round(eye.x) - 3, Math.round(eye.y) - 1, 5, 2);
    ctx.fillStyle = KC.cyanH; ctx.fillRect(Math.round(eye.x) - 2, Math.round(eye.y) - 1, 2, 1);
    ctx.fillStyle = KC.white; ctx.fillRect(Math.round(eye.x), Math.round(eye.y) - 1, 1, 1);
  }

  /** layered ponytail: three overlapping tapered streaks fanned around the pose's hair angles */
  function kessaHair(ctx, J, P) {
    const Hd = frameAt(J.head, fwv(J.ht), upv(J.ht));
    const base = Hd(-6.4, 3.4);
    // secondary motion: hair trails the body's last move (1-frame lag), more at the tips
    const lag = P.lag ? clampN(-(P.lag.dt * 1.4 + P.lag.dx * 5), 40) : 0;
    const cur = P.hair || [-100, -106, -112, -118];
    const prevH = (P.lag && P.lag.hair) || cur;
    const angs = cur.map((a, i) => a + (prevH[i] - a) * 0.45 + lag * (0.45 + 0.25 * i));
    const streak = (spread, lenK, w0) => {
      const pts = [base]; let p = base;
      angs.forEach((a, i) => { p = add(p, dd(a + spread * (i + 1) / angs.length), 6.2 * lenK); pts.push(p); });
      const left = [], right = [];
      pts.forEach((q, i) => {
        if (i === pts.length - 1) return;
        const dir = norm(q, pts[i + 1]), n = perp(dir), w = w0 * (1 - i / (pts.length - 1)) + 0.4;
        left.push({ ...add(q, n, w), s: false }); right.unshift({ ...add(q, n, -w), s: false });
      });
      return shapePath([...left, { ...pts[pts.length - 1], s: true }, ...right]);
    };
    shadeShape(ctx, KR.hair, streak(30, 0.74, 2.4), 0.6);
    shadeShape(ctx, KR.hair, streak(-24, 0.88, 2.8), 0.6);
    shadeShape(ctx, KR.hair, streak(2, 1.0, 3.4), 0.7);
    ctx.fillStyle = KC.o; fillCircle(ctx, add(base, dd(angs[0]), 1.2), 2.5);
    ctx.fillStyle = KC.yel; fillCircle(ctx, add(base, dd(angs[0]), 1.2), 1.7);
  }

  function sparks(ctx, c, n, size, seed) {
    const rnd = rng(seed);
    for (let i = 0; i < n; i++) {
      let p = add(c, V(rnd() * 2 - 1, rnd() * 2 - 1), size * 0.4);
      const col = [KC.white, KC.cyanH, KC.yelH][i % 3];
      ctx.fillStyle = col;
      for (let k = 0; k < 3; k++) {
        const q = add(p, V(rnd() * 2 - 1, rnd() * 2 - 1), size * 0.45);
        fillCapsule(ctx, p, q, 0.55, 0.55); p = q;
      }
    }
  }

  function drawKessa(ctx, P0, i) {
    const P = ground(P0, KD);
    const J = rig(P, KD);
    withSquash(ctx, P, () => {
      kessaHair(ctx, J, P);
      kessaArm(ctx, J.armB, J.fistB, true, P);
      kessaLeg(ctx, J.legB, J.toeB, true);
      drawSmear(ctx, J, P, KD, { o: KC.o, b: KC.cyan, h: KC.cyanH });
      kessaLeg(ctx, J.legF, J.toeF, false);
      kessaTorso(ctx, J, P);       // jacket hem overlaps the tops of both legs
      kessaHead(ctx, J);
      kessaArm(ctx, J.armF, J.fistF, false, P);
      if (P.spark) sparks(ctx, J.fistF, P.spark, 8 + P.spark, 100 + i * 7);
    });
  }

  // ---- Kessa poses ----
  const KB = { x: 64, y: 70, t: 8, h: -4, aF: [42, 150], aB: [22, 162], lF: [28, -6], lB: [-26, -12], fF: 90, fB: 86, hair: [-100, -106, -112, -118] };
  const K = (o) => Object.assign({}, KB, o);

  const kIdle = [0, 1, 2, 3, 2, 1].map((b, i) => K({
    x: 64 + (i < 3 ? 0 : 0.6), t: 8 + b * 0.6, h: -4 + b * 0.5,
    lF: [28 + b * 2.2, -6 - b * 1.6], lB: [-26 - b * 2.0, -12 - b * 1.8],
    aF: [42 + b * 1.5, 150 - b * 1.2], aB: [22 + b, 162 - b],
    hair: [-100 + b * 3, -106 + b * 4, -112 + b * 5, -118 + b * 6],
  }));

  const kWalk = [];
  for (let i = 0; i < 8; i++) {
    const ph = (i / 8) * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph);
    kWalk.push(K({
      x: 64, t: 9 + Math.abs(s) * 2,
      lF: [20 + 14 * s, -6 - 18 * Math.max(0, c)], lB: [-20 + 14 * s, -10 - 18 * Math.max(0, -c)],
      aF: [44 + 4 * s, 150], aB: [22 - 4 * s, 160],
      hair: [-96 - 8 * c, -104 - 10 * c, -112 - 12 * c, -120 - 12 * c],
    }));
  }

  const kJump = [
    K({ t: 2, h: -6, lF: [62, -24], lB: [-4, -40], aF: [62, 172], aB: [34, 172], fF: 120, fB: 40, hair: [-40, -30, -22, -16] }),
    K({ t: 14, h: 2, lF: [100, 10], lB: [58, -24], aF: [52, 150], aB: [28, 160], fF: 110, fB: 70, hair: [-120, -130, -140, -150] }),
    K({ t: 6, h: -2, lF: [30, 2], lB: [-12, -8], aF: [74, 140], aB: [44, 150], fF: 100, fB: 60, hair: [-118, -126, -132, -138] }),
  ];
  const kLand = [K({ t: 16, h: 6, lF: [64, -28], lB: [-40, -62], aF: [52, 138], aB: [30, 150], hair: [-80, -86, -94, -100], squash: [1.05, 0.95] })];

  const kLight = [ // "Snap Kick" (7): COIL, chamber, chamber, IMPACT (stretched), OVERSHOOT, retract, settle
    K({ t: -6, h: -2, x: 63, lF: [40, -16], lB: [-24, -20], aF: [38, 150], aB: [14, 156], fF: 100 }),
    K({ t: -2, lF: [62, -8], lB: [-18, -10], aF: [36, 148], aB: [10, 150], fF: 110 }),
    K({ t: -8, lF: [84, 16], lB: [-10, -6], aF: [30, 140], aB: [-20, 120], fF: 120, hair: [-96, -100, -106, -112] }),
    K({ t: -12, x: 62, lF: [56, 68], lB: [-6, -4], aF: [24, 132], aB: [-40, 100], fF: 104, stretch: { lF: 1.08 }, hair: [-110, -118, -126, -132] }),
    K({ t: -15, x: 61, lF: [62, 74], lB: [-4, -2], aF: [22, 128], aB: [-46, 96], fF: 112, hair: [-118, -126, -134, -140] }),
    K({ t: -6, x: 63, lF: [62, 12], lB: [-12, -8], aF: [32, 140], aB: [-6, 130], fF: 110 }),
    K({ t: 4, lF: [34, -4], lB: [-22, -10], aF: [40, 148], aB: [14, 158] }),
  ];

  const kHeavy = [ // "Rising Spin" (9): COIL, spin, leg behind, SMEAR, IMPACT x2 (stretched), OVERSHOOT, recover, settle
    K({ t: 20, h: 6, lF: [46, -30], lB: [-38, -56], aF: [10, 40], aB: [-20, 30], hair: [-86, -90, -94, -98] }),
    K({ t: 4, h: -4, lF: [14, -4], lB: [-60, -82], aF: [-20, 40], aB: [60, 120], fB: -20, hair: [-70, -60, -55, -50] }),
    K({ t: 28, h: 10, lF: [6, -2], lB: [-104, -96], aF: [-60, -20], aB: [80, 100], fB: -10, hair: [60, 70, 80, 90] }),
    K({ t: 0, h: 0, lF: [60, 40], lB: [-2, -4], aF: [-40, -60], aB: [-20, -40], fF: 130, fB: 40, hair: [10, 30, 50, 70], smear: { limb: 'lF', from: [-80, -90] } }),
    K({ t: -26, h: -10, lF: [102, 96], lB: [-4, -4], aF: [-50, -90], aB: [-30, -60], fF: 180, fB: 40, stretch: { lF: 1.07 }, hair: [-60, -50, -40, -35] }),
    K({ t: -32, h: -12, lF: [126, 120], lB: [-2, -2], aF: [-70, -110], aB: [-40, -80], fF: 200, fB: 40, hair: [-30, -20, -10, 0] }),
    K({ t: -36, h: -14, lF: [140, 134], lB: [-2, 0], aF: [-76, -116], aB: [-46, -86], fF: 210, fB: 40, hair: [-20, -8, 4, 14] }),
    K({ t: -10, lF: [70, 20], lB: [-10, -6], aF: [20, 120], aB: [0, 140], fF: 110, hair: [-130, -140, -148, -156] }),
    K({ t: 4, lF: [36, -4], lB: [-22, -10], aF: [40, 150], aB: [20, 160] }),
  ];

  const kSpecial = [ // "Volt Arc" (11): COIL, charge, charge-peak, IMPACT x2 (rim; 1st stretched), OVERSHOOT, follow-through, 4 recovery
    K({ t: -6, x: 62, aF: [-40, -60], aB: [34, 150], lF: [34, -14], lB: [-36, -26], spark: 2 }),
    K({ t: -8, x: 62, aF: [-60, -110], aB: [34, 160], lF: [36, -16], lB: [-34, -30], spark: 5, hair: [-110, -120, -130, -140] }),
    K({ t: -12, x: 61, aF: [-82, -150], aB: [40, 170], lF: [40, -22], lB: [-30, -36], spark: 7, hair: [-130, -142, -154, -164] }),
    K({ rim: KC.cyanH, t: 18, x: 67, aF: [118, 112], aB: [-30, -10], lF: [46, 6], lB: [-38, -18], spark: 4, stretch: { aF: 1.08 }, hair: [-90, -96, -104, -112] }),
    K({ rim: KC.cyanH, t: 22, x: 68, aF: [88, 80], aB: [-36, -16], lF: [46, 6], lB: [-40, -20], spark: 2, hair: [-96, -102, -108, -116] }),
    K({ t: 26, x: 68, aF: [70, 56], aB: [-40, -20], lF: [48, 8], lB: [-42, -22], hair: [-90, -96, -102, -108] }),
    K({ t: 20, x: 67, aF: [58, 70], aB: [-20, 20], lF: [44, 4], lB: [-38, -18] }),
    K({ t: 16, x: 67, aF: [52, 92], aB: [-10, 40], lF: [42, 2], lB: [-36, -16] }),
    K({ t: 13, x: 66, aF: [48, 118], aB: [0, 90], lF: [38, 0], lB: [-32, -15] }),
    K({ t: 11, x: 66, aF: [44, 138], aB: [10, 120], lF: [36, -2], lB: [-30, -14] }),
    K({ t: 8, x: 65, aF: [42, 148], aB: [20, 158] }),
  ];

  const kHurt = [
    K({ t: -12, h: -16, aF: [30, 120], aB: [10, 130], lF: [24, -8], lB: [-28, -14], hair: [-60, -70, -80, -90] }),
    K({ t: -32, h: -28, x: 60, aF: [110, 156], aB: [90, 146], lF: [44, 16], lB: [-36, -30], hair: [-30, -30, -40, -52] }),
    K({ t: -10, h: -8, x: 62, aF: [50, 140], aB: [24, 150], lF: [30, -4], lB: [-28, -14], hair: [-80, -88, -96, -104] }),
  ];

  const kDefeat = [ // collapse to one knee
    K({ t: -22, h: -20, x: 62, aF: [70, 120], aB: [60, 110], lF: [32, 0], lB: [-26, -20], hair: [-50, -55, -65, -75] }),
    K({ t: 8, h: 12, x: 62, aF: [20, 40], aB: [10, 30], lF: [52, -14], lB: [-12, -50], hair: [-120, -130, -140, -150] }),
    K({ t: 22, h: 24, x: 60, lF: [80, 2], lB: [14, -70], fB: -40, aF: [30, 40], aB: [10, 20], hair: [-60, -44, -32, -24] }),
    K({ t: 32, h: 34, x: 58, lF: [84, 0], lB: [6, -88], fB: -95, aF: [70, 40], aB: [4, 4], hair: [-40, -24, -12, -4] }),
    K({ t: 36, h: 40, x: 58, lF: [86, 0], lB: [2, -92], fB: -98, aF: [74, 36], aB: [2, 0], hair: [-30, -14, -4, 2] }),
  ];

  const kWin = [ // cocky finger-point
    K({ t: 2, h: -2, lF: [14, 0], lB: [-12, -4], aF: [30, 60], aB: [-10, 30] }),
    K({ t: -2, h: -6, lF: [16, 0], lB: [-12, -4], aF: [88, 86], point: true, aB: [-34, 40], hair: [-110, -115, -120, -125] }),
    K({ t: -4, h: -10, lF: [16, 0], lB: [-12, -4], aF: [92, 88], point: true, aB: [-34, 40], hair: [-78, -88, -100, -112] }),
    K({ t: -3, h: -8, lF: [16, 0], lB: [-12, -4], aF: [90, 87], point: true, aB: [-34, 40], hair: [-96, -104, -112, -120] }),
  ];

  // ======================================================================
  // BROM — short, very wide, warm palette (iron-red / burnt orange / charcoal / ember seams)
  // ======================================================================
  const BC = {
    o: '#170d0b', chS: '#1f1b1b', chD: '#2b2626', ch: '#3a3434', chH: '#5c5450',
    irS: '#5e1f16', ir: '#9a3a20', irH: '#c9662c', irHH: '#e08a4e',
    ember: '#ff8a1c', emberH: '#ffd65a',
    skinS: '#6e4030', skin: '#a0684a', skinH: '#c48c66',
    pS: '#2e1814', p: '#4a2820', pH: '#6a3a2a',
  };
  const BPAL = Object.values(BC);
  const BRr = {
    torso: { o: BC.o, s: BC.irS, b: BC.ir, h: BC.irH },
    skin: { o: BC.o, s: BC.skinS, b: BC.skin, h: BC.skinH },
    skinB: { o: BC.o, s: BC.pS, b: BC.skinS, h: BC.skin },
    pants: { o: BC.o, s: BC.pS, b: BC.p, h: BC.pH },
    pantsB: { o: BC.o, s: BC.chS, b: BC.pS, h: BC.p },
    ch: { o: BC.o, s: BC.chS, b: BC.ch, h: BC.chH },
    chB: { o: BC.o, s: BC.chS, b: BC.chD, h: BC.ch },
    beard: { o: BC.o, s: BC.pS, b: BC.p, h: BC.pH },
  };
  const BD = {
    thigh: 22, shin: 20, foot: 11, torso: 33, neck: 2, headR: 8.5, uarm: 17, farm: 18,
    shDrop: 5, shOff: 4, hipOff: 5,
    rThigh: [8, 6.6], rShin: [6.4, 6], rFoot: 4.6, rUarm: [6.6, 5.8], rFarm: [6, 7.2], rFist: 6.4,
    torsoF: [13, 12.5, 16.5, 9], torsoB: [12, 11.5, 15, 9],
  };

  function bromLeg(ctx, L, toe, back, glow) {
    const [hip, knee, ankle] = L;
    const pants = back ? BRr.pantsB : BRr.pants, boot = back ? BRr.chB : BRr.ch;
    shadeShape(ctx, pants, limbPath(hip, knee, BD.rThigh[0] + 0.3, BD.rThigh[1]), 1.2);
    shadeShape(ctx, pants, limbPath(knee, ankle, BD.rShin[0], BD.rShin[1] - 0.4), 1.1);
    const B = bootPaths(lerp(knee, ankle, 0.4), ankle, norm(ankle, toe), BD.foot + 0.5, BD.rFoot, BD.rShin[1] + 0.6);
    shadeShape(ctx, boot, B.shaft, 1.1);
    shadeShape(ctx, boot, B.foot, 1.0);
    flatShape(ctx, back ? BC.chS : BC.chH, BC.o, B.cuff);                              // boot-top cuff
    // separate heavy sole block: darker, flat bottom, heel + forefoot, ember welt above it
    flatShape(ctx, BC.o, null, B.sole); flatShape(ctx, BC.o, null, B.toeSole);
    const d = norm(ankle, toe);
    const dn = perp(d).y > 0 ? perp(d) : V(-perp(d).x, -perp(d).y);
    ctx.fillStyle = back ? BC.irS : (glow ? BC.emberH : BC.ember);
    fillCapsule(ctx, add(add(ankle, dn, BD.rFoot - 2.4), d, -2.6), add(add(ankle, dn, BD.rFoot - 2.6), d, BD.foot - 0.5), 0.55, 0.55);
  }

  function bromArm(ctx, A, fist, back, glow) {
    const [sh, el, wr] = A;
    const d = norm(el, wr), n = perp(d);
    // thick bare upper arm with a short iron-red sleeve and a clear cuff break
    shadeShape(ctx, back ? BRr.skinB : BRr.skin, limbPath(sh, el, BD.rUarm[0] + 0.4, BD.rUarm[1]), 1.2);
    const cuffAt = lerp(sh, el, 0.42), ud = norm(sh, el), un = perp(ud);
    shadeShape(ctx, back ? { o: BC.o, s: BC.pS, b: BC.irS, h: BC.ir } : BRr.torso, shapePath([
      { ...add(sh, un, BD.rUarm[0] + 1.6), s: false }, { ...add(cuffAt, un, BD.rUarm[0] + 1.2), s: true },
      { ...add(cuffAt, un, -(BD.rUarm[0] + 1.2)), s: true }, { ...add(sh, un, -(BD.rUarm[0] + 1.6)), s: false },
      { ...add(sh, ud, -(BD.rUarm[0] + 1.4)), s: false },
    ]), 1.0);
    flatShape(ctx, back ? BC.pS : BC.irS, BC.o, shapePath([
      { ...add(cuffAt, un, BD.rUarm[0] + 1.3), s: true }, { ...add(add(cuffAt, ud, 1.8), un, BD.rUarm[0] + 1.0), s: true },
      { ...add(add(cuffAt, ud, 1.8), un, -(BD.rUarm[0] + 1.0)), s: true }, { ...add(cuffAt, un, -(BD.rUarm[0] + 1.3)), s: true },
    ]));
    // wrapped forearm gauntlet: flares toward the wrist, wrap bands + ember seam
    shadeShape(ctx, back ? BRr.chB : BRr.ch, limbPath(el, wr, BD.rFarm[0], BD.rFarm[1] + 0.3), 1.1);
    ctx.fillStyle = back ? BC.chS : BC.chD;
    for (const t of [0.35, 0.62]) fillCapsule(ctx, add(lerp(el, wr, t), n, -(BD.rFarm[1] - 0.4)), add(lerp(el, wr, t + 0.06), n, BD.rFarm[1] - 0.4), 0.55, 0.55);
    ctx.fillStyle = back ? BC.irS : (glow ? BC.emberH : BC.ember);
    fillCapsule(ctx, add(lerp(el, wr, 0.22), n, 0.6), add(lerp(el, wr, 0.9), n, 0.6), 0.6, 0.6);
    // heavy glove with thumb bump + ember knuckle seam
    const H = fistPaths(wr, d, 1.6);
    shadeShape(ctx, back ? BRr.chB : BRr.ch, H.body, 1.0);
    ctx.fillStyle = back ? BC.irS : (glow ? BC.emberH : BC.ember);
    fillCapsule(ctx, H.S(2.9, 2.2), H.S(2.9, -2.2), 0.65, 0.65);
  }

  function bromTorso(ctx, J, glow, P) {
    const T0 = frameAt(J.hip, J.fw, J.up), L = J.tl;
    // heavier, damped secondary motion: apron hem (below the belt) lags a little, never bouncy
    const ax = P && P.lag ? clampN(-P.lag.dx * 0.7, 2) : 0;
    const arot = P && P.lag ? clampN(-P.lag.dt * 0.55, 16) * Math.PI / 180 : 0;
    const T = (x, y, s) => {
      if (y >= -2) return T0(x, y, s);
      const k = Math.min(1, -(y + 2) / 12), a = arot * k, yy = y - 2.5;   // pivot at the belt
      return T0(x * Math.cos(a) - yy * Math.sin(a) + ax * k, x * Math.sin(a) + yy * Math.cos(a) + 2.5, s);
    };
    // chest-guard back flange shifts a touch against fast torso turns
    const fx = P && P.lag ? clampN(-P.lag.dt * 0.08, 1.4) : 0;
    const TF = (x, y, s) => (x < -15 ? T0(x + fx, y, s) : T0(x, y, s));
    const seam = glow ? BC.emberH : BC.ember;
    // trapezius slab behind the collar line
    shadeShape(ctx, BRr.skin, shapePath([T(-11, L - 2), T(-6, L + 4.5), T(6, L + 4.5), T(11, L - 2), T(0, L - 6)]), 1.0);
    // iron-red work shirt: slab shoulders, slight waist taper, squared hem
    shadeShape(ctx, BRr.torso, shapePath([
      T(-8.5, L + 2.6), T(-14.6, L - 2.4), T(-15.2, L * 0.7), T(-12.0, L * 0.4), T(-12.8, 2.0), T(-12.4, -1.6, 1),
      T(12.8, -1.6, 1), T(13.4, 2.0), T(12.6, L * 0.4), T(16.6, L * 0.72), T(15.4, L - 2), T(9.0, L + 2.6),
    ]), 1.3);
    // forge apron hanging from the belt over the front thigh, with a centre split
    shadeShape(ctx, BRr.ch, shapePath([
      T(1.5, 3.2, 1), T(13.6, 3.2, 1), T(17.6, -12.0, 1), T(10.4, -14.4, 1), T(8.4, -9.0, 1), T(6.0, -14.6, 1), T(0.2, -12.4, 1),
    ]), 1.0);
    ctx.fillStyle = seam; fillCapsule(ctx, T(16.4, -11.2), T(10.6, -13.2), 0.5, 0.5);
    // asymmetric chest-guard: thick plate across the upper chest that rides up into a front pauldron
    const plate = shapePath([
      TF(-14.6, L * 0.5, 1), TF(-18.6, L * 0.56, 1), TF(-18.8, L - 0.6, 1), T(-12.4, L + 2.8), T(-6.0, L + 2.6), T(2.0, L + 2.4), T(5.0, L + 5.6, 1),
      T(12.4, L + 7.4), T(19.0, L + 2.6), T(20.6, L - 6.2, 1), T(16.2, L * 0.6, 1), T(8.0, L * 0.5, 1), T(-2.0, L * 0.48),
    ]);
    shadeShape(ctx, { o: BC.o, s: BC.ir, b: BC.irH, h: BC.irHH }, plate, 1.2);
    // ember seams run along the plate's lower edge and the pauldron rim (not floating mid-panel)
    ctx.fillStyle = seam;
    fillCapsule(ctx, T(-17.6, L * 0.57 + 1.0), T(-17.8, L - 1.4), 0.55, 0.55);
    const edge = [T(-17.6, L * 0.57 + 1.0), T(-14.0, L * 0.52 + 1.2), T(-2.0, L * 0.49 + 1.2), T(8.0, L * 0.51 + 1.2), T(15.0, L * 0.63 + 1.0), T(17.0, L - 4.8)];
    for (let k = 0; k < edge.length - 1; k++) fillCapsule(ctx, edge[k], edge[k + 1], 0.55, 0.55);
    fillCapsule(ctx, T(6.4, L + 4.6), T(12.4, L + 6.0), 0.5, 0.5);
    fillCapsule(ctx, T(12.4, L + 6.0), T(18.4, L + 1.8), 0.5, 0.5);
    fillCapsule(ctx, T(18.4, L + 1.8), T(19.4, L - 5.0), 0.5, 0.5);
    ctx.fillStyle = BC.chH; fillCircle(ctx, T(-9, L - 1.4), 0.9); fillCircle(ctx, T(3, L + 0.4), 0.9); fillCircle(ctx, T(13.6, L - 1), 0.9);
    // belt + ember buckle
    ctx.fillStyle = BC.o; fillCapsule(ctx, T(-13, 2.5), T(13.5, 2.5), 3.1, 3.1);
    ctx.fillStyle = BC.ch; fillCapsule(ctx, T(-12.2, 2.7), T(12.8, 2.7), 2.1, 2.1);
    ctx.fillStyle = BC.o; fillCircle(ctx, T(8, 2.7), 3);
    ctx.fillStyle = seam; fillCircle(ctx, T(8, 2.7), 1.8);
  }

  /** forge pauldron: a domed shoulder guard drawn OVER the front arm so it shows in silhouette */
  function bromPauldron(ctx, J, glow) {
    const Pd = frameAt(add(J.shF, J.up, 1.0), J.fw, J.up);
    shadeShape(ctx, { o: BC.o, s: BC.ir, b: BC.irH, h: BC.irHH }, shapePath([
      Pd(-6.6, 0.6), Pd(-5.0, 7.0), Pd(1.6, 9.6), Pd(9.6, 8.2), Pd(15.2, 3.0, 1), Pd(14.4, -5.6, 1),
      Pd(9.0, -2.6), Pd(4.4, -4.6, 1), Pd(0.0, -2.8), Pd(-4.8, -2.4),
    ]), 1.1);
    ctx.fillStyle = glow ? BC.emberH : BC.ember;
    fillCapsule(ctx, Pd(13.8, -4.6), Pd(9.0, -1.6), 0.55, 0.55);
    fillCapsule(ctx, Pd(9.0, -1.6), Pd(4.6, -3.6), 0.55, 0.55);
    fillCapsule(ctx, Pd(4.6, -3.6), Pd(0.2, -1.8), 0.55, 0.55);
    ctx.fillStyle = BC.chH; fillCircle(ctx, Pd(2, 5.6), 0.9); fillCircle(ctx, Pd(8.6, 4.6), 0.9);
  }

  function bromHead(ctx, J) {
    const Hd = frameAt(J.head, fwv(J.ht), upv(J.ht));
    shadeShape(ctx, BRr.skin, limbPath(J.neck, Hd(0, -4), 7, 6.4), 1.0);
    // bald skull profile with a protruding brow ridge: a real notch in the silhouette
    shadeShape(ctx, BRr.skin, shapePath([
      Hd(-7.4, 1), Hd(-6.6, 5.6), Hd(-3, 8.4), Hd(1.6, 8.4), Hd(5.2, 6.2), Hd(6.6, 3.0),
      Hd(8.8, 1.6, 1), Hd(7.2, -0.1, 1), Hd(6.8, -1.2), Hd(8.2, -2.6, 1), Hd(7.0, -3.8),
      Hd(1, -9.6), Hd(-3, -7.4), Hd(-6.6, -4),
    ]), 1.0);
    // brow-ridge shadow under the ridge
    flatShape(ctx, BC.skinS, null, shapePath([Hd(3.4, 1.2, 1), Hd(8.4, 1.4, 1), Hd(7.0, 0.0, 1), Hd(3.6, 0.2, 1)]));
    // ear
    ctx.fillStyle = BC.skinS; fillEllipse(ctx, Hd(-1.6, 0), 1.6, 2.4, J.ht * R);
    // squared beard block covering jaw and chin
    shadeShape(ctx, BRr.beard, shapePath([
      Hd(6.9, -3.4, 1), Hd(8.0, -6.4), Hd(5.6, -10.0, 1), Hd(0.6, -10.2, 1), Hd(-3.0, -7.2), Hd(-1.6, -3.4, 1), Hd(3.0, -2.6),
    ]), 0.9);
    const eye = Hd(6.0, -0.9);
    ctx.fillStyle = BC.emberH; ctx.fillRect(Math.round(eye.x), Math.round(eye.y), 1, 1);
    ctx.fillStyle = BC.o; ctx.fillRect(Math.round(eye.x) - 1, Math.round(eye.y), 1, 1);
    ctx.fillStyle = BC.skinH; fillEllipse(ctx, Hd(-1, 5.4), 2.8, 1.2, J.ht * R);
  }

  function emberFlecks(ctx, c, n, seed, spread) {
    const rnd = rng(seed);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? BC.ember : BC.emberH;
      const p = add(c, V(rnd() * 2 - 1, -rnd()), spread);
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      if (i % 3 === 0) ctx.fillRect(Math.round(p.x), Math.round(p.y) - 1, 1, 1);
    }
  }

  function drawBrom(ctx, P0, i) {
    const P = ground(P0, BD);
    const J = rig(P, BD);
    withSquash(ctx, P, () => drawBromBody(ctx, P, J, i));
  }
  function drawBromBody(ctx, P, J, i) {
    bromArm(ctx, J.armB, J.fistB, true, P.glow);
    bromLeg(ctx, J.legB, J.toeB, true, P.glow);
    bromLeg(ctx, J.legF, J.toeF, false, P.glow);
    bromTorso(ctx, J, P.glow, P);   // apron + plate overlap the tops of both legs
    bromHead(ctx, J);
    drawSmear(ctx, J, P, BD, { o: BC.o, b: BC.ch, h: BC.chH });
    bromArm(ctx, J.armF, J.fistF, false, P.glow);
    bromPauldron(ctx, J, P.glow);
    if (P.glow) emberFlecks(ctx, V(J.hip.x, 120), 10, 300 + i, 22);
  }

  // ---- Brom poses ----
  const BB = { x: 64, y: 78, t: 6, h: -2, aF: [30, 130], aB: [20, 140], lF: [22, -4], lB: [-22, -8], fF: 90, fB: 86 };
  const B = (o) => Object.assign({}, BB, o);

  const bIdle = [0, 1, 2, 1].map((b) => B({ t: 6 + b * 0.5, breath: b * 0.7, aF: [30 + b, 130 - b], aB: [20 + b, 140 - b], h: -2 - b * 0.6 }));

  const bWalk = [];
  for (let i = 0; i < 6; i++) {
    const ph = (i / 6) * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph);
    bWalk.push(B({
      x: 64 + 1.2 * s, t: 6 + 3 * Math.abs(s),
      lF: [18 + 10 * s, -4 - 14 * Math.max(0, c)], lB: [-18 + 10 * s, -8 - 14 * Math.max(0, -c)],
      aF: [30 - 3 * s, 130], aB: [20 + 3 * s, 140],
    }));
  }

  const bJump = [
    B({ t: 0, lF: [50, -20], lB: [-20, -46], aF: [70, 160], aB: [50, 170] }),
    B({ t: 10, lF: [70, -10], lB: [30, -40], aF: [60, 140], aB: [40, 150], fB: 60 }),
    B({ t: 4, lF: [26, 4], lB: [-26, -4], aF: [92, 120], aB: [72, 110] }),
  ];
  const bLand = [B({ t: 18, lF: [60, -30], lB: [-56, -46], aF: [44, 92], aB: [32, 92], squash: [1.12, 0.88] })];

  const bLight = [ // "Hook" (7): COIL, wind-up, SMEAR, IMPACT (stretched), OVERSHOOT, retract, settle
    B({ t: -2, h: -2, x: 63, aF: [-10, 120], aB: [24, 150], lF: [24, -6], lB: [-24, -12] }),
    B({ t: 4, x: 62, aF: [-4, 100], aB: [26, 150] }),
    B({ t: 12, x: 64, aF: [62, 84], aB: [28, 156], lF: [28, -2], lB: [-24, -10], smear: { limb: 'aF', from: [-4, 100] } }),
    B({ t: 16, x: 64, aF: [92, 90], aB: [30, 160], lF: [30, -2], lB: [-24, -10], stretch: { aF: 1.08 } }),
    B({ t: 20, x: 64, aF: [100, 98], aB: [34, 164], lF: [32, 0], lB: [-24, -10] }),
    B({ t: 10, x: 65, aF: [60, 112], aB: [26, 150] }),
    B({ t: 7, x: 65, aF: [38, 128], aB: [22, 144] }),
  ];

  const bHeavy = [ // "Anvil Drop" (9): COIL (arms back+down past vertical), rise, overhead, IMPACT x2 (rim; 1st stretched), OVERSHOOT, hold, rise, settle
    B({ t: 10, x: 65, aF: [-40, -30], aB: [-46, -36], lF: [26, -6], lB: [-24, -12] }),
    B({ t: -4, aF: [130, 172], aB: [122, 170] }),
    B({ t: -16, x: 62, aF: [200, 214], aB: [194, 212], lF: [20, -2], lB: [-24, -6] }),
    B({ rim: BC.ember, t: 24, x: 62, aF: [110, 100], aB: [104, 98], lF: [40, 0], lB: [-28, -12], stretch: { aF: 1.07, aB: 1.07 } }),
    B({ rim: BC.ember, t: 34, x: 62, aF: [84, 62], aB: [80, 60], lF: [44, 4], lB: [-26, -14] }),
    B({ t: 40, x: 62, aF: [66, 40], aB: [62, 38], lF: [46, 6], lB: [-26, -16] }),
    B({ t: 30, x: 62, aF: [70, 50], aB: [66, 48], lF: [42, 2], lB: [-26, -12] }),
    B({ t: 22, x: 63, aF: [56, 84], aB: [48, 90], lF: [36, 0], lB: [-25, -11] }),
    B({ t: 16, x: 64, aF: [44, 110], aB: [30, 130], lF: [30, -2], lB: [-24, -10] }),
  ];

  const bSpecial = [ // "Forge Quake" (11): COIL, hop, apex, stomp-down, IMPACT x2 (rim), OVERSHOOT, 4 recovery
    B({ t: 18, lF: [54, -28], lB: [-54, -38], aF: [30, 40], aB: [24, 30] }),
    B({ t: 4, lift: 10, lF: [64, -18], lB: [-12, -56], aF: [150, 175], aB: [140, 170], fF: 110 }),
    B({ t: 0, lift: 11, lF: [86, 0], lB: [36, -30], aF: [150, 176], aB: [140, 170], fF: 100 }),
    B({ t: 10, lift: 7, lF: [34, 4], lB: [-20, -10], aF: [122, 120], aB: [112, 110] }),
    B({ rim: BC.ember, t: 26, lF: [42, -6], lB: [-44, -20], aF: [40, 10], aB: [30, 6], glow: true }),
    B({ rim: BC.ember, t: 28, lF: [42, -6], lB: [-44, -20], aF: [38, 8], aB: [28, 4], glow: true }),
    B({ t: 32, lF: [46, -10], lB: [-48, -24], aF: [36, 4], aB: [26, 2] }),
    B({ t: 20, lF: [36, -6], lB: [-36, -16], aF: [34, 60], aB: [26, 60] }),
    B({ t: 16, lF: [32, -5], lB: [-30, -12], aF: [34, 90], aB: [25, 96] }),
    B({ t: 12, aF: [34, 110], aB: [24, 120] }),
    B({ t: 8, aF: [31, 128], aB: [21, 138] }),
  ];

  const bHurt = [
    B({ t: 1, h: -10, x: 63, aF: [30, 124], aB: [20, 134] }),
    B({ t: -26, h: -26, x: 59, aF: [80, 136], aB: [70, 126], lF: [40, 12], lB: [-30, -26] }),
    B({ t: -6, h: -8, x: 62, aF: [34, 128], aB: [22, 136] }),
  ];

  const bDefeat = [ // slow topple backwards
    B({ t: -14, h: -14, aF: [60, 100], aB: [50, 90], lF: [28, 0], lB: [-18, -10] }),
    B({ t: -34, h: -20, x: 66, aF: [90, 110], aB: [80, 100], lF: [38, 10], lB: [-6, -4] }),
    B({ t: -58, h: -20, x: 68, aF: [120, 130], aB: [110, 130], lF: [60, 30], lB: [30, 20] }),
    B({ t: -80, h: -10, x: 70, aF: [150, 160], aB: [140, 150], lF: [78, 60], lB: [64, 50], fF: 150, fB: 140 }),
    B({ t: -92, h: -4, x: 68, aF: [78, 96], aB: [72, 92], lF: [88, 82], lB: [80, 76], fF: 170, fB: 160 }),
  ];

  const bWin = [ // slow single nod, arms folded
    B({ t: 0, h: 0, aF: [34, 100], aB: [30, 96], lF: [18, -2], lB: [-18, -6] }),
    B({ t: 2, h: 18, aF: [34, 100], aB: [30, 96], lF: [18, -2], lB: [-18, -6] }),
    B({ t: 4, h: 30, aF: [34, 100], aB: [30, 96], lF: [18, -2], lB: [-18, -6] }),
    B({ t: 0, h: 2, aF: [34, 100], aB: [30, 96], lF: [18, -2], lB: [-18, -6] }),
  ];

  window.SH.fighters = {
    kessa: {
      draw: drawKessa, palette: KPAL, dims: KD,
      portrait: { pose: K({ t: 4, h: -6, aF: [40, 156], aB: [24, 164], hair: [-112, -118, -124, -130] }), zoom: 2.7, back: ['#0d1438', '#1b2a5a', '#2a3f80'], streak: KC.cyan, rim: KC.yelH },
      anims: { idle: withLag(kIdle, true), walk: withLag(kWalk, true), jump: withLag(kJump), land: kLand, light: withLag(kLight), heavy: withLag(kHeavy), special: withLag(kSpecial), hurt: withLag(kHurt), defeat: withLag(kDefeat), win: withLag(kWin) },
    },
    brom: {
      draw: drawBrom, palette: BPAL, dims: BD,
      portrait: { pose: B({ t: 2, h: 0, aF: [-28, -40], aB: [-22, -30] }), zoom: 2.3, back: ['#170d0b', '#2b2626', '#5e1f16'], streak: BC.ember, rim: BC.emberH },
      anims: { idle: withLag(bIdle, true), walk: withLag(bWalk, true), jump: withLag(bJump), land: bLand, light: withLag(bLight), heavy: withLag(bHeavy), special: withLag(bSpecial), hurt: withLag(bHurt), defeat: withLag(bDefeat), win: withLag(bWin) },
    },
  };
  window.SH.colors = { KC, BC };
})();
