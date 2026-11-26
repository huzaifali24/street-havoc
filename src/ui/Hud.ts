// HUD: portrait chips + health bars (with a draining damage "ghost"), names, round pips,
// timer, the flash-in/flash-out banner (ROUND N / FIGHT! / K.O. / <NAME> WINS + win quote)
// and the combo counter. Drawn by the UI camera in screen pixels.
// Safe areas (docs/TECH_SPEC.md): everything sits >= 4% of screen width/height from the edges,
// the banner is kept between the HUD and the fighters' heads, the combo readout sits at the
// damaged fighter's side directly under the HUD — never over the fighting band's centre.
import Phaser from 'phaser';
import type { Fighter } from '../fighters/FighterController';
import { FONT } from '../assets/manifest';

export interface HudRect { x: number; y: number; w: number; h: number }

/** ticks for the damage ghost to drain to the new value (~0.4 s) */
export const TRAIL_DRAIN_TICKS = 24;
/** combo readout lingers this many ticks after the last hit, the last COMBO_FADE of them fading */
export const COMBO_LINGER = 70;
const COMBO_FADE = 18;
const BANNER_IN = 6, BANNER_OUT = 6;

interface BannerState {
  text: string; sub: string; quote: string; tint: number;
  t: number; hold: number | null; // null = stays until cleared
}

export class Hud {
  private g: Phaser.GameObjects.Graphics;
  private bannerG: Phaser.GameObjects.Graphics;
  private chips: Phaser.GameObjects.Image[] = [];
  private names: Phaser.GameObjects.BitmapText[] = [];
  private timer: Phaser.GameObjects.BitmapText;
  private big: Phaser.GameObjects.BitmapText;
  private sub: Phaser.GameObjects.BitmapText;
  private quote: Phaser.GameObjects.BitmapText;
  private comboNum: Phaser.GameObjects.BitmapText;
  private comboLabel: Phaser.GameObjects.BitmapText;
  private debugText: Phaser.GameObjects.BitmapText;
  private flash = [0, 0];
  private bars: HudRect[] = [];
  private chipRects: HudRect[] = [];
  private scale = 2;
  private W = 0; private mx = 0; private hudBottom = 0;
  private fighters: Fighter[];
  private banner: BannerState | null = null;
  visible = true;
  wins = [0, 0];
  timeLeft = 99;
  /** damage ghost per side, as a fraction of max HP */
  trail = [1, 1];
  private drainFrom = [1, 1];
  private drainT = [0, 0];
  combo = { side: -1, count: 0, life: 0, tint: 0xffffff };

  constructor(scene: Phaser.Scene, add: (o: Phaser.GameObjects.GameObject) => void, fighters: Fighter[]) {
    this.fighters = fighters;
    this.g = scene.add.graphics(); add(this.g);
    fighters.forEach((f, i) => {
      const c = scene.add.image(0, 0, f.cfg.portrait).setOrigin(0, 0).setFlipX(i === 1); add(c); this.chips.push(c);
      const t = scene.add.bitmapText(0, 0, FONT.key, f.cfg.name); add(t); this.names.push(t);
    });
    this.timer = scene.add.bitmapText(0, 0, FONT.key, '99').setOrigin(0.5, 0); add(this.timer);
    this.bannerG = scene.add.graphics(); add(this.bannerG);
    this.big = scene.add.bitmapText(0, 0, FONT.key, '').setOrigin(0.5, 0.5); add(this.big);
    this.sub = scene.add.bitmapText(0, 0, FONT.key, '').setOrigin(0.5, 0); add(this.sub);
    this.quote = scene.add.bitmapText(0, 0, FONT.key, '').setOrigin(0.5, 0); add(this.quote);
    this.comboNum = scene.add.bitmapText(0, 0, FONT.key, '').setOrigin(0, 0); add(this.comboNum);
    this.comboLabel = scene.add.bitmapText(0, 0, FONT.key, 'HITS').setOrigin(0, 1); add(this.comboLabel);
    this.debugText = scene.add.bitmapText(0, 0, FONT.key, '').setOrigin(0, 1).setTint(0x9dff9d); add(this.debugText);
    [...this.names, this.timer, this.big, this.sub, this.quote, this.comboNum, this.comboLabel, this.debugText].forEach((t) => t.setLetterSpacing(-1));
  }

