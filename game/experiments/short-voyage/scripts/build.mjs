// Offline document, no dev server or asset folder required.
import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const output = resolve(root, '../../output/short-voyage')
await mkdir(output, {recursive:true})
const {version} = JSON.parse(await readFile(resolve(root,'package.json'),'utf8'))
const built = await build({
  absWorkingDir:root, entryPoints:['src/main.ts'], format:'iife', platform:'browser',
  charset:'utf8', target:'es2022', minify:true, bundle:true, write:false,
  outdir:output, legalComments:'inline'
})
const get = ext => built.outputFiles.find(f => f.path.endsWith(ext)).text
const js = get('.js'), css = get('.css')
const icon = (await readFile(resolve(root, 'public/orbit.svg'))).toString('base64')
assert(js.includes(version), 'Match the recorded simulation version to this package')
assert(!js.includes('singularity-harvest:'), 'Do not bundle access to the production namespace')
assert.equal(built.outputFiles.length, 2)
assert(!/<\/(script|style)/i.test(css + js))
assert(!/url\((?!data:)|@import/i.test(css))
const base = '17ad63e0'
const html = [
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'">`,
  '<meta name="theme-color" content="#06080f">',
  '<meta name="game-version" content="'+version+'">',
  '<meta name="game-revision" content="本地短篇 · 基于 '+base+'">',
  '<link rel="icon" href="data:image/svg+xml;base64,'+icon+'">',
  '<title>奇点收割 · 独立短篇</title><style>'+css+'</style></head><body>',
  '<main id="app"><canvas id="space" aria-label="引力场"></canvas><div id="interface"></div></main>',
  '<noscript>请启用 JavaScript 后重新打开这份短篇。</noscript>',
  '<script>'+js+'</script></body></html>\n',
].join('\n')
const manifest = {
  file:'experiments/short-voyage/index.html', version, base,
  bytes:Buffer.byteLength(html), sha256:createHash('sha256').update(html).digest('hex')
}
await writeFile(resolve(root, 'index.html'), html)
await writeFile(resolve(output, 'manifest.json'), JSON.stringify(manifest,null,2)+'\n')
console.log(manifest)
