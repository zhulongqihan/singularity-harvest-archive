import { expect, it } from 'vitest'
import { activeLevels, gearLabel, inactiveNodes, readSwitches, switchPreview, toggleSkill } from '../src/game/loadout'
import { computePlayerStats, isUnlocked, purchaseSkill, SKILLS } from '../src/game/skills'
import { decodeSave, defaultSave } from '../src/game/storage'
import { catalystPreview } from '../src/game/coreProgress'
import { finishTier, syncArchive } from '../src/game/archive'

const max = Object.fromEntries(SKILLS.map(n => [n.id, n.maxLevel]))
function wallet() {
  const save = {...defaultSave(), dust:100000, cores:300}
  for (const n of SKILLS) {
    while ((save.levels[n.id] ?? 0) < n.maxLevel) expect(purchaseSkill(save, n.id)).toBe(true)
  }
  delete save.endingExposure
  syncArchive(save)
  return save
}

it('turns every purchased upgrade off and on without paying again or losing an achievement', () => {
  const save = wallet()
  const baseline = structuredClone(save)
  expect(activeLevels(save)).toEqual(max)
  for (const {id} of SKILLS) {
    if (id === 'capstone_big_crunch') continue
    const preview = switchPreview(save, id)!
    expect(preview.enabling).toBe(false)
    expect(toggleSkill(save, id)).toBe(true)
    const active = activeLevels(save)
    expect(active[id]).toBe(id === 'core_wake' ? 1 : undefined)
    expect(inactiveNodes(save).length).toBe(preview.affected.length + 1)
    for (const n of SKILLS.filter(n => active[n.id] && n.id !== 'capstone_big_crunch'))
      expect(isUnlocked(n, active)).toBe(true)
    expect(syncArchive(save)).toEqual({entries:[],medals:[]})
    expect(toggleSkill(save, id)).toBe(true)
    expect(save).toEqual(baseline)
  }
  expect(save.medalIds).toContain('atlas')
  expect(gearLabel(save)).toBe('装备 23 项 · 全部启用')
})

it('leaves the cutter on when disabling arcs and remembers independent switches after a restart', () => {
  const save = wallet()
  expect(switchPreview(save,'wpn_lightning')!.affected.map(n => n.id)).toEqual(['wpn_arc_overload','wpn_supernova'])
  toggleSkill(save, 'wpn_lightning')
  toggleSkill(save, 'wpn_saw')
  expect(inactiveNodes(save).length).toBe(6)
  const next = decodeSave(JSON.stringify(save))!
  toggleSkill(next, 'wpn_saw')
  expect(computePlayerStats(activeLevels(next))).toMatchObject({
    sawDps:46, lightningJumps:0, arcOverloadChance:0, supernovaRays:0, shrapnelCount:14,
  })
  expect(next.disabled).toEqual(['wpn_lightning'])
  toggleSkill(next, 'wpn_lightning')
  expect(activeLevels(next)).toEqual(max)
  expect(next.dust).toBe(save.dust)
  expect(next.cores).toBe(save.cores)
})

it('shows the exact diff when two branches inhibit a single descendant', () => {
  const save = wallet()
  toggleSkill(save, 'grav_auto_nova')
  toggleSkill(save, 'grav_aftershock')
  expect(switchPreview(save,'grav_auto_nova')!.affected).toEqual([])
  const preview = switchPreview(save,'grav_binary')!
  expect(preview.enabling).toBe(true)
  expect(preview.affected.map(n=>n.id)).toEqual(['grav_auto_nova','grav_aftershock'])
  expect(toggleSkill(save,'grav_binary')).toBe(true)
  expect(computePlayerStats(activeLevels(save))).toMatchObject({autoNovaThreshold:8,binaryCount:2})
})

it('holds the ending and the starting core while temporarily stripping every branch', () => {
  const save = wallet()
  for (const id of ['core_wake','wpn_saw','grav_horizon','auto_magnet','eco_time']) toggleSkill(save,id)
  expect(activeLevels(save)).toEqual({core_wake:1,capstone_big_crunch:1})
  expect(gearLabel(save)).toBe('装备 1 项 · 停用 22 项 · 奇点仅 1 级')
  expect(toggleSkill(save,'capstone_big_crunch')).toBe(false)
  finishTier(save,1)
  expect(save.selectedTier).toBe(2)
  expect(computePlayerStats(activeLevels(save))).toMatchObject({duration:20,autoNovaThreshold:0,binaryCount:0,endless:true})
  toggleSkill(save,'grav_binary')
  expect(activeLevels(save).core_wake).toBe(1)
  expect(activeLevels(save).grav_binary).toBe(2)
})

it('keeps purchases dormant behind paused parents and previews the real held-core bonus', () => {
  const save = {...defaultSave(),dust:8000,cores:22}
  for (const id of ['auto_magnet','auto_drone','auto_fever','auto_dark_amp']) expect(purchaseSkill(save,id)).toBe(true)
  toggleSkill(save,'auto_magnet')
  const catalyst = SKILLS.find(n=>n.id==='auto_dark_amp')!
  expect(catalystPreview(save,catalyst)).toContain('+0% → +0%')
  expect(purchaseSkill(save,'auto_dark_amp')).toBe(true)
  expect(save.levels.auto_dark_amp).toBe(2)
  expect(activeLevels(save).auto_dark_amp).toBeUndefined()
  toggleSkill(save,'auto_magnet')
  expect(activeLevels(save).auto_dark_amp).toBe(2)
})

it('accepts two owned top branches even if temporarily dormant, charging once', () => {
  const save = wallet()
  save.endless = false
  delete save.levels.capstone_big_crunch
  for (const id of ['wpn_saw','grav_auto_nova','eco_time']) toggleSkill(save,id)
  const before = save.cores
  expect(purchaseSkill(save,'capstone_big_crunch')).toBe(true)
  expect(purchaseSkill(save,'capstone_big_crunch')).toBe(false)
  expect(save.cores).toBe(before-12)
  expect(save.endingExposure).toEqual({stage:'shutter',elapsed:0})
  expect(save.endless).toBe(true)
})

it('rejects unowned, duplicate and impossible switches and keeps malformed old purchases inactive', () => {
  const s = defaultSave()
  for (const id of ['dummy','__proto__','wpn_saw','core_wake','capstone_big_crunch'])
    expect(toggleSkill(s,id)).toBe(false)
  expect(readSwitches(['bogus','wpn_saw','wpn_saw',1,'capstone_big_crunch'],max)).toEqual(['wpn_saw'])
  const legacy = decodeSave(JSON.stringify({version:3,levels:{grav_binary:2,core_wake:1},disabled:['grav_binary']}))!
  expect(legacy.levels.grav_binary).toBe(2)
  expect(legacy.disabled).toEqual([])
  expect(activeLevels(legacy).grav_binary).toBeUndefined()
  expect(toggleSkill(legacy,'grav_binary')).toBe(false)
})
