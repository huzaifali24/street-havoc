// Runs tests/qa.mjs against the PRODUCTION build served by `vite preview` (port 4173).
// The preview server has no HMR/live-reload client, so long runs can't be interrupted by a
// dev-server reconnect reloading the page. Usage: npm run qa:prod
import { spawn } from 'node:child_process';
const preview = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { shell: true, stdio: 'ignore' });
const url = 'http://localhost:4173/';
for (let i = 0; i < 60; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 500)); }
const qa = spawn(process.execPath, ['tests/qa.mjs'], { stdio: 'inherit', env: { ...process.env, BASE: url } });
qa.on('exit', (code) => { preview.kill(); if (process.platform === 'win32') spawn('taskkill', ['/pid', String(preview.pid), '/T', '/F'], { shell: true }); process.exit(code ?? 1); });
