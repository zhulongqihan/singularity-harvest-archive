// Exercise the shipped, offline HTML in clean browser contexts. The only seeded
// data are inert sentinels under legacy keys. No game states or clocks are injected.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../../..')
const qa = join(root, 'output', 'lantern', 'qa')
const html = process.env.LANTERN_HTML || process.argv[2] || join(root, 'release', 'index.html')
const file = /^file:/i.test(html) ? fileURLToPath(html) : resolve(html)
const url = pathToFileURL(file).href
const out = join(qa, 'voyage')
mkdirSync(out, { recursive: true })
Object.assign(process.env, { TEMP: qa, TMP: qa, TMPDIR: qa })
const executablePath = process.env.FERRY_CHROME || process.env.CHROME_PATH ||
  [chromium.executablePath().replace(/chromium-(\d+)[\\/].*$/, 'chromium_headless_shell-$1/chrome-headless-shell-win64/chrome-headless-shell.exe'),
    chromium.executablePath()].find(p => existsSync(p))
const crossings = 'singularity:lantern:crossings:1'
const harbours = 'singularity:lantern:harbours:1'
const old = Object.fromEntries([
  'singularity-harvest:v1', 'singularity:last-ferry:harbours:1',
  'singularity-harvest:route-trial:v1', 'singularity:market-v2:prototype-v2:1',
].map((key, i) => [key, JSON.stringify({ sentinel: i + 1 })]))

// Use the artist's guides only as pointer coordinates. Expected outcomes below
// are deliberately fixed, never calculated by the game or read from its preview.
const bundle = await build({ entryPoints: [join(here, '../sailing.mjs')], write: false,
  bundle: true, format: 'esm', platform: 'node', target: 'node20' })
const { guides, scene } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const paths = runs => guides(scene(runs))
const report = { file, sha256: createHash('sha256').update(readFileSync(file)).digest('hex'),
  browser: '', contexts: [], errors: [], requests: [] }
const browser = await chromium.launch({ executablePath, headless: true, downloadsPath: qa,
  args: ['--disk-cache-dir=' + join(qa, 'cache'), '--disable-crash-reporter', '--disable-breakpad'] })
report.browser = browser.version()
let sameStroke