  layout(W: number, H: number): void {
    this.W = W;
    const s = this.scale = Math.max(1, Math.min(4, Math.round(H / 260)));
    const mx = this.mx = Math.ceil(W * 0.04), my = Math.ceil(H * 0.04);
    const chip = Math.round(H * 0.09);
    const gap = Math.max(4, Math.round(W * 0.008));
    const timerW = 34 * s;
    const barW = Math.floor((W - 2 * mx - timerW - 2 * mx * 0.25 - 2 * (chip + gap)) / 2);
    const barH = Math.max(10, Math.round(H * 0.04));
    this.chipRects = [
      { x: mx, y: my, w: chip, h: chip },
      { x: W - mx - chip, y: my, w: chip, h: chip },
    ];
    this.bars = [
      { x: mx + chip + gap, y: my, w: barW, h: barH },
      { x: W - mx - chip - gap - barW, y: my, w: barW, h: barH },
    ];
    this.chips.forEach((c, i) => c.setPosition(this.chipRects[i].x, this.chipRects[i].y).setScale(chip / 96));
    const small = s >= 3 ? s - 1 : s;
    this.names.forEach((t, i) => {
      t.setScale(small);
      const b = this.bars[i];
      t.setOrigin(i === 0 ? 0 : 1, 0).setPosition(i === 0 ? b.x : b.x + b.w, b.y + b.h + 3);
    });
    this.timer.setScale(s).setPosition(W / 2, my - 1);
    this.hudBottom = Math.max(my + chip, my + barH + 3 + 9 * small);
    this.big.setScale(s * 2);
    this.sub.setScale(small);
    this.quote.setScale(small);
    this.comboNum.setScale(s + 1);
    this.comboLabel.setScale(small);
    this.debugText.setScale(1).setPosition(4, H - 4);
    this.positionBanner();
  }

  /** Bottom edge (screen px) of the static HUD block. */
  get bottom(): number { return this.hudBottom; }

