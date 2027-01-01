// Opens a build of the game, lets it draw every portrait at double size, and returns them as small WebP pictures.
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
import { HERO_IDS } from '../src/sim/data.js';
export async function bake(file, size = 224) {
  const { chromium } = createRequire(import.meta.url)('playwright'), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const p = await b.newPage({ viewport: { width: 320, height: 200 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript((n) => { window.TW_TEST = { q: 'mid' }; window.TW_BAKE = n; }, size * 2); await p.goto(pathToFileURL(file).href); await p.waitForFunction(() => window.TW?.state === 'title', null, { timeout: 240000 }); if (errs.length) throw new Error(errs.join('\n'));
    return await p.evaluate(async ([size, heroes]) => { const out = {}, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = size; x.imageSmoothingQuality = 'high'; for (const [k, src] of Object.entries(window.TW.ui.im)) { const im = new Image(); im.src = src; await im.decode(); x.clearRect(0, 0, size, size); let [sx, sy, sn] = [0, 0, im.width];
      if (!heroes.includes(k)) { const t = document.createElement('canvas'), q = t.getContext('2d'); t.width = t.height = sn; q.drawImage(im, 0, 0); const d = q.getImageData(0, 0, sn, sn).data; let a = sn, b = sn, e = 0, f = 0; for (let j = 0; j < sn; j++) for (let i = 0; i < sn; i++) if (d[(i + j * sn) * 4 + 3] > 24) { a = Math.min(a, i); e = Math.max(e, i); b = Math.min(b, j); f = Math.max(f, j); } const n = Math.max(e - a, f - b) * 1.08; sx = (a + e) / 2 - n / 2; sy = (b + f) / 2 - n / 2; sn = n; } // crop to the outline
      x.drawImage(im, sx, sy, sn, sn, 0, 0, size, size); out[k] = c.toDataURL('image/webp', 0.88); } return out; }, [size, HERO_IDS]);
  } finally { await b.close(); }
}