async function voyage(route, role, mobile = false) {
  const name = mobile ? 'touch' : route + (role ? '-yun' : '-lu')
  const result = { name, layouts: [], nights: [], writes: [], shots: [] }
  report.contexts.push(result)
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 }
  const ctx = await browser.newContext({ viewport, offline: true, hasTouch: mobile,
    isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1 })
  const page = await ctx.newPage()
  page.setDefaultTimeout(7500)
  page.on('pageerror', e => report.errors.push([name, e.message]))
  page.on('console', m => { if (m.type() === 'error') report.errors.push([name, m.text()]) })
  page.on('request', r => {
    if (r.url() !== url && !/^(data|blob):/.test(r.url())) report.requests.push([name, r.url().slice(0, 200)])
  })
  await page.addInitScript(legacy => {
    if (location.protocol !== 'file:' || sessionStorage.getItem('qa-initialized')) return
    for (const [k, v] of Object.entries(legacy)) localStorage.setItem(k, v)
    sessionStorage.setItem('qa-initialized', '1')
  }, old)
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('DOMStorage.enable')
  for (const type of ['ItemAdded', 'ItemUpdated', 'ItemRemoved', 'ItemsCleared']) {
    cdp.on('DOMStorage.domStorage' + type, e => {
      if (!e.storageId.isLocalStorage) return
      if (type === 'ItemAdded' && e.newValue === old[e.key] && !result.writes.some(w => w.key === e.key)) {
        result.writes.push({ key: e.key, type: 'fixture' })
      } else result.writes.push({ key: e.key, type })
    })
  }
  const q = selector => page.locator(selector)
  const action = id => '[data-a="' + id + '"]:visible'
  const press = selector => mobile ? q(selector).tap() : q(selector).click()
  const phase = (night, state) => q('#passage[data-night="' + night + '"][data-phase="' + state + '"]').waitFor()
  const frame = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  async function snap(tag) {
    const path = name + '-' + tag + '.png'
    await page.screenshot({ path: join(out, path) })
    result.shots.push(path)
  }
  async function state() {
    const data = await page.evaluate(([a, b, keys]) => ({
      screen: { ...document.querySelector('#passage')?.dataset },
      text: document.querySelector('#prediction')?.innerText?.trim(),
      old: Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)])),
      raw: [localStorage.getItem(a), localStorage.getItem(b)]
    }), [crossings, harbours, Object.keys(old)])
    assert.deepEqual(data.old, old, '旧档字节改变')
    assert.deepEqual(result.writes.filter(w => w.type !== 'fixture' && ![crossings, harbours].includes(w.key)), [], '写入了其他存档')
    return { ...data, saved: JSON.parse(data.raw[0]), book: JSON.parse(data.raw[1]), count: result.writes.length }
  }
  const unchanged = (before, after, reason) => {
    assert.deepEqual(after.raw, before.raw, reason)
    assert.equal(after.count, before.count, reason + '（曾短暂写档）')
  }
  async function layout(tag) {
    await frame()
    const info = await page.evaluate(() => {
      const visible = [...document.querySelectorAll('button, #channel, #game, #prediction')].filter(e => e.getClientRects().length)
      const bad = []
      for (const el of visible) {
        const b = el.getBoundingClientRect()
        const key = el.id || el.dataset.a || el.textContent
        if (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) bad.push([key, '出界', b.toJSON()])
        if (el.matches('button:enabled') && !el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))) bad.push([key, '被遮挡'])
      }
      return { size: [innerWidth, innerHeight, devicePixelRatio], bad }
    })
    result.layouts.push({ tag, ...info })
    await snap(tag)
    assert.deepEqual(info.bad, [], tag + ' 布局异常')
  }
  const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', {
    type: 'touch' + type, touchPoints: points.map(([x, y], i) => ({ x, y, id: 11 + i, force: .65, radiusX: 2, radiusY: 2 }))
  })
  async function toScreen(points) {
    const b = await q('#channel').boundingBox()
    assert.ok(b && b.width && b.height, '航道不可见')
    return points.map(({ x, y }) => b.width < b.height
      ? [b.x + b.width * (1 - y / 630), b.y + b.height * x / 1120]
      : [b.x + b.width * x / 1120, b.y + b.height * y / 630])
  }
  async function hold(points) {
    const [start, ...rest] = await toScreen(points)
    if (mobile) {
      await touch('Start', start)
      for (const p of rest) await touch('Move', p)
    } else {
      await page.mouse.move(...start)
      await page.mouse.down()
      for (const p of rest) await page.mouse.move(...p, { steps: 4 })
    }
    await frame()
  }
  const release = () => mobile ? touch('End') : page.mouse.up()
  async function enter() {
    await press(action('prologue'))
    await q('#channel').waitFor()
    await frame()
  }
  async function resume(night, expected) {
    const prior = await state()
    await page.reload()
    await enter()
    await phase(night, expected)
    unchanged(prior, await state(), '刷新恢复写档')
  }
  async function reject(night, points, label) {
    const before = await state()
    await hold(points)
    await release()
    await frame()
    const after = await state()
    assert.ok(['miss', 'ready'].includes(after.screen.phase), label + ' 竟然开船了')
    unchanged(before, after, label)
    result[label] = { phase: after.screen.phase, text: after.text }
    if (night === 2) await snap(label)
  }
  async function touchChecks(points) {
    const before = await state()
    await hold(points)
    await phase(1, 'draw')
    await touch('Cancel')
    await frame()
    const canceled = await state()
    assert.ok(['ready', 'miss'].includes(canceled.screen.phase), '取消触摸后仍在航行或拖动')
    unchanged(before, canceled, '取消触摸')
    const [first, ...rest] = await toScreen(points)
    await touch('Start', first)
    await touch('Start', first, rest[0])
    for (const p of rest.slice(1)) await touch('Move', first, p)
    await touch('End')
    await frame()
    const multi = await state()
    assert.ok(['ready', 'miss'].includes(multi.screen.phase), '副手指替主手指完成了航行')
    unchanged(before, multi, '多指误触')
    result.touch = { cancel: canceled.screen.phase, secondFinger: multi.screen.phase }
  }
  const control = name === 'stable-lu'
  const expected = (night, pilot = role) => {
    if (night === 1) return { role: 0, route: 'direct', dest: 3, hits: 2 }
    if (night === 2) return { role: 1, route, dest: 3, hits: route === 'stable' ? 2 : 3 }
    return { role: pilot, route: pilot ? 'bend' : 'direct', dest: pilot ? 5 : 3,
      hits: (route === 'stable' ? 3 : 2) + pilot }
  }
  const details = screen => ({ role: Number(screen.role), route: screen.route, dest: Number(screen.dest), hits: Number(screen.hits) })
  async function sail(night, stroke) {
    const target = expected(night)
    assert.equal(await q('#switch-pilot').isVisible(), night === 3, '换人入口显示时机')
    if (night === 3 && Number((await state()).screen.role) !== role) await press('#switch-pilot')
    const prior = await state()
    await hold(stroke)
    const held = await state()
    assert.equal(held.screen.phase, 'draw')
    assert.ok(held.text && held.text !== prior.text, '没有实时更新的预演文字')
    assert.deepEqual(details(held.screen), target, '预演结果')
    unchanged(prior, held, '拖动预演')
    if (night === 3 && control) {
      await page.keyboard.press('KeyQ')
      await frame()
      const switched = await state()
      assert.equal(switched.screen.phase, 'draw')
      assert.deepEqual(details(switched.screen), expected(3, 1), '按住时换人')
      assert.notEqual(switched.text, held.text)
      unchanged(prior, switched, '按住时换人')
      await snap('3-held-yun')
      await page.keyboard.press('KeyQ')
      await frame()
      const back = await state()
      assert.deepEqual(details(back.screen), target)
      unchanged(prior, back, '按住时换回')
      result.switchHeld = [held.text, switched.text, back.text]
    }
    if (night === 3 || control || mobile || name === 'adventure-yun') await snap(night + '-held')
    await release()
    await phase(night, 'sail')
    await phase(night, 'dawn')
    const dawn = await state()
    assert.deepEqual(details(dawn.screen), target, '真实抵达结果')
    assert.equal(dawn.saved.v, 1)
    assert.equal(dawn.saved.dawn, true)
    assert.equal(dawn.saved.runs.length, night)
    const run = dawn.saved.runs.at(-1)
    assert.deepEqual({ role: run.role, route: run.route, dest: run.dest, hits: run.hits.length }, target, '保存结果')
    assert.equal(run.line.ids.at(-1), target.dest)
    assert.ok(run.points.length >= 2)
    assert.equal(dawn.raw[1], prior.raw[1], '未交接就改写完整河流')
    result.nights.push({ night, prediction: held.text, ...target, stops: run.line.ids, hitIds: run.hits, stroke: run.points })
    if (control || mobile || night === 3) await layout(night + '-dawn')
    if (control && [1, 3].includes(night)) {
      await press('#review')
      await phase(night, 'sail')
      unchanged(dawn, await state(), '回看过程中写档')
      await phase(night, 'dawn')
      unchanged(dawn, await state(), '回看结束写档')
      await resume(night, 'dawn')
    }
    return dawn.saved.runs
  }
  async function fourth(runs) {
    await press('#advance')
    await q('#crossing #game').waitFor()
    await q(action('pause')).waitFor()
    const entry = await state()
    assert.equal(entry.saved.finished, true)
    assert.equal(entry.book.active, 'river')
    const now = entry.book.river.now
    assert.equal(now.night, 3)
    assert.deepEqual(now.lines, runs.slice(1).map(run => run.line), '第四晚没有继承二、三晚的实际航线')
    result.handoff = { night: now.night, active: entry.book.active, lines: now.lines.map(l => l.ids) }
    if (control || mobile || name === 'adventure-yun') await layout('4-ready')
    await page.reload()
    await press(action('start'))
    await q('#crossing #game').waitFor()
    const resumed = await state()
    assert.deepEqual(resumed.book.river, entry.book.river, '第四晚刷新丢线')
    if (!control) return
    await page.keyboard.down('Space')
    await page.waitForFunction(() => /澡堂|菜场|灯塔/.test(document.querySelector('#tip')?.innerText || ''), null, { timeout: 4500 })
    await page.keyboard.up('Space')
    await q('#wrap:enabled').waitFor()
    await press('#wrap')
    await q('#peek').waitFor()
    const before = await state()
    await page.keyboard.down('Space')
    await page.waitForFunction(() => document.querySelector('#time-word')?.innerText === '明早预演')
    await snap('4-preview')
    await page.keyboard.up('Space')
    await page.waitForFunction(() => document.querySelector('#time-word')?.innerText === '今晚排班')
    unchanged(before, await state(), '第四晚排班预演')
    await press(action('slot.0'))
    await press(action('install'))
    await q('#saved-lines').waitFor()
    const installed = await state()
    assert.equal(installed.book.river.now.night, 4)
    assert.equal(installed.book.river.now.lines.length, 2)
    assert.deepEqual(installed.book.river.prev.lines, now.lines)
    await snap('4-installed')
    await page.reload()
    await press(action('morning'))
    await q('#saved-lines').waitFor()
    assert.deepEqual((await state()).book.river, installed.book.river)
    await press(action('undo'))
    assert.deepEqual((await state()).book.river.now.lines, now.lines)
    result.fourth = { installed: installed.book.river.now.lines.map(l => l.ids), reloaded: true, undone: true }
  }
  try {
    await page.goto(url)
    await q(action('prologue')).waitFor()
    assert.deepEqual((await state()).raw, [null, null], '初始上下文意外存在进度')
    if (mobile || control) await layout('home')
    await enter()
    await phase(1, 'ready')
    const first = paths([]).stable
    if (mobile || control) await layout('1-ready')
    if (mobile) {
      await touchChecks(first)
      for (const [width, height] of [[320, 568], [568, 320], [390, 844]]) {
        await page.setViewportSize({ width, height })
        await layout('1-' + width)
      }
    }
    if (control) {
      await reject(1, first.slice(0, 2), 'early-release')
      await hold(first)
      await phase(1, 'draw')
      await resume(1, 'ready')
      await page.mouse.up()
    }
    let runs = await sail(1, first)
    await press('#advance')
    await phase(2, 'ready')
    if (control) await resume(2, 'ready')
    const second = paths(runs)[route]
    if (mobile) {
      await page.setViewportSize({ width: 844, height: 390 })
      await layout('2-landscape')
    }
    if (control || mobile) {
      await reject(2, second.slice(-1), 'tap-target')
      await reject(2, [second[0], { x: 280, y: 482 }, { x: 727, y: 495 }, second.at(-1)], 'miss-stars')
    }
    runs = await sail(2, second)
    if (name === 'adventure-lu') {
      await press('#redo')
      await phase(2, 'ready')
      const retry = await sail(2, second)
      assert.deepEqual(retry, runs, '重画同一夜后重复累计航迹')
      runs = retry
    }
    await press('#advance')
    await phase(3, 'ready')
    if (route === 'stable') sameStroke ??= paths(runs).adventure
    assert.ok(sameStroke, '需要先完成稳定线作为同笔对照')
    if (mobile) {
      await page.setViewportSize({ width: 390, height: 844 })
      await layout('3-portrait')
    }
    if (control || name === 'adventure-yun') await layout('3-ready')
    runs = await sail(3, sameStroke)
    await fourth(runs)
    result.ok = true
    console.log(name, 'PASS', JSON.stringify(result.handoff))
  } catch (error) {
    result.ok = false
    result.error = String(error.stack || error).replace(/data:text\/javascript;base64,[\w+/=]+/g, '<guides>')
    result.screen = await page.evaluate(() => ({ view: document.body.innerText.slice(0, 750),
      data: { ...document.querySelector('#passage')?.dataset } })).catch(() => null)
    await snap('failure').catch(() => {})
    console.error(name, result.error.slice(0, 750), result.screen)
  } finally {
    await ctx.close()
  }
}

try {
  for (const route of ['stable', 'adventure']) {
    for (const role of [0, 1]) await voyage(route, role)
  }
  await voyage('adventure', 1, true)
  const desktop = report.contexts.slice(0, 4).map(c => c.nights.find(n => n.night === 3))
  assert.ok(desktop.every(Boolean), '不完整的第三晚对照')
  for (const run of desktop.slice(1)) assert.deepEqual(run.stroke, desktop[0].stroke, '四格对照的手势必须完全一致')
  report.sameStroke = desktop.map(({ role, dest, hits }) => ({ role, dest, hits }))
  assert.deepEqual(report.requests, [], '单文件仍尝试加载外部资源')
  assert.deepEqual(report.errors, [], '浏览器报错')
  assert.ok(report.contexts.every(c => c.ok), '至少一个验收场景失败')
  report.ok = true
} finally {
  await browser.close()
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2))
}
