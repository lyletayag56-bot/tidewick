// node tools/shot.mjs <out.png> <names,comma> [json options]  -> contact sheet of sculpts
import { createRequire } from 'node:module'; import esbuild from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), here = path.dirname(fileURLToPath(import.meta.url));
const [out, names, opts] = process.argv.slice(2), opt = opts ? JSON.parse(opts) : {};
const js = (await esbuild.build({ entryPoints: [path.join(here, '../src/viewer.js')], bundle: true, write: false, format: 'iife', logLevel: 'error' })).outputFiles[0].text;
const b64 = fs.readFileSync(path.join(here, opt.solo ? '../dist/solo.bin.gz' : '../dist/assets.bin.gz')).toString('base64');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await b.newPage({ viewport: { width: opt.w || 1200, height: opt.h || 800 } });
pg.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /THREE|error/i.test(t)) console.log('[page]', t.slice(0, 1500)); }); pg.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 800)));
await pg.setContent('<body style="margin:0;background:#222"><canvas></canvas></body>'); await pg.addScriptTag({ content: `window.ASSETS="${b64}"` }); await pg.addScriptTag({ content: js });
const r = await pg.evaluate(([n, o]) => window.show(n, o), [names.split(','), opt]); console.log(r.join('  ')); await pg.screenshot({ path: out }); await b.close();
