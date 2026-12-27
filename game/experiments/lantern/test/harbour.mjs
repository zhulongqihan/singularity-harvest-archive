// Run against a single offline build. Only visible controls, genuine pointer
// input and the file picker drive the game. No model imports or virtual time.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const input = process.argv[2] || process.env.LANTERN_HTML || join(root, 'release', 'index.html')
const file = /^file:/i.test(input) ? fileURLToPath(input) : resolve(input)
const url = pathToFileURL(file).href
const out = join(root, 'output/lantern/qa/harbour')
const folder = path => { mkdirSync(path, { recursive: true }); return path }
const work = mkdtempSync(join(folder(out), 'run-'))
Object.assign(process.env, { TEMP: work, TMP: work, TMPDIR: work })
const { chromium } = await import('playwright')
const defaultChrome = chromium.executablePath()
const executablePath = process.env.FERRY_CHROME || process.env.CHROME_PATH ||
  [defaultChrome.replace(/chromium-(\d+)[\\/].*$/, 'chromium_headless_shell-$1/chrome-headless-shell-win64/chrome-headless-shell.exe'),
    defaultChrome].find(p => existsSync(p))
const env = { ...process.env }
for (const key of ['HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'XDG_CACHE_HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME']) {
  env[key] = folder(join(work, key))
}

const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex')
const key = 'singularity:lantern:harbours:1'
const report = { file, sha256: sha(file), viewport: { width: 1120, height: 630 },
  nights: [], previews: [], downloads: [], rejected: [], shots: [], writes: [], requests: [], errors: [] }
let context, page
const el = selector => page.locator(selector)
const button = id => el('[data-a="' + id + '"]:visible')
const click = id => button(id).click()
const text = selector => el(selector).innerText()
const expectText = async (selector, expected) => assert.equal(await text(selector), expected, selector)
const escape = () => page.keyboard.press('Escape')
const shot = async name => {
  await page.screenshot({ path: join(out, name + '.png') })
  report.shots.push(name + '.png')
}
async function open() {
  context = await chromium.launchPersistentContext(join(work, 'profile'), {
    executablePath, env, headless: true, offline: true, viewport: report.viewport,
    acceptDownloads: true, downloadsPath: folder(join(work, 'downloads')),
    args: ['--disable-crash-reporter', '--disable-breakpad', '--disable-component-update',
      '--disk-cache-dir=' + join(work, 'cache')]
  })
  report.browser = context.browser().version()
  context.on('request', req => {
    const src = req.url()
    if (src !== url && !/^(blob|data):/.test(src)) report.requests.push(src.slice(0, 250))
  })
  page = context.pages()[0] || await context.newPage()
  page.setDefaultTimeout(9000)
  page.on('websocket', ws => report.requests.push(ws.url()))
  page.on('pageerror', error => report.errors.push(error.message))
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text()) })
  const session = await context.newCDPSession(page)
  await session.send('DOMStorage.enable')
  for (const event of ['ItemAdded', 'ItemUpdated', 'ItemRemoved', 'ItemsCleared']) {
    session.on('DOMStorage.domStorage' + event, e => {
      if (e.storageId.isLocalStorage) report.writes.push({ event, key: e.key })
    })
  }
  await page.goto(url)
  await button('start').waitFor()
}
async function state() {
  const raw = await page.evaluate(k => localStorage.getItem(k), key)
  return { book: JSON.parse(raw), raw, writes: report.writes.length }
}
async function unchanged(before, label) {
  const after = await state()
  assert.equal(after.raw, before.raw, label)
  assert.equal(after.writes, before.writes, label + '（临时写入）')
}
async function download(id, name, path) {
  const pending = page.waitForEvent('download')
  await click(id)
  const d = await pending
  assert.equal(d.suggestedFilename(), name)
  const target = join(out, path)
  await d.saveAs(target)
  report.downloads.push({ name, path, sha256: sha(target) })
  return target
}
async function sail(port, [x, y], stops, { natural = false, trial = false } = {}) {
  const before = await state()
  await expectText('#timer', '20.0')
  assert.match(await text('#hud .who'), new RegExp(port))
  const b = await el('#game').boundingBox()
  await page.mouse.move(b.x + b.width * x / 1120, b.y + b.height * y / 630)
  const started = performance.now()
  await page.mouse.down()
  await page.waitForFunction(route => Number(document.querySelector('#timer').textContent) <= 19.6 &&
    document.querySelector('#tip').textContent === route, stops.join(' → '))
  const mass = Number((await text('#matter')).match(/\d+/)?.[0])
  assert.ok(mass >= 2)
  await page.mouse.up()
  await el('#wrap:enabled').waitFor()
  await expectText('#sails', '余 2 趟')
  await expectText('#matter', '到 ' + stops.length + ' 站')
  const item = { port, x, y, mass, stops, natural, trial }
  report.nights.push(item)
  if (natural) {
    await shot('river-sailing')
    // Observe only the idle stretch after the first arrival, without taking
    // screenshots or polling from Node while the 20-second clock runs out.
    item.frames = await page.evaluate(() => new Promise((done, fail) => {
      const times = [], start = performance.now()
      const tick = t => {
        times.push(t)
        if (t - start > 60000) return fail(new Error('自由航行没有自然收班'))
        if (!document.querySelector('#crossing').hidden) return requestAnimationFrame(tick)
        const dt = times.slice(1).map((v, i) => v - times[i]).sort((a, b) => a - b)
        const span = times.at(-1) - times[0]
        done({ count: dt.length, ms: Math.round(span), fps: +(dt.length * 1000 / span).toFixed(1),
          p95Ms: +dt[Math.floor(dt.length * .95)].toFixed(1) })
      }
      requestAnimationFrame(tick)
    }))
    item.elapsedMs = Math.round(performance.now() - started)
    assert.ok(item.elapsedMs >= 20000, '不到 20 秒就收班')
    assert.equal(await el('#timer').textContent(), '0.0')
  } else await click('wrap')
  await button('install').waitFor()
  await expectText('#time-word', trial ? '试排班' : '今晚排班')
  assert.deepEqual((await el('#pencil .stopname').allTextContents()).slice(1), stops)
  await unchanged(before, '排班前不应写入')
  console.log(port, stops.join(' → '), natural ? item.elapsedMs + ' ms' : trial ? '试开' : '提前收班')
}
async function preview(name, incoming = false) {
  const before = await state()
  const label = await text('#time-word')
  const peek = button('peek')
  await peek.hover()
  await page.mouse.down()
  await expectText('#time-word', incoming ? '现有班次' : '明早预演')
  assert.equal(await peek.getAttribute('aria-pressed'), 'true')
  await page.waitForTimeout(800)
  await shot(name)
  await unchanged(before, '按住预演')
  await page.mouse.up()
  await expectText('#time-word', label)
  assert.equal(await peek.getAttribute('aria-pressed'), 'false')
  await unchanged(before, '松开预演')
  report.previews.push(name)
}
async function install(port, night, routes) {
  await click('install')
  await el('#saved-lines').waitFor()
  await expectText('#time-word', '早班')
  const { book } = await state()
  assert.equal(book.active, port)
  assert.equal(book[port].now.night, night)
  assert.deepEqual(book[port].now.lines.map(l => [l.origin, ...l.ids]), routes)
  return book[port].now
}
async function choosePort(port, label) {
  await click('ports')
  await click('port.' + port)
  await expectText('#location', label)
  assert.equal((await state()).book.active, port)
}

