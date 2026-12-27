import { SaveSession } from '../game/saveSession'
import { COPY_LIMIT, decodeCopy } from '../game/storage'
import './saveStatus.css'

const labels = {
  ready: '本机可保存',
  waiting: '另一页正在使用存档',
  memory: '仅本次有效',
  recovery: '存档需要恢复',
}

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], {type: 'application/json;charset=utf-8'}))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function button(label: string, action: () => void) {
  const el = document.createElement('button')
  el.type = 'button'
  el.textContent = label
  el.addEventListener('click', action)
  return el
}

export class SaveStatusView {
  private readonly notice = document.createElement('aside')
  private panel?: HTMLElement

  constructor(private readonly session: SaveSession, private readonly app: HTMLElement) {
    this.notice.className = 'save-notice'
    this.notice.setAttribute('aria-live', 'polite')
    this.notice.hidden = true
    document.body.append(this.notice)
  }

  settings(host: HTMLElement) {
    this.panel = document.createElement('section')
    this.panel.className = 'save-panel'
    host.append(this.panel)
    this.fillPanel()
  }

  private fillPanel() {
    if (!this.panel) return
    this.panel.replaceChildren()
    const host = this.panel.parentElement
    const reset = host?.querySelector<HTMLButtonElement>('[data-act=reset]')
    if (reset) {
      reset.dataset.temporary = String(this.session.state === 'memory')
      reset.textContent = this.session.state === 'memory' ? '重置本次试玩' : '重置本机存档'
    }
    const title = document.createElement('strong')
    title.textContent = labels[this.session.state]
    this.panel.append(title, button('导出当前进度', () => download(JSON.stringify(this.session.save, null, 2), 'short-voyage.json')))
    if (this.session.state === 'memory') {
      const detail = document.createElement('p')
      detail.className = 'save-detail'
      detail.textContent = this.session.detail
      this.panel.append(detail)
    }
    // A pending flight may never be replaced. Import only at the title screen.
    if (host?.querySelector('[data-act=reset]') && this.app.querySelector('[data-phase=title]')) this.addImport(this.panel)
    this.addOriginals(this.panel)
  }

  private addImport(panel: HTMLElement) {
    const input = document.createElement('input')
    input.type = 'file'
    input.hidden = true
    input.accept = '.json,application/json'
    const preview = document.createElement('div')
    preview.className = 'copy-preview'
    preview.setAttribute('role', 'status')
    const picker = button('导入存档副本', () => {
      input.value = ''
      preview.replaceChildren()
      input.click()
    })
    picker.dataset.pickCopy = ''
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return
      picker.disabled = true
      try {
        const text = file.size <= COPY_LIMIT ? await file.text() : ''
        const save = decodeCopy(text)
        if (!save) {
          preview.textContent = '未导入。请选择不超过 128 KB 的原版 v1–v3 或本短篇 JSON 存档。'
          return
        }
        const msg = document.createElement('p')
        const source = JSON.parse(text)
        const handoff = this.session.state === 'memory'
          ? '只替换本次临时进度。离开前请导出。'
          : '替换短篇当前进度，替换前的进度会作为原文保留。'
        msg.textContent = (source.shortVoyage ? '本地短篇' : '原版 v' + source.version) +
          ' · ' + save.runs + ' 航次 · ' + save.dust + ' 星尘 · ' + save.cores + ' 暗核。' +
          handoff + '原游戏与所选文件保持不变。' +
          (!save.lastFlight ? '完成一次新航程后可重练。' : '')
        const confirm = button('确认导入副本', () => {
          if (!this.session.importCopy(text)) preview.textContent = '导入未完成。当前进度保留，请检查存储空间后重试。'
        })
        preview.replaceChildren(msg, confirm, button('取消', () => preview.replaceChildren()))
      } catch {
        preview.textContent = '无法读取这份文件。当前进度保留。'
      } finally { picker.disabled = false }
    }
    panel.append(picker, input, preview)
  }

  private addOriginals(host: HTMLElement) {
    this.session.preserved().forEach((raw, i) => {
      host.append(button('导出存档原文' + (i ? ' ' + (i + 1) : ''), () => download(raw, 'singularity-original-' + (i + 1) + '.json')))
    })
  }

  update() {
    const {state, detail} = this.session
    this.app.dataset.saveState = state
    this.app.inert = state === 'waiting' || state === 'recovery'
    this.notice.hidden = state === 'ready'
    this.notice.dataset.state = state
    this.notice.replaceChildren()
    if (state !== 'ready') {
      const heading = document.createElement('strong')
      heading.textContent = labels[state]
      const description = document.createElement('span')
      description.textContent = state === 'memory' ? '离开前可在设置中导出进度。' : detail
      this.notice.append(heading, description)
      if (state === 'recovery') {
        this.addOriginals(this.notice)
        if (this.session.backup) this.notice.append(button('恢复有效备份', () => this.session.restore()))
        else this.notice.append(button('保留原文并建立新档', () => this.session.restore(true)))
        this.notice.append(button('仅本次试玩', () => this.session.playInMemory()))
      }
    }
    this.fillPanel()
  }
}