  /** Screen rects of the static HUD (bars, chips, names, timer) for overlap tests. */
  rects(): HudRect[] {
    const out = this.bars.map((b) => ({ ...b }));
    this.chipRects.forEach((c) => out.push({ ...c }));
    this.names.forEach((t) => { const r = t.getBounds(); out.push({ x: r.x, y: r.y, w: r.width, h: r.height }); });
    const tb = this.timer.getBounds(); out.push({ x: tb.x, y: tb.y, w: tb.width, h: tb.height });
    return out;
  }
  chipBounds(): HudRect[] { return this.chipRects.map((c) => ({ ...c })); }
  bannerRects(): HudRect[] {
    if (!this.banner) return [];
    return [this.big, this.sub, this.quote].filter((t) => t.text && t.alpha > 0.01)
      .map((t) => { const r = t.getBounds(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  }
  comboRect(): HudRect | null {
    if (!this.comboVisible) return null;
    const a = this.comboNum.getBounds(), b = this.comboLabel.getBounds();
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x, y, w: Math.max(a.right, b.right) - x, h: Math.max(a.bottom, b.bottom) - y };
  }
  get comboVisible(): boolean { return this.combo.count >= 2 && this.combo.life > 0; }
  bannerState(): { text: string; sub: string; quote: string; alpha: number; phase: string } | null {
    if (!this.banner) return null;
    const b = this.banner;
    const phase = b.t < BANNER_IN ? 'in' : b.hold !== null && b.t >= BANNER_IN + b.hold ? 'out' : 'hold';
    return { text: b.text, sub: b.sub, quote: b.quote, alpha: this.big.alpha, phase };
  }

  // ------------------------------------------------------------ events
  /** Call when `side` takes damage (after HP was reduced): flash + start the ghost drain. */
  onHit(side: number): void {
    this.flash[side] = 8;
    this.drainFrom[side] = this.trail[side];
    this.drainT[side] = 0;
  }

  showCombo(defSide: number, count: number, tint: number): void {
    this.combo = { side: defSide, count, life: COMBO_LINGER, tint };
  }
  clearCombo(): void { this.combo = { side: -1, count: 0, life: 0, tint: 0xffffff }; }

  resetRound(): void {
    this.trail = [1, 1]; this.drainFrom = [1, 1]; this.drainT = [0, 0];
    this.clearCombo();
  }

  /** Flash a banner in. hold = ticks to stay before flashing out; null = until clearBanner(). */
  showBanner(text: string, tint = 0xffffff, opts: { sub?: string; quote?: string; hold?: number | null } = {}): void {
    this.banner = { text, sub: opts.sub ?? '', quote: opts.quote ?? '', tint, t: 0, hold: opts.hold === undefined ? null : opts.hold };
    this.big.setText(text); this.sub.setText(this.banner.sub); this.quote.setText(this.banner.quote);
    this.positionBanner();
  }
  clearBanner(): void { this.banner = null; [this.big, this.sub, this.quote].forEach((t) => t.setText('')); this.bannerG.clear(); }
  /** total ticks a timed banner is on screen */
  static bannerTicks(hold: number): number { return BANNER_IN + hold + BANNER_OUT; }

  setDebug(text: string): void { this.debugText.setText(text); }

  setVisible(v: boolean): void {
    this.visible = v;
    [this.g, ...this.chips, ...this.names, this.timer].forEach((o) => o.setVisible(v));
  }

  private positionBanner(): void {
    const s = this.scale;
    const bigH = 9 * s * 2;
    const cy = this.hudBottom + 8 + bigH / 2 + 4 * s;
    this.big.setPosition(this.W / 2, cy);
    this.sub.setPosition(this.W / 2, cy + bigH / 2 + 4 * s + 6);
    const subH = this.sub.text ? 9 * this.sub.scaleY + 4 : 0;
    this.quote.setPosition(this.W / 2, cy + bigH / 2 + 4 * s + 6 + subH);
  }

  // ------------------------------------------------------------ per tick
  tick(): void {
    this.fighters.forEach((f, i) => {
      const pct = f.hp / f.cfg.maxHp;
      if (pct >= this.trail[i]) { this.trail[i] = pct; return; }
      this.drainT[i]++;
      const k = Math.min(1, this.drainT[i] / TRAIL_DRAIN_TICKS);
      this.trail[i] = Math.max(pct, this.drainFrom[i] + (pct - this.drainFrom[i]) * k);
    });
    if (this.combo.life > 0) this.combo.life--;
    if (this.banner) {
      this.banner.t++;
      if (this.banner.hold !== null && this.banner.t >= Hud.bannerTicks(this.banner.hold)) this.clearBanner();
    }
  }

  // ------------------------------------------------------------ render
  draw(): void {
    const g = this.g; g.clear();
    this.drawBanner();
    this.drawCombo();
    if (!this.visible) return;
    this.timer.setText(String(Math.max(0, Math.ceil(this.timeLeft))).padStart(2, '0'));
    this.fighters.forEach((f, i) => {
      const b = this.bars[i]; if (!b) return;
      const pct = f.hp / f.cfg.maxHp;
      const c = this.chipRects[i];
      // portrait chip frame
      g.fillStyle(0x0a0814, 1).fillRect(c.x - 2, c.y - 2, c.w + 4, c.h + 4);
      g.lineStyle(2, f.cfg.hudColor, 1).strokeRect(c.x - 1, c.y - 1, c.w + 2, c.h + 2);
      // bar frame
      g.fillStyle(0x0a0814, 1).fillRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6);
      g.fillStyle(0x3a2c4a, 1).fillRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2);
      g.fillStyle(0x1a1226, 1).fillRect(b.x, b.y, b.w, b.h);
      // P1 drains toward the left (outer) edge, P2 toward the right; full end at the centre
      const tw = Math.round(b.w * this.trail[i]), hw = Math.round(b.w * pct);
      const tx = i === 0 ? b.x + b.w - tw : b.x, hx = i === 0 ? b.x + b.w - hw : b.x;
      g.fillStyle(0xffd2bc, 0.9).fillRect(tx, b.y, tw, b.h);          // damage ghost (lighter)
      const col = this.flash[i] > 0 && this.flash[i] % 2 ? 0xffffff : (pct > 0.3 ? 0xf2c330 : 0xff8a1c);
      g.fillStyle(col, 1).fillRect(hx, b.y, hw, b.h);
      const band = Math.max(2, Math.round(b.h * 0.25));
      g.fillStyle(0xfff4c4, 1).fillRect(hx, b.y, hw, band);
      g.fillStyle(0x000000, 0.25).fillRect(hx, b.y + b.h - band, hw, band);
      if (this.flash[i] > 0) this.flash[i]--;
      // round-win pips under the bar, centre side
      const r = Math.max(3, Math.round(b.h * 0.32));
      for (let k = 0; k < 2; k++) {
        const px = i === 0 ? b.x + b.w - r - k * (r * 3) : b.x + r + k * (r * 3);
        const py = b.y + b.h + 4 + r;
        g.fillStyle(0x0a0814, 1).fillCircle(px, py, r + 1);
        g.fillStyle(k < this.wins[i] ? 0xf2c330 : 0x3a2c4a, 1).fillCircle(px, py, r);
      }
    });
    const tb = this.timer.getBounds();
    g.fillStyle(0x0a0814, 0.85).fillRect(tb.x - 4, tb.y - 3, tb.width + 8, tb.height + 6);
  }