async function river() {
  assert.equal((await state()).raw, null, '新浏览器已有班次')
  await expectText('#location', '临江')
  await click('start')
  await sail('临江', [290, 339], ['澡堂', '菜场'], { natural: true })
  await expectText('#beat em', '没船 → 直达')
  await preview('river-first-preview')
  const first = await install('river', 1, [[0, 1, 2]])
  await click('people')
  assert.equal(await el('#dialog [data-a^="guest."]').count(), 6)
  await click('guest.1')
  await expectText('#guest', '周师傅')
  await expectText('#beat em', '直达')
  await el('#beat-label').filter({ hasText: '已到菜场' }).waitFor()
  assert.match(await text('#saying'), /搭两根葱/)
  await shot('river-arrival')
  await click('ending')
  await expectText('#ending h2', '天亮了')
  assert.match(await text('#ending .credits p'), /周师傅买到了葱/)
  assert.deepEqual((await state()).book.river.now, { ...first, closed: true })
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#ending .credits')).opacity === '1')
  await shot('river-ending')
  const png = await download('print', '末班渡-临江-早班票根.png', 'ticket.png')
  const bytes = readFileSync(png)
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  report.ticket = await page.evaluate(async data => {
    const blob = new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: 'image/png' })
    const picture = await createImageBitmap(blob)
    const canvas = new OffscreenCanvas(100, 100)
    const ctx = canvas.getContext('2d')
    ctx.drawImage(picture, 0, 0, 100, 100)
    const pixels = ctx.getImageData(0, 0, 100, 100).data
    return { size: [picture.width, picture.height], colors: new Set(new Uint32Array(pixels.buffer)).size }
  }, bytes.toString('base64'))
  assert.deepEqual(report.ticket.size, [1560, 1790])
  assert.ok(report.ticket.colors > 100, '票根画面为空')
  const closed = await state()
  await context.close()
  await open()
  await unchanged(closed, '关闭浏览器再打开')
  await click('morning')
  await expectText('#saved-lines', '厂门 · 澡堂 · 菜场')
  report.browserRestart = true
  await click('backPort')
  await click('settings')
  await click('backup')
  const ticket = await download('export', '末班渡-临江-第1夜.json', 'river.json')
  assert.deepEqual(JSON.parse(readFileSync(ticket, 'utf8')), {
    format: 'last-ferry-route', version: 1, port: 'river', map: 'bridge1', voyage: closed.book.river.now
  })
  await escape()
  await unchanged(closed, '下载航图')

  await click('start')
  await sail('临江', [348, 145], ['夜校'])
  const second = await install('river', 2, [[0, 1, 2], [0, 4]])
  assert.equal(second.closed, false)
  assert.deepEqual(second.lines[0], first.lines[0])
  await click('startAt')
  await click('setHome.4')
  await click('start')
  assert.equal(await button('origin').innerText(), '夜校')
  await sail('临江', [379, 330], ['澡堂'])
  const full = await state()
  report.retire = []
  for (const [slot, guest, change] of [[0, 1, '直达 → 没船'], [1, 4, '直达 → 在澡堂换船']]) {
    await click('slot.' + slot)
    assert.equal(await button('slot.' + slot).getAttribute('aria-pressed'), 'true')
    await click('compare')
    const entry = await button('guest.' + guest).innerText()
    assert.ok(entry.includes(change), entry)
    report.retire.push({ slot, entry })
    await click('guest.' + guest)
    await expectText('#beat em', change)
    await preview('retire-' + slot)
  }
  await unchanged(full, '切换停班选项')
  const third = await install('river', 3, [[0, 1, 2], [4, 1]])
  assert.deepEqual((await state()).book.river.prev, full.book.river.now)
  assert.deepEqual(third.lines[0], first.lines[0])
  await expectText('#guest', '老师')
  await expectText('#beat em', '在澡堂换船')
  await click('replay')
  await el('#beat-label').filter({ hasText: '澡堂换船' }).waitFor()
  await shot('river-transfer')
  await el('#beat-label').filter({ hasText: '已到厂门' }).waitFor()
  await expectText('#saying', '黑板搬到了车间门口。')
  await click('backPort')
  return ticket
}

