// The 72 seeds and hand motion in the independent review stay read-only.
// Rebuild the short game's real purchase/switch/save/replay paths in memory.
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { recorded } from '../../2026-review/lab/paths.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const out = resolve(root,'../../output/short-voyage')
mkdirSync(out, {recursive:true})
const {outputFiles} = await build({
  stdin:{contents:['voyage','storage','skills','loadout'].map(m=>"export * from './src/game/"+m+"'").join('\n'),loader:'ts',resolveDir:root},
  platform:'node',bundle:true,write:false,format:'esm'
})
const {SKILLS, defaultSave, purchaseSkill, activeLevels, toggleSkill, departure, createFlight, decodeSave, logFlight} =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const csv = file => {
  const [header,...rows] = readFileSync(resolve(root,'../2026-review/evidence/'+file),'utf8').trim().split(/\r?\n/)
  const keys = header.split(',')
  return rows.map(line => Object.fromEntries(line.split(',').map((value,i) => [keys[i],value])))
}
const low = csv('base-paired.csv').filter(r => r.route === 'r6' && ['saw','arc'].includes(r.scenario))
const high = csv('base-alt.csv').filter(r => r.route === 'anchor' && ['auto','hands'].includes(r.key))
const seeds = low.filter(row => row.scenario === 'saw').map(row => Number(row.seed))
assert.equal(new Set(seeds).size, 72)
const path = recorded(6)
const lowKit = {
  core_wake:5, grav_horizon:5, grav_vortex:4, grav_well_mult:5, eco_time:5, eco_density:5,
  eco_volatile:1, eco_gold:4, eco_comet:3, auto_magnet:4, wpn_saw:1, wpn_lightning:1,
}
const full = Object.fromEntries(SKILLS.map(n => [n.id,n.maxLevel]))
const clone = data => decodeSave(JSON.stringify(data))
function buy(levels, tier) {
  const save = {...defaultSave(), dust:1000000, cores:500, runs:5}
  for (const n of SKILLS) {
    while ((save.levels[n.id] || 0) < levels[n.id]) assert(purchaseSkill(save, n.id))
  }
  delete save.endingExposure
  save.highestTier = save.selectedTier = tier || 1
  save.cores = tier ? 16 : 8
  return save
}
function run(save, seed, tier) {
  const start = departure(save, {width:1280,height:720}, seed)
  start.collect = {x:60,y:39}
  const s = createFlight(start)
  let i = 0
  for (let f=0; s.phase !== 'done'; f++) {
    assert(f < 3000)
    if (tier) {
      if (!f) s.setCharging(true)
      if (f === 2355) s.setCharging(false)
    } else {
      while (i < path.length && path[i][0] <= f/60) {
        const [,op,x,y] = path[i++]
        if (op !== 'up') s.setPointer(x,y)
        if (op === 'down') s.setCharging(true)
        if (op === 'up') s.setCharging(false)
      }
    }
    s.update(1/60)
    s.drainEvents()
  }
  const remembered = clone({...save, runs:6, lastFlight:logFlight(start,s)}).lastFlight
  assert.deepEqual(remembered.result,s.summary())
  return {dust:s.dust,kills:s.kills,cores:s.cores,bursts:s.collapseCount,combo:+s.maxCombo.toFixed(3)}
}
const results = []
for (const [tier, kit, id, pair] of [
  [0, lowKit, 'wpn_lightning', ['arc','saw']],
  [100, full, 'grav_auto_nova', ['auto','hands']],
]) {
  const before = buy(kit,tier)
  const off = clone(before)
  assert(toggleSkill(off, id))
  const on = clone(off)
  assert(toggleSkill(on, id))
  assert.deepEqual(on.levels,before.levels)
  assert.deepEqual(activeLevels(on),activeLevels(before))
  assert.equal(before.dust,on.dust)
  assert.equal(before.cores,on.cores)
  for (const seed of seeds) {
    for (const [index, save] of [clone(on),clone(off)].entries()) {
      const name = pair[index]
      const ref = (tier ? high : low).find(r => +r.seed === seed && (r.key || r.scenario) === name)
      assert(ref)
      const result = run(save,seed,tier)
      const original = {dust:+ref.dust,kills:+ref.kills,cores:+ref.cores,bursts:+ref.bursts,combo:+(ref.combo || ref.max)}
      assert.deepEqual(result, original, name+' '+seed+': '+JSON.stringify({result,original}))
      results.push({seed,mode:name,...result})
    }
  }
}
const median = values => {
  const sorted = [...values].sort((a,b)=>a-b)
  return (sorted[35]+sorted[36])/2
}
const pairs = [['arc','saw'],['auto','hands']].map(([on,off]) => {
  const read = name => results.filter(r => r.mode===name).map(r => r.dust)
  const a=read(on), b=read(off)
  return {on, off, n:b.length, enabledMedian:median(a), disabledMedian:median(b),
    offWins:b.filter((dust,i) => dust>a[i]).length, pairedMedianRatio:median(b.map((dust,i) => dust/a[i]))}
})
const report = {matched:results.length, fields:['dust','kills','cores','bursts','maxCombo rounded to .001'],pairs}
writeFileSync(resolve(out,'paired.json'), JSON.stringify(report,null,2)+'\n')
writeFileSync(resolve(out,'paired.csv'), [Object.keys(results[0]).join(','),...results.map(r=>Object.values(r).join(','))].join('\n')+'\n')
console.log(report)
