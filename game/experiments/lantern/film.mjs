// node experiments/lantern/film.mjs probe [index.html]
// node experiments/lantern/film.mjs render [index.html]
// No bundled game code is imported. The film uses just the standalone page,
// ordinary mouse/keyboard input and a shared clock for frame and sound capture.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const mode = process.argv[2] || 'probe'
assert.ok(['probe', 'render'].includes(mode))
const input = process.argv[3] || process.env.LANTERN_HTML ||
  join(root, mode === 'probe' ? 'output/lantern/candidate/index.html' : 'release/index.html')
const file = /^file:/i.test(input) ? fileURLToPath(input) : resolve(input)
const hash = () => createHash('sha256').update(readFileSync(file)).digest('hex')
const sha = hash(), url = pathToFileURL(file).href
const dir = path => { mkdirSync(path, {recursive: true}); return path }
const work = dir(join(root, 'output/lantern/film', mode))
const configured = process.env.FERRY_CHROME || process.env.CHROME_PATH ||
  join(process.env.LOCALAPPDATA || '', 'ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-win64/chrome-headless-shell.exe')
for (const k of ['HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'TEMP', 'TMP', 'TMPDIR',
  'XDG_CACHE_HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME']) {
  process.env[k] = dir(join(work, /^TMP|^TEMP/.test(k) ? 'tmp' : k))
}
process.env.PYTHONDONTWRITEBYTECODE = '1'
const {chromium} = await import('playwright')
const width = 1280, height = 720, fps = 30, rate = 48000
const rendering = mode === 'render'
const bookKey = 'singularity:lantern:harbours:1'
const tripKey = 'singularity:lantern:crossings:1'
const report = { mode, file, htmlSha256: sha, width, height, fps, rafHz: fps * 2, rate,
  cue: [], choices: [], samples: [], errors: [], requests: [], frames: 0 }

// Virtualise only presentation timing. Game-owned RAF callbacks still consume
// every frame. Route generation, state transitions and saved data are untouched.
function clock({fps, rate}) {
  let now = 0, seq = 0, audio
  const frames = new Map(), alarms = new Map(), starts = new WeakMap()
  window.requestAnimationFrame = fn => { frames.set(++seq, fn); return seq }
  window.cancelAnimationFrame = id => frames.delete(id)
  const later = window.setTimeout.bind(window), cancel = window.clearTimeout.bind(window)
  window.setTimeout = (cb, ms, ...args) => {
    if (typeof cb !== 'function' || !(ms >= 1000 && ms <= 5000)) return later(cb, ms, ...args)
    alarms.set(-(++seq), {at: now + ms / 1000, cb, args})
    return -seq
  }
  window.clearTimeout = id => alarms.delete(id) || cancel(id)
  class AudioCapture extends OfflineAudioContext {
    constructor() { super(1, rate * 80, rate); audio = this }
    get currentTime() { return now }
    get state() { return 'running' }
    createOscillator() {
      const osc = super.createOscillator()
      const start = osc.start.bind(osc)
      osc.start = (t = now) => start(t)
      return osc
    }
  }
  window.AudioContext = AudioCapture
  window.recordAudio = async n => {
    if (!audio) throw new Error('The game did not initialise Web Audio')
    const buffer = await audio.startRendering()
    const bytes = new Uint8Array(buffer.getChannelData(0).buffer, 0, n * 4)
    const out = []
    for (let i = 0; i < bytes.length; i += 12288) {
      out.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 12288))))
    }
    return out.join('')
  }
  window.recordFrames = ([from, count]) => {
    // Draw on both 60 Hz display ticks, capture the second at 30 fps.
    for (let i = 2 * from; i < 2 * (from + count); i++) {
      now = i / (fps * 2)
      const callbacks = Array.from(frames.values())
      frames.clear()
      for (const fn of callbacks) fn(1000 + now * 1000)
      for (const [id, task] of alarms) if (task.at <= now) {
        alarms.delete(id)
        task.cb(...task.args)
      }
      for (const animation of document.getAnimations()) {
        if (!starts.has(animation)) { animation.pause(); starts.set(animation, now) }
        animation.currentTime = (now - starts.get(animation)) * 1000
      }
    }
    now = (from + count) / fps
  }
}

