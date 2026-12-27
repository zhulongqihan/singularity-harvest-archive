import { activeLevels, readSwitches, type Loadout } from './loadout'
import { computePlayerStats, SKILLS } from './skills'
import { seededRandom, Simulation } from './simulation'
import type { Point, RunSummary, SaveData } from './types'

// A new ruleset must change this identifier before replays are accepted.
// Never silently play a different universe under a remembered score.
export const RULESET = '1.1.0-short.1'
export interface Departure extends Loadout {
  rules: typeof RULESET
  seed: number
  width: number
  height: number
  collect: Point
  run: number
  tier: number
  bankedCores: number
}

export interface FlightLog extends Departure {
  result: RunSummary
  status: 'settled' | 'early' | 'in-flight'
  collapses: number
}

export function departure(save: SaveData, world: {width: number, height: number}, seed: number): Departure {
  return {
    rules: RULESET, seed: seed >>> 0, width: world.width, height: world.height,
    collect: {x: 85, y: 46}, run: save.runs + 1, tier: save.endless ? save.selectedTier : 0,
    bankedCores: save.cores, levels: {...save.levels}, disabled: [...save.disabled],
  }
}

export function createFlight(entry: Departure) {
  const sim = new Simulation(computePlayerStats(activeLevels(entry)), entry.width, entry.height,
    seededRandom(entry.seed), entry.bankedCores, entry.tier, entry.run)
  sim.setCollectTarget(entry.collect.x, entry.collect.y)
  return sim
}

export function logFlight(entry: Departure, sim: Simulation): FlightLog {
  return {...entry, result: sim.summary(), collapses: sim.collapseCount,
    status: sim.endedEarly ? 'early' : sim.phase === 'done' ? 'settled' : 'in-flight'}
}

function integer(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}
function bounded(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max
}

// Untrusted file input. A malformed record loses its practice button, not
// the user's entire campaign. No seed, equipment or geometry is guessed.
export function readFlight(raw: unknown): FlightLog | undefined {
  if (!raw || typeof raw !== 'object') return
  const {rules, seed, width, height, collect, run, tier, bankedCores, levels, disabled, result, status, collapses} = raw as FlightLog
  if (rules !== RULESET || !integer(seed, 0, 0xffffffff) || !integer(run, 1) || !integer(tier) || !integer(bankedCores)) return
  if (!bounded(width, 65536) || !bounded(height, 65536) || Math.abs(width * height - 1280 * 720) > 1e-5) return
  if (!bounded(collect?.x, width) || !bounded(collect?.y, height)) return
  if (!levels || typeof levels !== 'object' || !integer(levels.core_wake, 1) || !Array.isArray(disabled)) return
  if (Object.keys(levels).some(id => !integer(levels[id], 1, SKILLS.find(n => n.id === id)?.maxLevel ?? 0))) return
  const switches = readSwitches(disabled, levels)
  if (switches.length !== disabled.length || !!levels.capstone_big_crunch !== (tier > 0)) return
  if (!['settled', 'early', 'in-flight'].includes(status) || !integer(collapses)) return
  if (!integer(result?.dust) || !integer(result?.cores) || !integer(result?.kills) ||
    !bounded(result?.maxCombo, Number.MAX_SAFE_INTEGER) || !bounded(result?.duration, 41)) return
  const {dust, cores, kills, maxCombo, duration} = result
  return {rules, seed, width, height, collect: {x: collect.x, y: collect.y}, run, tier, bankedCores,
    levels: {...levels}, disabled: switches, result: {dust, cores, kills, maxCombo, duration}, status, collapses}
}