  private drawBanner(): void {
    const g = this.bannerG; g.clear();
    const b = this.banner;
    if (!b) return;
    const s = this.scale;
    let alpha = 1, sx = 1, sy = 1;
    if (b.t < BANNER_IN) { const k = (b.t + 1) / BANNER_IN; alpha = k; sx = 1.7 - 0.7 * k; }
    else if (b.hold !== null && b.t >= BANNER_IN + b.hold) { const k = Math.min(1, (b.t - BANNER_IN - b.hold + 1) / BANNER_OUT); alpha = 1 - k; sy = 1 - 0.8 * k; sx = 1 + 0.3 * k; }
    const flashWhite = b.t < 2;
    this.big.setScale(s * 2 * sx, s * 2 * sy).setAlpha(alpha).setTint(flashWhite ? 0xffffff : b.tint);
    this.sub.setAlpha(alpha).setTint(0xfff4c4);
    this.quote.setAlpha(alpha).setTint(0xd8d0e8);
    // original banner plate: dark slab sized to the text, slanted ends, accent rules top/bottom
    const r = this.big.getBounds();
    const padX = 10 * s, padY = 3 * s;
    const x0 = r.x - padX, x1 = r.right + padX, y0 = r.y - padY, y1 = r.bottom + padY;
    const slant = (y1 - y0) * 0.5;
    g.fillStyle(0x0a0814, 0.72 * alpha);
    g.beginPath(); g.moveTo(x0 + slant, y0); g.lineTo(x1, y0); g.lineTo(x1 - slant, y1); g.lineTo(x0, y1); g.closePath(); g.fillPath();
    g.fillStyle(b.tint, alpha).fillRect(x0 + slant, y0 - 2, x1 - x0 - slant, 2).fillRect(x0, y1, x1 - x0 - slant, 2);
    if (this.sub.text || this.quote.text) {
      const rs = [this.sub, this.quote].filter((t) => t.text).map((t) => t.getBounds());
      const qx0 = Math.min(...rs.map((q) => q.x)) - 8, qx1 = Math.max(...rs.map((q) => q.right)) + 8;
      const qy0 = Math.min(...rs.map((q) => q.y)) - 3, qy1 = Math.max(...rs.map((q) => q.bottom)) + 3;
      g.fillStyle(0x0a0814, 0.6 * alpha).fillRect(qx0, qy0, qx1 - qx0, qy1 - qy0);
    }
  }

  private drawCombo(): void {
    const vis = this.comboVisible;
    this.comboNum.setVisible(vis); this.comboLabel.setVisible(vis);
    if (!vis) return;
    const c = this.combo;
    const alpha = c.life > COMBO_FADE ? 1 : c.life / COMBO_FADE;
    const s = this.scale;
    this.comboNum.setText(String(c.count)).setTint(c.tint).setAlpha(alpha);
    this.comboLabel.setText('HITS').setTint(0xfff4c4).setAlpha(alpha);
    const y = this.hudBottom + 6;
    const numW = this.comboNum.getBounds().width, labW = this.comboLabel.getBounds().width;
    const total = numW + 3 * s + labW;
    const x = c.side === 0 ? this.mx : this.W - this.mx - total;
    this.comboNum.setPosition(x, y);
    this.comboLabel.setPosition(x + numW + 3 * s, y + 9 * (s + 1));
  }
}