const browser = await chromium.launch({ executablePath: existsSync(configured) ? configured : undefined,
  headless: true, downloadsPath: dir(join(work, 'downloads')),
  args: ['--disable-crash-reporter', '--disable-breakpad', '--disable-component-update',
    '--disk-cache-dir=' + join(work, 'cache')] })
const context = await browser.newContext({viewport: {width, height}, offline: true, locale: 'zh-CN'})
const page = await context.newPage()
page.setDefaultTimeout(8000)
page.on('pageerror', e => report.errors.push(e.message))
page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text()) })
page.on('request', req => {
  if (req.url() !== url && !/^(blob|data):/.test(req.url())) report.requests.push(req.url().slice(0, 200))
})
const cdp = await context.newCDPSession(page)
const text = selector => page.locator(selector).innerText()
const saved = key => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key)
const book = () => saved(bookKey)
const button = id => page.locator('[data-a="' + id + '"]:visible')
const label = s => s.replace(/\s+/g, '')
let frame = 0, encoder, closed, lastFrame
function mark(name) {
  report.cue.push({frame, seconds: +(frame / fps).toFixed(3), name})
  console.log(frame, name)
}
async function capture() {
  const {data} = await cdp.send('Page.captureScreenshot', {format: 'png', fromSurface: true,
    captureBeyondViewport: false, optimizeForSpeed: true})
  return Buffer.from(data, 'base64')
}
async function sample(name) {
  const image = rendering ? lastFrame : await capture()
  writeFileSync(join(work, name + '.png'), image)
  report.samples.push({ name, frame: frame - 1, sha256: createHash('sha256').update(image).digest('hex') })
}
async function cut(count) {
  assert.ok(Number.isInteger(count) && count >= 0)
  while (count > 0) {
    const n = rendering ? 1 : count
    await page.evaluate(pair => window.recordFrames(pair), [frame, n])
    if (rendering) {
      lastFrame = await capture()
      const header = Buffer.alloc(4)
      header.writeUInt32LE(lastFrame.length)
      encoder.stdin.write(header)
      if (!encoder.stdin.write(lastFrame)) await once(encoder.stdin, 'drain')
    }
    frame += n
    count -= n
  }
}
async function hover(id) {
  const point = await button(id).evaluate(el => {
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2
    if (!el.contains(document.elementFromPoint(x, y)) || el.disabled) throw Error('Blocked: ' + el.dataset.a)
    return [x, y]
  })
  await page.mouse.move(...point)
}
async function press(id, wait = 0) {
  await hover(id)
  await cut(5)
  await page.mouse.down()
  await cut(2)
  await page.mouse.up()
  await cut(wait)
}
async function point(selector) {
  const box = await page.locator(selector).boundingBox()
  assert.ok(box?.width > box?.height)
  return (x, y) => [box.x + box.width * x / 1120, box.y + box.height * y / 630]
}
const readPassage = () => page.locator('#passage').evaluate(el => ({...el.dataset}))
const paths = [
  [[133,353],[265,341],[530,317],[969,278]],
  [[133,353],[265,341],[351,155],[530,317],[969,278]],
  [[133,353],[265,341],[530,317],[658,306],[695,390],[787,482],[969,278]]
]
async function crossing(n) {
  mark('第' + n + '夜起笔')
  const goal = paths[n - 1], screen = await point('#channel')
  assert.equal((await readPassage()).phase, 'ready')
  await cut(n === 1 ? 45 : 36)
  await sample('night-' + n)
  let [x, y] = goal[0]
  await page.mouse.move(...screen(x, y))
  await page.mouse.down()
  await cut(10)
  for (const [u,v] of goal.slice(1)) {
    const steps = Math.ceil(Math.hypot(u - x, v - y) / (n === 1 ? 13 : 16))
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(...screen(x + (u - x) * i / steps, y + (v - y) * i / steps))
      await cut(1)
    }
    x = u
    y = v
  }
  const chosen = await readPassage()
  assert.equal(chosen.dest, '3')
  assert.equal(chosen.phase, 'draw')
  assert.equal(chosen.route, n === 2 ? 'adventure' : 'direct')
  await cut(n === 3 ? 38 : 23)
  await sample('held-' + n)
  if (n === 3) {
    mark('按住不松，按 Q 换云姨')
    await page.keyboard.press('KeyQ')
    await cut(57)
    const other = await readPassage()
    assert.equal(other.phase, 'draw')
    assert.equal(other.dest, '5')
    assert.equal(other.role, '1')
    await sample('held-yun')
    mark('同一笔换回陆师傅')
    await page.keyboard.press('KeyQ')
    await cut(35)
    assert.deepEqual(await readPassage(), chosen)
    report.sameStroke = [chosen, other, await readPassage()]
  }
  mark('松手，' + (n === 2 ? '经夜校去灯塔' : '直航灯塔'))
  await page.mouse.up()
  assert.equal((await readPassage()).phase, 'sail')
  await cut(n === 2 ? 40 : 30)
  await sample('sailing-' + n)
  for (let i = 0; i < 100 && (await readPassage()).phase === 'sail'; i += 2) await cut(2)
  assert.equal((await readPassage()).phase, 'dawn')
  mark(await text('#prediction'))
  await cut(n === 3 ? 67 : 55)
  await sample('dawn-' + n)
  await press('advance')
}
async function dispatch() {
  const trip = await saved(tripKey), start = (await book()).river.now
  assert.ok(trip.finished)
  assert.deepEqual(trip.runs.map(r => r.line.ids), [[1,2,3],[4,2,3],[1,2,3]])
  assert.deepEqual(start.lines, trip.runs.slice(1).map(r => r.line))
  report.firstThree = trip.runs.map(r => ({role: r.role, route: r.route, ids: r.line.ids, hits: r.hits}))
  mark('第四夜，守灯人还没船')
  await cut(54)
  assert.match(label(await text('#request-person')), /守灯人.*灯塔.*戏台/)
  await sample('fourth')
  await press('requests', 48)
  await sample('waiting')
  await press('follow.3', 12)
  await press('origin', 34)
  await sample('origin')
  mark('改从菜场出发')
  await press('depart.2', 29)
  const before = await book()
  assert.equal(before.river.now.home, 2)
  const screen = await point('#game')
  await page.mouse.move(...screen(720, 395))
  await page.mouse.down()
  await cut(39)
  assert.match(await text('#request-line'), /松手可换船/)
  assert.match(await text('#tip'), /戏台/)
  await sample('stars')
  mark('松手开往戏台')
  await page.mouse.up()
  await cut(47)
  assert.ok(await button('wrap').isEnabled())
  await press('wrap', 25)
  for (const slot of [0, 1]) {
    mark(slot ? '停二班，周师傅没船' : '停一班，老师没船')
    await press('slot.' + slot, 30)
    await sample('choice-' + slot)
    await press('compare', 64)
    const rows = await page.locator('#dialog .option').allInnerTexts()
    const row = who => label(rows.find(s => s.includes(who)))
    assert.match(row('守灯人'), /没船→在菜场换船/)
    assert.match(row(slot ? '周师傅' : '老师'), /直达→没船/)
    assert.match(row(slot ? '老师' : '周师傅'), /直达→直达/)
    report.choices.push(rows)
    await sample('loss-' + slot)
    await page.keyboard.press('Escape')
    await cut(6)
  }
  await press('watchPassenger', 21)
  assert.match(await text('#guest'), /守灯人/)
  mark('看明早，再排班')
  await hover('peek')
  await page.mouse.down()
  await cut(44)
  assert.equal(await text('#time-word'), '明早预演')
  await sample('preview')
  await page.mouse.up()
  await cut(21)
  assert.deepEqual(await book(), before)
  await press('install', 15)
  const installed = (await book()).river.now
  assert.equal(installed.night, 4)
  assert.deepEqual(installed.lines[0], start.lines[0])
  assert.equal(installed.lines[1].origin, 2)
  assert.deepEqual(installed.lines[1].ids, [5])
  report.fourth = installed.lines.map(r => [r.origin, ...r.ids])
  for (const [expected, name] of [['菜场换船','transfer'], ['已到戏台','arrival']]) {
    for (let i = 0; i < 240 && (await text('#beat-label')) !== expected; i += 3) await cut(3)
    assert.equal(await text('#beat-label'), expected)
    mark(expected)
    await cut(22)
    await sample(name)
  }
  report.arrival = await text('#saying')
  assert.match(report.arrival, /第一声锣/)
  await cut(34)
  mark('收灯')
  await press('ending', 103)
  report.ending = await text('#ending .credits p')
  assert.match(report.ending, /灯还挂在菜场/)
  assert.equal((await book()).river.now.closed, true)
  await sample('end')
}
function encode(stage) {
  const proc = spawn('python', ['-B', join(here, 'encode.py'), stage], {
    cwd: root, windowsHide: true, stdio: ['pipe','inherit','inherit'] })
  const done = once(proc, 'close').then(([code]) => assert.equal(code, 0, 'encoder ' + stage))
  return [proc, done]
}
try {
  await page.addInitScript(clock, {fps, rate})
  await page.goto(url)
  await button('prologue').waitFor()
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await book(), null)
  assert.equal(await saved(tripKey), null)
  report.chromium = browser.version()
  if (rendering) {
    writeFileSync(join(work, 'source.json'), JSON.stringify(report))
    ;[encoder, closed] = encode('video')
  }
  mark('临江')
  await cut(53)
  await sample('home')
  await press('prologue')
  for (const night of [1, 2, 3]) await crossing(night)
  await dispatch()
  if (rendering) { encoder.stdin.end(); await closed }
  assert.equal(hash(), sha, 'The page was rebuilt during playback')
  assert.deepEqual(report.requests, [])
  assert.deepEqual(report.errors, [])
  report.frames = frame
  report.seconds = frame / fps
  assert.ok(report.seconds >= 42 && report.seconds <= 70, report.seconds + ' s')
  const n = frame * rate / fps
  const pcm = Buffer.from(await page.evaluate(n => window.recordAudio(n), n), 'base64')
  assert.equal(pcm.length, n * 4)
  let peak = 0, active = 0
  for (let i = 0; i < n; i++) {
    const x = Math.abs(pcm.readFloatLE(4 * i))
    assert.ok(Number.isFinite(x))
    peak = Math.max(x, peak)
    if (x > .0001) active++
  }
  assert.ok(peak > .001 && active > rate)
  report.sfx = {peak, active, samples: n, source: 'Game Web Audio graph via OfflineAudioContext'}
  writeFileSync(join(work, 'sfx.f32'), pcm)
  writeFileSync(join(work, 'clip.json'), JSON.stringify(report, null, 2) + '\n')
  console.log('PASS', mode, frame, report.seconds, peak, sha)
} catch (e) {
  console.error('Frame', frame, report.errors, (await text('body')).slice(0, 500))
  writeFileSync(join(work, 'failure.png'), await capture())
  throw e
} finally {
  if (encoder && !encoder.stdin.writableEnded) encoder.stdin.end()
  await browser.close()
}
if (rendering) await encode('finish')[1]
