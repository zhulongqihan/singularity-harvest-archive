import { SKILLS, canPurchaseSkill, getVisibleNodes } from '../game/skills'
import { activeLevels, gearLabel } from '../game/loadout'
import type { SaveData, SkillNodeDef } from '../game/types'
import type { FlightLog } from '../game/voyage'
import { icon } from './icons'
import './voyage.css'

const labels = {
  loadout: '出航配置',
  lastFlight: '上一航次',
  dustRecord: '最高星尘',
  comboRecord: '最高倍率',
}
type Page = keyof typeof labels
const fmt = (value: number) => value.toLocaleString('en-US')
const levels = (value: number) => 'Lv.' + value
const serial = (value: number) => String(value).padStart(2, '0')

function logHeader(log: FlightLog) {
  const {result} = log
  const status = log.status === 'early' ? ' · 提前结束' : log.status === 'in-flight' ? ' · 航行中记录' : ''
  return `<div class="flight-meta">
    <strong>航次 ${serial(log.run)} · ${log.tier ? '无尽 T' + log.tier : '收割'}${status}</strong>
    <p><span>${fmt(result.dust)} 星尘</span><span>${fmt(result.cores)} 暗核</span><span>击碎 ${fmt(result.kills)}</span><span>倍率 ×${result.maxCombo.toFixed(1)}</span></p>
    <small>起步 ${fmt(log.bankedCores)} 核 · ${result.duration.toFixed(1)} 秒 · ${log.collapses} 次坍缩</small>
    <small>星场 ${log.seed.toString(16).padStart(8,'0').toUpperCase()} · ${Math.round(log.width)} × ${Math.round(log.height)} <span>版本 ${log.rules}</span></small>
  </div>`
}

function logBody(save: SaveData, page: Page, jump: boolean) {
  const log = page === 'loadout' ? undefined : save[page]
  if (page !== 'loadout' && !log) {
    const prior = page === 'dustRecord' && save.bestRunDust > 0 ? fmt(save.bestRunDust) + ' 星尘' :
      page === 'comboRecord' && save.bestCombo > 1 ? '×' + save.bestCombo.toFixed(1) : ''
    return `<p class="flight-empty">${prior
      ? '历史纪录 ' + prior + '。旧档没有可靠的配装记录，刷新纪录后会保留新配置。'
      : page === 'lastFlight' ? '完成本版第一航次后，星图会保留它的开局和装备。' : '还没有这项纪录。'}</p>`
  }
  const outfit = log || save
  const active = activeLevels(outfit)
  const choose = !log && jump
  const nodes = choose ? getVisibleNodes(outfit.levels) : SKILLS.filter(n => outfit.levels[n.id])
  const render = (node: SkillNodeDef) => {
    const id = node.id
    const level = outfit.levels[id] || 0
    const off = level && level !== active[id]
    const price = !log && canPurchaseSkill(node, save)
    const state = !level ? (price ? '可点亮' : '未点亮') :
      off ? levels(level) + ' · ' + (id === 'core_wake' ? '仅用 Lv.1' : outfit.disabled.includes(id) ? '已停用' : '随前置停用') :
      id === 'capstone_big_crunch' ? '已通关' : levels(level)
    const body = `<span>${node.name}</span><b class="${off ? 'flight-off' : price ? 'flight-ready' : ''}">${state}${choose ? '　›' : ''}</b>`
    return choose ? `<button data-choose="${id}">${body}</button>` : `<div>${body}</div>`
  }
  return `${log ? logHeader(log) : ''}
    <p class="outfit-caption">${gearLabel(outfit)}</p>
    ${choose ? '<small>点节点看详情。停用保留等级，恢复无需再付费。</small>' : ''}
    ${log && page === 'lastFlight' ? '<small>重练使用这里的装备和原场尺寸。只重现开局，后续随操作变化。</small>' : ''}
    <div class="outfit-list">${nodes.map(render).join('')}</div>`
}

export function showVoyages(dialog: HTMLDialogElement, save: SaveData, page: Page, choose?: (id: string) => void) {
  dialog.setAttribute('aria-label', '航次与配装')
  const tabs = (Object.keys(labels) as Page[]).filter(key => choose || key !== 'loadout')
  dialog.innerHTML = `<div class="flight-book">
    <header><h2>航次与配装</h2><button class="tool" data-act="close" aria-label="关闭">${icon('close')}</button></header>
    <nav>${tabs.map(key => `<button data-log="${key}">${labels[key]}</button>`).join('')}</nav>
    <section class="flight-page" aria-live="polite"></section>
    ${choose && save.lastFlight ? '<button data-act="last-field" class="flight-repeat">再试这一片 · 不入账</button>' : ''}
  </div>`
  const body = dialog.querySelector<HTMLElement>('.flight-page')!
  const repeat = dialog.querySelector<HTMLButtonElement>('.flight-repeat')
  const render = (key: Page) => {
    for (const tab of dialog.querySelectorAll<HTMLButtonElement>('[data-log]'))
      tab.setAttribute('aria-pressed', String(tab.dataset.log === key))
    if (repeat) repeat.hidden = key !== 'lastFlight'
    body.innerHTML = logBody(save, key, !!choose)
    body.scrollTop = 0
  }
  dialog.querySelector<HTMLElement>('.flight-book')!.onclick = e => {
    const button = (e.target as Element).closest<HTMLButtonElement>('button')
    if (button?.dataset.log) render(button.dataset.log as Page)
    if (button?.dataset.choose && choose) {
      dialog.close()
      choose(button.dataset.choose)
    }
  }
  render(page)
  dialog.showModal()
}
