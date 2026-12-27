import { expect, it } from 'vitest'
import { battlefieldSize } from '../src/game/battlefield'
import { createFlight, departure, logFlight, readFlight } from '../src/game/voyage'
import { decodeCopy, decodeSave, defaultSave } from '../src/game/storage'
import { SKILLS } from '../src/game/skills'
import { toggleSkill } from '../src/game/loadout'
import type { Simulation } from '../src/game/simulation'

function setup() {
  const save = {...defaultSave(),runs:5,levels:Object.fromEntries(SKILLS.map(n => [n.id,n.maxLevel])),
    dust:1729909, cores:16, endless:true, selectedTier:100, highestTier:100}
  toggleSkill(save,'grav_auto_nova')
  const entry = departure(save,battlefieldSize(1280,720),7)
  entry.collect = {x:60, y:39}
  return {save, entry}
}

function hold(sim: Simulation) {
  sim.setCharging(true)
  for (let f = 0; sim.phase !== 'done'; f++) {
    if (f === 2355) sim.setCharging(false)
    if (f > 3000) throw Error('The run did not end')
    sim.update(1 / 60)
    sim.drainEvents()
  }
  return {summary:sim.summary(), collapses:sim.collapseCount, observation:sim.observations}
}

it('reproduces an entire fixed-step original with one release after equipment, tier and wallet changes', () => {
  const {save, entry} = setup()
  const first = createFlight(entry)
  const reference = hold(first)
  expect(reference.summary).toMatchObject({dust:7059257503, kills:2338, cores:9})
  expect(reference.collapses).toBe(1)
  const log = logFlight(entry, first)
  save.lastFlight = save.dustRecord = save.comboRecord = log
  save.bestCombo = first.maxCombo
  save.bestRunDust = first.dust
  save.runs++
  save.cores = 91
  save.selectedTier = 12
  toggleSkill(save,'grav_auto_nova')
  toggleSkill(save,'wpn_saw')
  save.levels.eco_time = 1
  const restored = decodeCopy(JSON.stringify(save))!
  expect(restored.lastFlight).toEqual(log)
  expect(restored.dustRecord).toEqual(log)
  expect(restored.comboRecord).toEqual(log)
  const before = JSON.stringify(restored)
  const practice = createFlight(restored.lastFlight!)
  expect(practice).toMatchObject({bankedCores:16, runNumber:6, overdrive:100, width:1280, height:720})
  expect(practice.stats).toMatchObject({duration:40,autoNovaThreshold:0,binaryCount:0,sawDps:46})
  expect(hold(practice)).toEqual(reference)
  expect(JSON.stringify(restored)).toBe(before)
})

it.each([[320,568],[390,844],[1920,1080],[2560,1080]])('reopens the original field and RNG at %i × %i', (w,h) => {
  const save = {...defaultSave(), runs:2}
  const entry = departure(save, battlefieldSize(w,h), 0xffffffff)
  const first = createFlight(entry)
  const initial = structuredClone(first.crystals)
  first.endEarly()
  const log = logFlight(entry,first)
  expect(log.status).toBe('early')
  const again = readFlight(JSON.parse(JSON.stringify(log)))!
  const replay = createFlight(again)
  expect(replay.crystals).toEqual(initial)
  expect(replay.width).toBe(first.width)
  expect(replay.height).toBe(first.height)
  expect(replay.remaining).toBe(20)
})

it('keeps the best in-flight config without publishing it as a previous settled flight', () => {
  const {save, entry} = setup()
  const run = createFlight(entry)
  const log = logFlight(entry,run)
  expect(log.status).toBe('in-flight')
  const restored = decodeSave(JSON.stringify({...save,lastFlight:log,comboRecord:log}))!
  expect(restored.lastFlight).toBeUndefined()
  expect(restored.comboRecord).toEqual(log)
})

it('does not replay unknown builds, corrupt snapshots or legacy runs under fabricated conditions', () => {
  const {save, entry} = setup()
  const sim = createFlight(entry)
  sim.endEarly()
  const log = logFlight(entry, sim)
  const broken = [
    {seed:2**32},{rules:'different'},{seed:-1},{height:0},{width:1600},{tier:0},{tier:1.5},
    {levels:{core_wake:1,unknown:1}},{levels:{core_wake:1,wpn_saw:6}},
    {levels:{core_wake:1,'<bad>':1},tier:0},{bankedCores:-1},{collect:{x:1900,y:0}},
    {disabled:['grav_binary','grav_binary']},{status:'bad'},{result:{...log.result,kills:-2}},
  ]
  for (const change of broken) {
    expect(readFlight({...log,...change})).toBeUndefined()
    const restored = decodeSave(JSON.stringify({...save,runs:6,lastFlight:{...log,...change}}))!
    expect(restored.dust).toBe(save.dust)
    expect(restored.lastFlight).toBeUndefined()
  }
  for (const version of [1,2,3]) {
    const old = decodeCopy(JSON.stringify({...save,runs:6,version,shortVoyage:undefined,lastFlight:log}))!
    expect(old.disabled).toEqual([])
    expect(old.lastFlight).toBeUndefined()
  }
  expect(decodeCopy(JSON.stringify({...save,shortVoyage:2}))).toBeNull()
  expect(decodeCopy(JSON.stringify({...save,version:4}))).toBeNull()
  expect(decodeCopy(JSON.stringify({version:3}))).toBeNull()
  expect(decodeCopy(' '.repeat(128*1024)+JSON.stringify(save))).toBeNull()
})
