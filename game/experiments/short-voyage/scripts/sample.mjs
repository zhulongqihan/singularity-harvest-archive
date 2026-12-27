// Optional, synthetic quick start. No personal account data or program hooks.
import { engine, out } from './browser.mjs'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const {defaultSave,SKILLS,purchaseSkill,toggleSkill,departure,createFlight,logFlight,battlefieldSize,
  syncArchive,recordObservations,finishTier,decodeCopy} = await engine()
const sample = {...defaultSave(),runs:5,dust:100000,cores:300}
for (const node of SKILLS) {
  for (let level=sample.levels[node.id]||0;level<node.maxLevel;level++) assert(purchaseSkill(sample,node.id))
}
delete sample.endingExposure
sample.selectedTier=sample.highestTier=100
sample.cores=16
assert(toggleSkill(sample,'grav_auto_nova'))
const opening = departure(sample,battlefieldSize(1280,720),7)
opening.collect={x:60,y:39}
const run = createFlight(opening)
run.setCharging(true)
for (let f=0;run.phase!=='done';f++) {
  assert(f<3000)
  if (f===2355) run.setCharging(false)
  run.update(1/60)
  run.drainEvents()
}
assert.equal(run.dust,7059257503)
assert.equal(run.kills,2338)
assert.equal(run.collapseCount,1)
sample.lastFlight=sample.dustRecord=sample.comboRecord=logFlight(opening,run)
sample.bestRunDust=run.dust
sample.bestCombo=run.maxCombo
sample.dust+=run.dust
sample.cores+=run.cores
sample.totalKills+=run.kills
sample.totalTime+=run.elapsed
sample.runs++
sample.overdriveRuns++
finishTier(sample,run.overdrive)
sample.selectedTier=100
recordObservations(sample,run.observations)
syncArchive(sample)
// Restore the automatic branch for "再次跃迁". "再试这一片" still uses
// the logged long hold. This makes the contrast available on the first visit.
assert(toggleSkill(sample,'grav_auto_nova'))
const text=JSON.stringify(sample,null,2)+'\n'
assert.deepEqual(decodeCopy(text),sample)
writeFileSync(resolve(out,'sample.json'),text)
console.log('Synthetic T100 practice copy',sample.lastFlight.result)
