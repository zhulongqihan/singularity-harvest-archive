import { SKILLS, isUnlocked } from './skills'
import type { Levels } from './types'

/** Only voluntary switches are saved. A dependent goes dormant while ANY
 * required branch sleeps. Restoring a branch leaves other switches intact. */
export type Loadout = { levels: Levels, disabled: string[] }
const nodes = new Map(SKILLS.map(n => [n.id, n]))
const root = 'core_wake'
const ending = 'capstone_big_crunch'

export function switchable(id: string, levels: Levels) {
  return nodes.has(id) && id !== ending && levels[id] > (id === root ? 1 : 0)
}

export function readSwitches(raw: unknown, levels: Levels) {
  if (!Array.isArray(raw)) return []
  return SKILLS.filter(n => switchable(n.id, levels) && raw.includes(n.id)).map(n => n.id)
}

export function activeLevels({levels, disabled}: Loadout): Levels {
  // SKILLS is in prerequisite order. Level I of the starting singularity
  // and ownership of the ending are permanent, even in a stripped loadout.
  const active: Levels = { [root]: disabled.includes(root) ? 1 : levels[root] || 1 }
  for (const node of SKILLS) {
    const {id} = node
    if (id === root || !levels[id]) continue
    if (id === ending || (!disabled.includes(id) && isUnlocked(node, active))) active[id] = levels[id]
  }
  return active
}

export function switchPreview(equipment: Loadout, id: string) {
  const {levels, disabled} = equipment
  if (!switchable(id, levels)) return
  const active = activeLevels(equipment)
  const enabling = active[id] !== levels[id]
  const switches = new Set(disabled)
  if (enabling) {
    // Tapping a blocked descendant explicitly opts its required ancestors
    // back in. A dimmed core still satisfies the level-I prerequisite.
    const enable = (key: string) => {
      if (active[key] && key !== id) return
      switches.delete(key)
      nodes.get(key)?.parents.forEach(enable)
    }
    enable(id)
  } else switches.add(id)
  const next = readSwitches([...switches], levels)
  const after = activeLevels({levels, disabled: next})
  if (after[id] === active[id]) return
  const affected = SKILLS.filter(n => n.id !== id && after[n.id] !== active[n.id])
  return {enabling, affected, next}
}

export function toggleSkill(equipment: Loadout, id: string) {
  const preview = switchPreview(equipment, id)
  if (!preview) return false
  equipment.disabled = preview.next
  return true
}

export function inactiveNodes(equipment: Loadout) {
  const active = activeLevels(equipment)
  return SKILLS.filter(n => equipment.levels[n.id] && active[n.id] !== equipment.levels[n.id])
}

export function gearLabel(equipment: Loadout) {
  const count = Object.keys(activeLevels(equipment)).filter(id => id !== ending).length
  const off = inactiveNodes(equipment).filter(n => n.id !== root).length
  const baseOnly = equipment.disabled.includes(root)
  return '装备 ' + count + ' 项' + (off ? ' · 停用 ' + off + ' 项' : baseOnly ? '' : ' · 全部启用') +
    (baseOnly ? ' · 奇点仅 1 级' : '')
}
