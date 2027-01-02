// Builds every sculpt (in parallel, cached by content) and packs them into dist/assets.bin.gz
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import v8 from 'node:v8';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), cacheDir = path.join(here, '../node_modules/.sculpt-cache');
const sdfSrc = fs.readFileSync(path.join(here, 'sdf.mjs'), 'utf8');
async function allSculpts() {
  const out = new Map();
  for (const f of fs.readdirSync(path.join(here, 'sculpt')).filter((f) => f.endsWith('.mjs')).sort()) { const m = await import(`./sculpt/${f}`); for (const s of m.default()) { if (out.has(s.name)) throw new Error('duplicate sculpt ' + s.name); out.set(s.name, s); } }
  return out;
}
if (isMainThread) {
  const { Packer, packModel } = await import('./pack.mjs');
  const only = process.argv[2] ? process.argv[2].split(',') : null, solo = process.argv.includes('--solo'); // --solo packs just the named models, for a quick look (tools/try.mjs)
  fs.mkdirSync(cacheDir, { recursive: true });
  const t0 = Date.now(), S = await allSculpts(), todo = [], files = new Map();
  for (const [n, s] of S) { const h = createHash('sha1').update(sdfSrc).update(s.key()).digest('hex').slice(0, 20), f = path.join(cacheDir, `${n}-${h}`); files.set(n, f); if (!fs.existsSync(f) && (!only || only.some((o) => n.startsWith(o)))) todo.push([n, f]); }
  todo.total = todo.length; if (todo.length) await Promise.all(Array.from({ length: Math.min(os.cpus().length, todo.length) }, () => new Promise((res, rej) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: 1 }); const next = () => { const j = todo.shift(); if (j) w.postMessage(j); else { w.terminate(); res(); } };
    w.on('message', (m) => { if (m !== 'ready' && (process.env.V || todo.total < 8)) console.log(m); next(); }); w.on('error', rej);
  })));
  const pk = new Packer(), models = []; let tris = 0;
  for (const [n, f] of files) if (fs.existsSync(f) && (!solo || only.includes(n))) { const m = v8.deserialize(fs.readFileSync(f)); tris += m.I.length / 3; models.push(packModel(pk, m)); }
  const maps = []; const mapDir = path.join(here, 'maps');
  if (!solo && fs.existsSync(path.join(mapDir, 'build.mjs'))) { const { buildMaps } = await import('./maps/build.mjs'); maps.push(...await buildMaps(pk, cacheDir)); }
  const bin = pk.finish({ models, maps }); fs.mkdirSync(path.join(here, '../dist'), { recursive: true }); fs.writeFileSync(path.join(here, solo ? '../dist/solo.bin.gz' : '../dist/assets.bin.gz'), bin);
  console.log(`${models.length} models, ${maps.length} maps, ${(tris / 1000).toFixed(0)}k tris, ${(bin.length / 1048576).toFixed(2)} MB gz, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
} else {
  const { buildSculpt, ready } = await import('./sdf.mjs'); await ready(); const S = await allSculpts();
  parentPort.on('message', ([n, f]) => { const t = Date.now(), m = buildSculpt(S.get(n)); fs.writeFileSync(f, v8.serialize(m)); parentPort.postMessage(`  ${n}: ${m.P.length / 4} verts, ${m.I.length / 3} tris (lod ${m.L.length / 3}), ${Date.now() - t}ms${m.stat ? '\n' + m.stat.map((q, i) => [i, ...q]).sort((a, b) => b[1] - a[1]).slice(0, 14).map((q) => '      ' + q.join(' ')).join('\n') : ''}`); });
  parentPort.postMessage('ready');
}
