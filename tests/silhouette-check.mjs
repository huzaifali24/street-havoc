// docs/CHARACTER_REDESIGN.md self-check: each fighter's Idle frame 0 as a flat black silhouette
// (opaque pixels only, no colour/shading) at in-game size (2x), side by side.
// Usage: node tests/silhouette-check.mjs [oldKessa.png oldBrom.png]  -> tests/output/silhouette_check.png
// With the optional "before" sheets it adds a comparison row underneath.
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b64 = (p) => readFileSync(p).toString('base64');
const rows = [['AFTER (current assets)', join(root, 'assets/sprites/kessa/idle.png'), join(root, 'assets/sprites/brom/idle.png')]];
if (process.argv[3]) rows.push(['BEFORE (previous commit)', process.argv[2], process.argv[3]]);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 700, height: 340 * rows.length } });
await page.setContent('<body style="margin:0;background:#e8e4dc"></body>');
const data = await page.evaluate(async (rows) => {
  const c = document.createElement('canvas'); c.width = 700; c.height = 340 * rows.length;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.fillStyle = '#e8e4dc'; x.fillRect(0, 0, c.width, c.height);
  const sil = async (src) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode();
    const t = document.createElement('canvas'); t.width = 128; t.height = 128;
    const tx = t.getContext('2d'); tx.drawImage(im, 0, 0, 128, 128, 0, 0, 128, 128);
    tx.globalCompositeOperation = 'source-in'; tx.fillStyle = '#000'; tx.fillRect(0, 0, 128, 128);
    return t;
  };
  for (let r = 0; r < rows.length; r++) {
    const [label, k, b] = rows[r];
    const y0 = r * 340;
    x.fillStyle = '#333'; x.font = 'bold 16px monospace'; x.fillText(label, 12, y0 + 22);
    x.fillText('KESSA idle[0]', 60, y0 + 318); x.fillText('BROM idle[0]', 400, y0 + 318);
    x.drawImage(await sil(k), 0, 0, 128, 128, 40, y0 + 30, 256, 256);
    x.drawImage(await sil(b), 0, 0, 128, 128, 380, y0 + 30, 256, 256);
    x.fillStyle = '#9a9488'; x.fillRect(20, y0 + 30 + 248, 660, 2);
  }
  return c.toDataURL('image/png');
}, rows.map(([l, k, b]) => [l, b64(k), b64(b)]));
mkdirSync(join(root, 'tests/output'), { recursive: true });
const out = join(root, 'tests/output/silhouette_check.png');
(await import('node:fs')).writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
console.log('wrote', out);
await browser.close();
