// VS intro screen: plays once before round 1 of the first match.
// Darkened (and, under WebGL, blurred) stage backdrop, both bust portraits sliding in to face
// each other, names + tags under them, and an original slanted "VS" mark between them.
import Phaser from 'phaser';
import type { Fighter } from '../fighters/FighterController';
import { FONT } from '../assets/manifest';
import type { HudRect } from './Hud';

export const VS_SLIDE = 12;     // ticks for portraits to slide in
export const VS_HOLD = 90;      // ~1.5 s hold
export const VS_TICKS = VS_SLIDE + VS_HOLD;

export class VsScreen {
  private g: Phaser.GameObjects.Graphics;
  private portraits: Phaser.GameObjects.Image[] = [];
  private names: Phaser.GameObjects.BitmapText[] = [];
  private tags: Phaser.GameObjects.BitmapText[] = [];
  private vs: Phaser.GameObjects.BitmapText[] = [];
  private fighters: Fighter[];
  private W = 0; private H = 0; private pScale = 1; private s = 2;
  t = 0;
  visible = false;

  constructor(scene: Phaser.Scene, add: (o: Phaser.GameObjects.GameObject) => void, fighters: Fighter[]) {
    this.fighters = fighters;
    this.g = scene.add.graphics(); add(this.g);
    fighters.forEach((f, i) => {
      const p = scene.add.image(0, 0, f.cfg.portrait).setOrigin(0.5, 0.5).setFlipX(i === 1); add(p); this.portraits.push(p);
      const n = scene.add.bitmapText(0, 0, FONT.key, f.cfg.name).setOrigin(0.5, 0).setTint(f.cfg.hudColor).setLetterSpacing(-1); add(n); this.names.push(n);
      const tg = scene.add.bitmapText(0, 0, FONT.key, f.cfg.tag).setOrigin(0.5, 0).setTint(0xd8d0e8).setLetterSpacing(-1); add(tg); this.tags.push(tg);
    });
    // layered VS mark: two offset colour plates (one per fighter colour) under a cream face
    const cols = [fighters[0].cfg.hudColor, fighters[1].cfg.hudColor, 0xfff4c4];
    for (const c of cols) { const v = scene.add.bitmapText(0, 0, FONT.key, 'VS').setOrigin(0.5).setTint(c).setLetterSpacing(-1); add(v); this.vs.push(v); }
    this.setVisible(false);
  }

  layout(W: number, H: number): void {
    this.W = W; this.H = H;
    this.s = Math.max(1, Math.min(4, Math.round(H / 260)));
    this.pScale = Math.max(1, Math.floor(Math.min(H * 0.42, W * 0.26) / 96));
    this.portraits.forEach((p) => p.setScale(this.pScale));
    const small = this.s >= 3 ? this.s - 1 : this.s;
    this.names.forEach((n) => n.setScale(this.s));
    this.tags.forEach((t) => t.setScale(small));
    this.vs.forEach((v) => v.setScale(this.s * 3));
    this.update(this.t);
  }

  setVisible(v: boolean): void {
    this.visible = v;
    [this.g, ...this.portraits, ...this.names, ...this.tags, ...this.vs].forEach((o) => o.setVisible(v));
  }

  /** Position everything for tick t of the VS sequence. */
  update(t: number): void {
    this.t = t;
    if (!this.visible) return;
    const { W, H } = this;
    const size = 96 * this.pScale;
    const k = Math.min(1, t / VS_SLIDE);
    const ease = 1 - (1 - k) * (1 - k);
    const cy = H * 0.42;
    const xs = [W * 0.25, W * 0.75];
    this.portraits.forEach((p, i) => {
      const off = (1 - ease) * (W * 0.5) * (i === 0 ? -1 : 1);
      p.setPosition(Math.round(xs[i] + off), Math.round(cy));
      this.names[i].setPosition(Math.round(xs[i] + off), Math.round(cy + size / 2 + 10));
      this.tags[i].setPosition(Math.round(xs[i] + off), Math.round(cy + size / 2 + 14 + 9 * this.names[i].scaleY));
    });
    const pop = t < VS_SLIDE ? 0 : Math.min(1, (t - VS_SLIDE + 1) / 5);
    const vsScale = this.s * 3 * (pop ? 1 + (1 - pop) * 0.8 : 0.001);
    const d = Math.max(2, this.s);
    this.vs[0].setPosition(W / 2 - d, cy - d).setScale(vsScale).setAlpha(pop);
    this.vs[1].setPosition(W / 2 + d, cy + d).setScale(vsScale).setAlpha(pop);
    this.vs[2].setPosition(W / 2, cy).setScale(vsScale).setAlpha(pop);
    // backdrop: darken the stage, two slanted colour bands meeting behind the VS mark
    const g = this.g; g.clear();
    g.fillStyle(0x07050f, 0.72).fillRect(0, 0, W, H);
    const bh = size * 0.7;
    g.fillStyle(this.fighters[0].cfg.hudColor, 0.22 * ease);
    g.beginPath(); g.moveTo(0, cy - bh / 2); g.lineTo(W / 2 + bh * 0.3, cy - bh / 2); g.lineTo(W / 2 - bh * 0.3, cy + bh / 2); g.lineTo(0, cy + bh / 2); g.closePath(); g.fillPath();
    g.fillStyle(this.fighters[1].cfg.hudColor, 0.22 * ease);
    g.beginPath(); g.moveTo(W / 2 + bh * 0.3 + 6, cy - bh / 2); g.lineTo(W, cy - bh / 2); g.lineTo(W, cy + bh / 2); g.lineTo(W / 2 - bh * 0.3 + 6, cy + bh / 2); g.closePath(); g.fillPath();
    g.fillStyle(0xfff4c4, 0.9 * pop);
    g.beginPath(); g.moveTo(W / 2 + bh * 0.3, cy - bh / 2); g.lineTo(W / 2 + bh * 0.3 + 6, cy - bh / 2); g.lineTo(W / 2 - bh * 0.3 + 6, cy + bh / 2); g.lineTo(W / 2 - bh * 0.3, cy + bh / 2); g.closePath(); g.fillPath();
    // portrait frames
    this.portraits.forEach((p, i) => {
      g.lineStyle(3, this.fighters[i].cfg.hudColor, 1).strokeRect(p.x - size / 2 - 2, p.y - size / 2 - 2, size + 4, size + 4);
    });
  }

  /** Screen rects of the VS elements (portraits, names, tags, VS mark) for bounds tests. */
  rects(): { name: string; r: HudRect }[] {
    const b = (o: Phaser.GameObjects.Image | Phaser.GameObjects.BitmapText) => { const q = o.getBounds(); return { x: q.x, y: q.y, w: q.width, h: q.height }; };
    return [
      ...this.portraits.map((p, i) => ({ name: `portrait${i}`, r: b(p) })),
      ...this.names.map((n, i) => ({ name: `name${i}`, r: b(n) })),
      ...this.tags.map((n, i) => ({ name: `tag${i}`, r: b(n) })),
      { name: 'vs', r: b(this.vs[2]) },
    ];
  }
}
