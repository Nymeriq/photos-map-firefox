// Builds the extension into dist/. `--dev` adds sourcemaps and the reload hook;
// `--watch` rebuilds on change.
import * as esbuild from 'esbuild';
import { cp, copyFile, mkdir, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Everything relative to this file, wherever the build is run from.
process.chdir(fileURLToPath(new URL('.', import.meta.url)));

const dev = process.argv.includes('--dev');
const watch = process.argv.includes('--watch');
const out = 'dist';

await rm(out, { recursive: true, force: true });
await mkdir(`${out}/licenses`, { recursive: true });
await cp('static', out, { recursive: true });
await copyFile('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', `${out}/maplibre-gl-worker.mjs`);
await copyFile('node_modules/maplibre-gl/LICENSE.txt', `${out}/licenses/maplibre-gl.txt`);

// Also in firefox-compat below: MapLibre draws heatmaps into a quarter-size buffer and stretches
// it (pixelated); draw it at full resolution instead (upstream's "sharp-heat").

/**
 * Firefox port: patches maplibre-gl 6.16.0 so it works inside a Firefox content script.
 * Each replacement must match exactly once, otherwise the build fails (same policy as sharp-heat).
 *  1. Worker URL goes through a Trusted Types policy. Google Photos sends
 *     `require-trusted-types-for 'script'`, which Firefox also applies to content scripts.
 *  2. Messages from the worker are copied into the extension's own realm (Xray wrappers
 *     deny `.constructor`), and so are fetch results.
 *  3. Two `.constructor` checks become safe against wrapped objects.
 */
const firefoxPatches = [
  ['new Worker(e,{type:`module`})', 'new Worker(__ttu(e),{type:`module`})'],
  ['return new Worker(e)}async', 'return new Worker(__ttu(e))}async'],
  ['receive(e){let t=e.data,n=t.id,', 'receive(e){let t=__xc(e.data),n=t.id,'],
  [
    'e.type===`json`?r.json():r.text();let a=await i;',
    'e.type===`json`?r.text().then(JSON.parse):r.text();let a=await i;(e.type===`arrayBuffer`||e.type===`image`)&&(a=new Uint8Array(a).slice().buffer);',
  ],
  [
    'e instanceof ArrayBuffer||e.constructor?.name===`ArrayBuffer`',
    'e instanceof ArrayBuffer||(()=>{try{return e.constructor?.name===`ArrayBuffer`}catch{return Object.prototype.toString.call(e)===`[object ArrayBuffer]`}})()',
  ],
  ['function Ec(e){return!!e&&e.constructor===Object}', 'function Ec(e){try{return!!e&&e.constructor===Object}catch{return!1}}'],
];
const firefoxHelpers =
  'var __ttp=(()=>{try{return trustedTypes.createPolicy("photos-map-firefox",{createScriptURL:u=>u})}catch{return null}})();' +
  'function __ttu(u){return __ttp?__ttp.createScriptURL(u):u}' +
  'function __xc(d){try{return structuredClone(d)}catch{return d}}\n';
const firefoxCompat = {
  name: 'firefox-compat',
  setup(build) {
    build.onLoad({ filter: /maplibre-gl[\\/]dist[\\/]maplibre-gl\.mjs$/ }, async (args) => {
      let source = await readFile(args.path, 'utf8');
      const quarter = 't.width/4,t.height/4';
      if (source.split(quarter).length - 1 !== 2) throw new Error('sharp-heat: unexpected maplibre-gl');
      source = source.replaceAll(quarter, 't.width,t.height');
      for (const [from, to] of firefoxPatches) {
        const found = source.split(from).length - 1;
        if (found !== 1) throw new Error(`firefox-compat: expected 1 match, found ${found} for: ${from}`);
        source = source.replace(from, () => to);
      }
      return { contents: firefoxHelpers + source, loader: 'js' };
    });
  },
};

const common = {
  bundle: true,
  target: 'firefox140',
  define: { __DEV__: String(dev) },
  minify: !dev,
  sourcemap: dev ? 'linked' : false,
  legalComments: 'eof',
  logLevel: 'info',
};

const builds = [
  // Small: runs on every Photos page.
  { ...common, entryPoints: ['src/content/index.ts'], outfile: `${out}/content.js`, format: 'iife' },
  // MapLibre and the map, imported by the content script the first time the map opens.
  {
    ...common,
    entryPoints: ['src/engine/index.ts'],
    outfile: `${out}/engine.js`,
    format: 'esm',
    loader: { '.css': 'text' },
    plugins: [firefoxCompat],
  },
  { ...common, entryPoints: ['src/background.ts'], outfile: `${out}/background.js`, format: 'esm' },
];

if (watch) {
  for (const options of builds) await (await esbuild.context(options)).watch();
} else {
  await Promise.all(builds.map((options) => esbuild.build(options)));
}