async function snow() {
  const river = (await state()).book.river
  await choosePort('snow', '雪港')
  assert.equal((await state()).book.snow.now.lines.length, 0)
  await click('start')
  await sail('雪港', [339, 195], ['澡堂', '菜场'])
  await preview('snow-preview')
  const snow = await install('snow', 1, [[0, 1, 2]])
  assert.notDeepEqual(snow.lines[0].points, river.now.lines[0].points)
  assert.deepEqual((await state()).book.river, river)
  // Use a different pilot from the prologue so a stale cover cannot pass.
  await click('backPort')
  await click('swap')
  await expectText('#ferryman strong', '云姨')
  const stored = await state()
  assert.equal(stored.book.snow.now.role, 1)
  await page.reload()
  await button('start').waitFor()
  await expectText('#location', '雪港')
  await expectText('#ferryman strong', '云姨')
  await click('start')
  const who = await text('#hud .who')
  assert.match(who, /云姨/)
  assert.match(who, /雪港/)
  report.restoredCover = { port: '雪港', pilot: '云姨', boarding: who }
  await click('home')
  await click('morning')
  await expectText('.city-name', '雪港')
  await unchanged(stored, '刷新雪港早班')
  await click('backPort')
  await choosePort('river', '临江')
  await click('morning')
  await expectText('.city-name', '临江')
  assert.deepEqual((await state()).book.river, river)
  assert.deepEqual((await state()).book.snow, stored.book.snow)
  report.portsIndependent = true
  await click('backPort')
}

