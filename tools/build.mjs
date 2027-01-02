// Bundles everything into one HTML file: dist/index.html
import esbuild from 'esbuild'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), R = (f) => path.join(here, '..', f), dev = process.argv.includes('--dev'); if (!fs.existsSync(R('dist/assets.bin.gz'))) throw new Error('run `npm run assets` first');
// portraits are drawn from the models by the game itself (tools/icons.mjs) and shipped as pictures; a dev build may use slightly old ones
const iconKey = createHash('sha1').update([ 'dist/assets.bin.gz', 'src/ui/bake.js', ...['shaders', 'textures', 'anim', 'puppet'].map((f) => `src/render/${f}.js`)].map((f) => createHash('sha1').update(fs.readFileSync(R(f))).digest('hex')).join()).digest('hex').slice(0, 12), iconFile = R('dist/icons.json'), icons = () => { try { return JSON.parse(fs.readFileSync(iconFile, 'utf8')); } catch { return { key: '', im: {} }; } };
const bundle = async (im) => (await esbuild.build({ entryPoints: [R('src/main.js')], bundle: true, write: false, format: 'iife', minify: !dev, target: 'es2022', legalComments: 'none', logLevel: 'error', plugins: [{ name: 'baked', setup(b) { b.onResolve({ filter: /^baked-icons$/ }, () => ({ path: 'baked-icons', namespace: 'baked' })); b.onLoad({ filter: /.*/, namespace: 'baked' }, () => ({ contents: JSON.stringify(im), loader: 'json' })); } }] })).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const font = (fam, w, f) => `@font-face{font-family:"${fam}";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(R('assets/fonts/' + f)).toString('base64')}) format("woff2")}`;
const css = [font('Sansita', 900, 'sansita-latin-900-normal.woff2'), font('Alegreya Sans', 500, 'alegreya-sans-latin-500-normal.woff2'), font('Alegreya Sans', 700, 'alegreya-sans-latin-700-normal.woff2'), font('Alegreya Sans', 800, 'alegreya-sans-latin-800-normal.woff2'), fs.readFileSync(R('src/ui/style.css'), 'utf8')].join('\n');
const page = (js, own) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Tidewick</title>
<meta name="claude:search" content="Tidewick is an original third-person tower defence brawler for one to four players on one screen. Build contraptions, fight sea creatures by hand and keep a lighthouse lamp burning while the tide floods and drains the map between waves. Eight Keepers with 32 contraptions between them, 24 skins that change their contraptions and skills too, a harbour full of people with a story to tell, four maps with ten difficulty levels, and a lit, textured 3D look. Split-screen co-op action tower defense, hero defense game.">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style id="css">
${css}
</style>
</head>
<body>
<canvas id="c" tabindex="0"></canvas>
<div id="ui"></div>
<div id="load"><h1>Tidewick</h1><b>Hauling in the nets</b><div><i></i></div></div>
<script type="text/plain" id="assets">${fs.readFileSync(R('dist/assets.bin.gz')).toString('base64')}</script>
${own ? '<script>window.TW_OWNER = 1;</script>\n' : ''}<script id="game">
${js}
</script>
</body>
</html>
`;
if (icons().key !== iconKey && (!dev || !icons().key)) { const { bake } = await import('./icons.mjs'), tmp = R('dist/icons-page.html'); fs.writeFileSync(tmp, page(await bundle({}))); try { fs.writeFileSync(iconFile, JSON.stringify({ key: iconKey, im: await bake(tmp) })); console.log('drew the portraits'); } catch (e) { if (!/playwright|executable/i.test(e.message)) throw e; console.log('no Playwright browser here: keeping the portraits there are, or letting the game draw its own at start-up'); } finally { fs.rmSync(tmp, { force: true }); } }
// dist/index.html is the game; dist/owner.html is the same game with the tester's board, for the owner's private page only
const js = await bundle(icons().im), html = page(js); fs.writeFileSync(R('dist/index.html'), html); fs.writeFileSync(R('dist/owner.html'), page(js, 1)); console.log(`dist/index.html ${(html.length / 1048576).toFixed(2)} MB (js ${(js.length / 1024).toFixed(0)} KB${icons().key !== iconKey ? ', older portraits' : ''})`);
