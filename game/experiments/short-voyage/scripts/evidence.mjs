// Publish only the compact set of local review artifacts after the full
// offline check. Rebuilding the game alone never overwrites reviewed evidence.
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { root, out } from './browser.mjs'

const evidence = resolve(root,'evidence')
const read = name => JSON.parse(readFileSync(resolve(out,name+'.json'),'utf8'))
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex')
const [manifest,unit,paired,layout,playtest,compat] = ['manifest','unit','paired','layout','playtest','compat'].map(read)
assert.equal(hash(resolve(root,'index.html')),manifest.sha256)
assert(unit.passed>0)
assert.equal(paired.matched,288)
assert.equal(layout.results.length,14)
assert.deepEqual(layout.results.flatMap(item=>item.issues),[])
assert.deepEqual(layout.errors,[])
assert.deepEqual(playtest.errors,[])
assert(playtest.legacyUnchanged && playtest.sample.imported)
assert.deepEqual(compat.map(item=>item.name),['firefox','webkit'])
for (const item of compat) assert(!item.failure && !item.errors.length && item.legacyUnchanged)
const pictures=['320x568-lightning','touch-dependent','568x320-nova','sample-detail','touch-retry','pc-parents','pc-retry']
mkdirSync(evidence,{recursive:true})
for (const shot of pictures) copyFileSync(resolve(out,'shots',shot+'.png'),resolve(evidence,shot+'.png'))
copyFileSync(resolve(out,'paired.csv'),resolve(evidence,'paired.csv'))
copyFileSync(resolve(out,'sample.json'),resolve(root,'sample.json'))
const summary={manifest,sampleSha256:hash(resolve(root,'sample.json')),unit,paired,layout,playtest,compat}
writeFileSync(resolve(evidence,'summary.json'),JSON.stringify(summary,null,2)+'\n')
console.log('Review evidence',manifest.sha256,pictures.length,'screenshots')
