// Builds each map's terrain in a worker, cached by source.
import { Worker, isMainThread, parentPort } from 'node:worker_threads'; import { createHash } from 'node:crypto';
import fs from 'node:fs'; import path from 'node:path'; import v8 from 'node:v8'; import { fileURLToPath } from 'node:url'; import { packModel } from '../pack.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), IDS = ['quay', 'kelp', 'rime', 'wrack', 'port'];
export async function buildMaps(pk, cacheDir) {
  const sdf = fs.readFileSync(path.join(here, '../sdf.mjs'), 'utf8'), cut = (a, b) => sdf.slice(sdf.indexOf(a), sdf.indexOf(b)), common = fs.readFileSync(path.join(here, 'lib.mjs'), 'utf8') + cut('// Value noise', 'class Part') + cut('// Surface nets', 'const DIRS') + cut('export function simplify', 'export function buildSculpt'), out = []; // only the meshing code matters to a map
  const jobs = IDS.filter((id) => fs.existsSync(path.join(here, id + '.mjs'))).map((id) => [id, path.join(cacheDir, `map-${id}-` + createHash('sha1').update(common).update(fs.readFileSync(path.join(here, id + '.mjs'))).digest('hex').slice(0, 16))]);
  await Promise.all(jobs.filter(([, f]) => !fs.existsSync(f)).map(([id, f]) => new Promise((res, rej) => { const w = new Worker(fileURLToPath(import.meta.url)); w.postMessage([id, f]); w.on('message', (m) => { console.log(m); w.terminate(); res(); }); w.on('error', rej); })));
  for (const [id, f] of jobs) { const { def, r } = v8.deserialize(fs.readFileSync(f)); out.push({ ...def, id, mesh: packModel(pk, r.out, true), G: pk.ints(r.G, 1, 16), K: pk.ints(r.K, 1, 8), gw: r.gw, gh: r.gh, gs: r.GS }); }
  return out;
}
if (!isMainThread) parentPort.on('message', async ([id, f]) => {
  const t = Date.now(), { buildLand } = await import('./lib.mjs'), def = (await import(`./${id}.mjs`)).default, r = await buildLand(def); const { land, paint, wall, err, ...rest } = def; rest.rect = [land.o.x0, land.o.z0, land.o.x1, land.o.z1];
  fs.writeFileSync(f, v8.serialize({ def: JSON.parse(JSON.stringify(rest)), r })); parentPort.postMessage(`  map ${id}: ${r.out.P.length / 4} verts, ${r.out.I.length / 3} tris, ${Date.now() - t}ms`);
});
