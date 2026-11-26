// Screenshot pass for docs/TESTING.md + docs/ART_DIRECTION.md. Needs `npm run dev` running.
//   1. The three exact TESTING.md CLI captures (16x9, 19x5-9, tablet), after the intro.
//   2. For each of those buckets, frozen captures of the presentation states:
//      VS screen, ROUND banner, FIGHT! banner, combo counter, win quote, match end.
//   3. One contact sheet per bucket for side-by-side review.
// Output: tests/output/screens/
import { chromium } from 'playwright';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, raf, openPaused, toVs, toBanner, toCombo, toWin, toMatchEnd } from './scenarios.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'output', 'screens');
mkdirSync(OUT, { recursive: true });
const BUCKETS = [
  { name: '16x9', w: 1280, h: 720 },
  { name: '19x5-9', w: 844, h: 390 },
  { name: 'tablet', w: 1200, h: 840 },
];

// 1. exact TESTING.md commands (default URL = CPU opponent live)
for (const b of BUCKETS) {
  execSync(`npx playwright screenshot --viewport-size=${b.w},${b.h} --wait-for-timeout=7000 ${BASE} "${join(OUT, `${b.name}.png`)}"`, { stdio: 'ignore' });
  console.log(`cli     ${b.name}.png`);
}

const browser = await chromium.launch();
const errors = [];
const STATES = [
  ['vs', (p) => toVs(p, 60)],
  ['round-banner', (p) => toBanner(p, 'ROUND 1')],
  ['fight-banner', (p) => toBanner(p, 'FIGHT!')],
  ['combo', (p) => toCombo(p)],
  ['win-quote', (p) => toWin(p)],
  ['match-end', (p) => toMatchEnd(p)],
];
for (const b of BUCKETS) {
  const files = [join(OUT, `${b.name}.png`)];
  for (const [name, go] of STATES) {
    const { page, ctx } = await openPaused(browser, '?cpu=off', { width: b.w, height: b.h }, errors);
    await go(page);
    await raf(page);
    const f = join(OUT, `${b.name}_${name}.png`);
    await page.screenshot({ path: f });
    files.push(f);
    console.log(`state   ${b.name}_${name}.png`);
    await ctx.close();
  }
  // contact sheet
  const page = await browser.newPage({ viewport: { width: 1800, height: 1000 } });
  await page.setContent(`<body style="margin:0;background:#000;display:grid;grid-template-columns:1fr 1fr;gap:6px;font:14px monospace;color:#fff">${files.map((f) =>
    `<div>${f.split(/[\\/]/).pop()}<br><img style="width:100%" src="data:image/png;base64,${readFileSync(f).toString('base64')}"></div>`).join('')}</body>`);
  await page.screenshot({ path: join(OUT, `sheet_${b.name}.png`), fullPage: true });
  await page.close();
  console.log(`sheet   sheet_${b.name}.png`);
}
await browser.close();
if (errors.length) { console.error('page errors:', errors); process.exit(1); }