async function archive() {
  const frozen = await state()
  await click('archive')
  await click('sample.0')
  await expectText('#time-word', '旧船票')
  await expectText('.city-name', '雪港')
  await preview('archive-before', true)
  await click('demo.0')
  await el('.lesson-end').waitFor({ timeout: 20000 })
  await expectText('.lesson-line.pilot-0 span', '厂门—澡堂—菜场—灯塔')
  await click('swap')
  await el('.lesson-end').waitFor({ timeout: 20000 })
  await expectText('.lesson-hat b', '同一笔，两条船')
  await expectText('.lesson-line.pilot-0 span', '厂门—澡堂—菜场—灯塔')
  await expectText('.lesson-line.pilot-1 span', '撞浅滩了，换个角度')
  await shot('same-stroke')
  report.sameStroke = await el('.lesson-line').allInnerTexts()
  await click('practice')
  await click('swap')
  assert.match(await text('#hud .who'), /陆师傅/)
  await sail('雪港', [339, 195], ['澡堂', '菜场'], { trial: true })
  const path = await download('install', '试开的船票-雪港.json', 'trial.json')
  const trial = JSON.parse(readFileSync(path, 'utf8'))
  assert.equal(trial.port, 'snow')
  assert.deepEqual(trial.voyage.lines[0].ids, [1, 2])
  await click('againTrial')
  await click('ticketBack')
  await click('backPort')
  await escape()
  await unchanged(frozen, '查旧票、换人示范、试开、下载不得改动两河')
}

async function restore(ticket) {
  const before = await state()
  const data = JSON.parse(readFileSync(ticket, 'utf8'))
  const voyage = data.voyage
  const invalid = [
    ['truncated', '{"format":'],
    ['foreign', { format: 'another-game' }],
    ['version', { ...data, version: 2 }],
    ['map', { ...data, map: 'ice1' }],
    ['home', { ...data, voyage: { ...voyage, home: 5 } }],
    ['track', { ...data, voyage: { ...voyage, lines: [{ ...voyage.lines[0], ids: [1, 1] }] } }],
    ['oversized', 'x'.repeat(1024 * 1024 + 1)]
  ]
  const pick = async source => {
    const pending = page.waitForEvent('filechooser')
    await click('chooseFile')
    await (await pending).setFiles(source)
  }
  await click('settings')
  await click('backup')
  for (const [name, value] of invalid) {
    await pick({ name: name + '.json', mimeType: 'application/json',
      buffer: Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)) })
    await el('#sheet-title').filter({ hasText: '没能读入' }).waitFor()
    assert.match(await text('#dialog'), /班次没有改变/)
    await unchanged(before, '误读 ' + name)
    report.rejected.push(name)
    // Require a new rejection for every file, never the previous error panel.
    await escape()
    await click('settings')
    await click('backup')
  }
  await pick(ticket)
  await button('install').waitFor()
  await preview('import-before', true)
  await unchanged(before, '导入未确认')
  const now = await install('river', 1, [[0, 1, 2]])
  assert.deepEqual(now, voyage)
  const after = await state()
  assert.deepEqual(after.book.river.prev, before.book.river.now)
  assert.deepEqual(after.book.snow, before.book.snow)
  await page.reload()
  await click('morning')
  await unchanged(after, '导入后刷新')
  await click('undo')
  const undone = await state()
  assert.deepEqual(undone.book.river.now, before.book.river.now)
  assert.equal(undone.book.river.prev, null)
  assert.deepEqual(undone.book.snow, before.book.snow)
  assert.equal(await button('undo').count(), 0)
  await page.reload()
  await click('morning')
  await unchanged(undone, '撤回后刷新')
  await shot('restored')
  report.restore = { from: before.book.river.now.night, imported: now.night, undone: undone.book.river.now.night }
}

try {
  await open()
  const ticket = await river()
  await snow()
  await archive()
  await restore(ticket)
  assert.equal(sha(file), report.sha256, '测试期间文件发生改变，请重新运行')
  assert.deepEqual([...new Set(report.writes.map(w => w.key))], [key])
  assert.deepEqual(report.requests, [])
  assert.deepEqual(report.errors, [])
  report.passed = true
  console.log('PASS', report.sha256, join(out, 'report.json'))
} catch (error) {
  report.passed = false
  report.failure = error.stack
  if (page && !page.isClosed()) {
    report.screen = await text('body').catch(() => '')
    await shot('failure').catch(() => {})
  }
  throw error
} finally {
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n')
  await context?.close()
  // Only this run's temporary profile and caches belong to the runner.
  const owned = realpathSync.native(work)
  assert.equal(dirname(owned), realpathSync.native(out))
  assert.ok(owned.startsWith(join(realpathSync.native(out), 'run-')))
  rmSync(owned, { recursive: true, force: true, maxRetries: 3 })
}
