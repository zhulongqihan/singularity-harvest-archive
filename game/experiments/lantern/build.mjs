// The published game and previous ferry stay byte-for-byte intact. Only the
// private build graph for this standalone edition changes the save namespace.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = path.resolve(here, '../..');
const ferry = path.join(root, 'experiments/last-ferry');
const src = path.join(ferry, 'src');
const work = path.join(root, 'output/lantern');
const dest = path.join(root, process.argv.includes('--install') ? 'release' : 'output/lantern/candidate');
const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');
const sha = data => createHash('sha256').update(data).digest('hex');
const uri = (mime, ...parts) => 'data:' + mime + ';base64,' + fs.readFileSync(path.join(...parts)).toString('base64');
function replace(source, needle, content) {
  assert.equal(source.split(needle).length, 2, 'upstream changed: ' + needle);
  return source.replace(needle, () => content);
}

// Keep a directly playable, lazily mounted copy of the complete v1.0.1 game.
// A player can try the original mechanics without risking their existing run.
const dist = path.join(root, 'dist');
const classicTemplate = read(dist, 'index.html');
const script = classicTemplate.match(/<script defer src="\.\/(assets\/index-[\w-]+\.js)"><\/script>/);
assert.ok(script, 'Run npm run build before packaging.');
const original = read(dist, script[1]);
const classic = replace(original, 'singularity-harvest:v1', 'singularity:lantern:classic:1');
assert.doesNotMatch(classic, /<\/script/i);
const favicon = uri('image/svg+xml', dist, 'orbit.svg');
const retro = classicTemplate.replace(script[0], '').replace('./orbit.svg', favicon)
  .replace(/<section id="launch-help"[\s\S]*?<\/section>/, '')
  .replace('</body>', () => '<script>' + classic + '</script></body>');
assert.doesNotMatch(retro, /<script[^>]+\bsrc=|<link[^>]+href="\.\//i);

const ledger = path.join(src, 'ledger.mjs');
const isolate = {
  name: 'standalone-save',
  setup(b) {
    b.onLoad({ filter: /[\\/]ledger\.mjs$/ }, ({ path: id }) => {
      assert.equal(path.resolve(id), ledger);
      const privateLedger = replace(read(ledger), 'singularity:last-ferry:harbours:1', 'singularity:lantern:harbours:1');
      return { contents: replace(privateLedger, "active:'snow'", "active:'river'"), loader: 'js' };
    });
  }
};
const bundle = await build({
  entryPoints: [path.join(here, 'main.mjs')], plugins: [isolate], format: 'iife',
  platform: 'browser', bundle: true, write: false, legalComments: 'none',
  minify: true, charset: 'utf8', target: ['chrome100', 'firefox103', 'safari15.5']
});
const code = bundle.outputFiles[0].text;
assert.doesNotMatch(code, /<\/script|singularity:last-ferry:harbours:1|singularity-harvest:v1|__marketV2Test/i);
for (const key of ['crossings', 'harbours']) assert.ok(code.includes('singularity:lantern:' + key + ':1'));
const art = {};
const assets = JSON.parse(read(ferry, 'evidence/assets.json')).rows;
assert.equal(assets.length, 14);
for (const {name, sha256} of assets) {
  const filename = path.join(ferry, 'art', name + '.webp');
  assert.equal(sha(fs.readFileSync(filename)), sha256, 'unexpected painting ' + name);
  art[name] = uri('image/webp', filename);
}
const styles = [
  ...fs.readdirSync(src).filter(n => n.endsWith('.css')).sort().map(n => read(src, n)),
  ...['title.css', 'passage.css', 'classic.css', 'requests.css'].map(n => read(here, n))
].join('\n');
const json = value => JSON.stringify(value).replace(/</g, '\\u003c');
let html = read(src, 'index.html');
for (const [from, to] of [
  ["default-src 'none';", "default-src 'none'; frame-src 'self' about:;"],
  ['<title>末班渡 · 奇点收割</title>', '<link rel="icon" href="' + favicon + '"><title>奇点收割 · 末班渡</title>'],
  ['<section id="crossing"', '<section id="passage" hidden aria-label="临江三夜"></section>\n <section id="crossing"'],
  ['</main>', ' <section id="classic" hidden aria-label="经典版"></section>\n</main>'],
  ['/*STYLE*/', styles], ['/*ART*/', json(art)],
  ['<script>/*BUNDLE*/</script>', '<script id="classic-source" type="application/json">' + json(retro) + '</script>\n<script>' + code + '</script>']
]) html = replace(html, from, to);
assert.doesNotMatch(html, /<script[^>]+\bsrc=|<img[^>]+\bsrc=["'](?:\.|https?:)/i);
function legacy(hash = '') {
  const target = '../index.html' + hash;
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>奇点收割</title>' +
    '<body style="background:#091a24"><a style="color:#fff1d6" href="' + target + '">进入奇点收割</a><script>location.replace(' +
    JSON.stringify(target) + ')</script></body></html>\n';
}
const output = {
  'index.html': html,
  'formal/index.html': legacy('#classic'),
  'market-v2/index.html': legacy(),
  'README.md': read(here, '游玩说明.md')
};
const sums = Object.fromEntries(Object.entries(output).map(([k, v]) => [k, sha(v)]));
const manifest = path.join(work, path.basename(dest) + '.json');
const last = fs.existsSync(manifest) ? JSON.parse(read(manifest)).files : {};
// Preflight the entire release before updating any file. Never replace a
// pre-existing local game or user edit by accident.
for (const name of Object.keys(output)) {
  const f = path.join(dest, name);
  if (!fs.existsSync(f)) continue;
  const got = sha(fs.readFileSync(f));
  assert.ok(got === last[name] || got === sums[name], 'Unrecognised local change: ' + f);
}
for (const [name, body] of Object.entries(output)) {
  const f = path.join(dest, name);
  fs.mkdirSync(path.dirname(f), {recursive: true});
  fs.writeFileSync(f, body);
  assert.equal(sha(fs.readFileSync(f)), sums[name]);
}
const record = {origin: sha(original), paintings: Object.keys(art).length, bytes: Buffer.byteLength(html), files: sums};
fs.writeFileSync(manifest, JSON.stringify(record, null, 2) + '\n');
console.log(dest, record.bytes, 'bytes', record.paintings, 'paintings', sums['index.html']);
