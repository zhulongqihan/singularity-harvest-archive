// Regression of manually discovered strokes. Use the game module only for the
// changing guide coordinates and star centres. Only the shipped HTML decides
// where each boat goes. Do not inject progress, synthetic clocks or game calls.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../../..')
const out = join(root, 'output/lantern/qa/edge')
mkdirSync(out, { recursive: true })
Object.assign(process.env, { TEMP: out, TMP: out, TMPDIR: out })
const input = process.env.LANTERN_HTML || process.argv[2] || join(root, 'release/index.html')
const file = /^file:/i.test(input) ? fileURLToPath(input) : resolve(input)
const sha = () => createHash('sha256').update(readFileSync(file)).digest('hex')
const report = { sha: sha(), file, samples: [], failures: [], errors: [] }
const evidence = join(out, report.sha.slice(0, 8), 'regression')
mkdirSync(evidence, { recursive: true })
const bundle = await build({ entryPoints: [join(here, '../sailing.mjs')], write: false,
  bundle: true, format: 'esm', platform: 'node', target: 'node20' })
const { guides, scene } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const browser = await chromium.launch({ executablePath: process.env.FERRY_CHROME || process.env.CHROME_PATH,
  headless: true, args: ['--disable-breakpad', '--disable-crash-reporter', '--disk-cache-dir=' + join(out, 'cache')] })

const boat = [133, 353], tower = [969, 278]
const check = (condition, reason) => { if (!condition) report.failures.push(reason) }
async function play(high) {
  const page = await browser.newPage({ viewport: { width: 1120, height: 630 }, offline: true })
  page.setDefaultTimeout(8500)
  page.on('pageerror', e => report.errors.push(e.message))
  const key = 'singularity:lantern:crossings:1'
  const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key)
  const state = () => page.evaluate(k => ({
    ...document.querySelector('#passage').dataset, prediction: document.querySelector('#prediction').innerText.trim(),
    tip: document.querySelector('#river-whisper').innerText.trim(), guide: document.querySelector('#river-guide-word').innerText,
    runs: JSON.parse(localStorage.getItem(k))?.runs?.map(({ role, route, hits, dest, line }) => ({ role, route, hits, dest, stops: line.ids })) || []
  }), key)
  const frame = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const click = selector => page.locator(selector).click()
  const wait = phase => page.locator('#passage[data-phase="' + phase + '"]').waitFor()
  const enter = async () => { await click('[data-a="prologue"]'); await wait('ready') }
  const next = async () => { await click('#advance'); await wait('ready') }
  async function save(label, detail = {}) {
    await frame()
    const value = { label, ...detail, ...await state() }
    report.samples.push(value)
    console.log(label, value.phase, value.prediction, value.tip)
    await page.screenshot({ path: join(evidence, label + '.png') })
    return value
  }
  async function pointMap() {
    const b = await page.locator('#channel').boundingBox()
    return ([x, y]) => [b.x + b.width * x / 1120, b.y + b.height * y / 630]
  }
  async function draw(path, label) {
    const pos = await pointMap()
    await page.mouse.move(...pos(path[0]))
    await page.mouse.down()
    for (const point of path.slice(1)) await page.mouse.move(...pos(point), { steps: 6 })
    const preview = label && await save(label + '-held', { path, steps: 6 })
    await page.mouse.up()
    await frame()
    if ((await state()).phase === 'sail') await wait('dawn')
    if (label) return { preview, final: await save(label + '-result') }
  }
  try {
    assert.equal(sha(), report.sha, '测试过程中候选文件发生变化，请重测')
    await page.goto(pathToFileURL(file).href)
    await enter()
    if (high) {
      const pos = await pointMap()
      for (let i = 0; i < 4; i++) await page.mouse.dblclick(...pos(tower), { delay: 15 })
      assert.equal((await save('1-fast-taps')).runs.length, 0)
      await page.mouse.move(...pos(boat))
      await page.mouse.down()
      await page.mouse.move(...pos(tower), { steps: 3 })
      await page.mouse.up()
      await wait('sail')
      await page.keyboard.press('Escape')
      await enter()
      assert.equal((await save('1-abort-reopen')).runs.length, 0)
      const tip = await draw([boat, [958, 204]], '1-tower-tip')
      check(tip.final.phase === 'dawn' && tip.final.dest === '3' && tip.preview.hits === '2', '灯塔灯头没有吸附')
      if (tip.final.phase !== 'dawn') await draw([boat, [340, 300], [696, 200], tower])
      await wait('dawn')
      const b = await page.locator('#advance').boundingBox()
      await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2, { delay: 24 })
      const after = await save('2-advance-double')
      assert.equal(after.night, '2')
      check(after.phase === 'ready', '双击早班按钮的第二次点击穿透到航道')
      await draw([boat, [265, 340], [531, 317], [962, 287]])
      await wait('dawn')
      const original = await saved()
      await click('#redo')
      const bad = await draw([boat, [265, 340], [451, 227]], '2-redraw-miss')
      assert.equal(bad.final.phase, 'miss')
      await click('#river-guide')
      const hint = await save('2-guide-after-miss')
      check(hint.prediction !== bad.final.prediction && /夜校|绕|第三颗/.test(hint.prediction), '失败后提示仍显示旧错误')
      await page.reload()
      await click('[data-a="prologue"]')
      await wait('dawn')
      await save('2-redraw-restored')
      assert.deepEqual(await saved(), original, '重画未成不应覆盖原记录')
      await click('#redo')
      const retake = await draw([boat, [266, 343], [366, 92], [530, 321], tower], '2-redraw-high')
      assert.equal(retake.final.runs.at(-1).route, 'adventure')
      assert.equal(retake.final.runs.length, 2)
      await next()
      await click('#switch-pilot')
      await click('#river-guide')
      // Old hint went through (435.15,188.55), clipping the upper shoal.
      const s = scene((await saved()).runs)
      const path = guides(s).adventure.map(q => [q.x, q.y])
      await save('3-indicated-route', { stars: s.stars, path })
      const attempt = await draw(path, '3-copy-route')
      check(attempt.preview.dest === '5' && attempt.preview.hits === '4' &&
        attempt.final.phase === 'dawn' && attempt.final.dest === '5' && attempt.final.hits === '4',
      '照第三晚引导拖动云姨，应四星到戏台')
      if (attempt.final.phase !== 'dawn') {
        await draw([boat, [265, 341], [418, 211], [530, 317], [658, 306], [695, 390], [787, 482], tower], '3-safe-route')
      }
    } else {
      await draw([boat, tower])
      await wait('dawn')
      await next()
      const d = await draw([boat, [266, 343], [473, 387], [530, 317], tower], '2-low-arc')
      assert.equal(d.final.phase, 'dawn')
      await next()
      const { stars } = scene((await saved()).runs)
      const gap = Math.min(...stars.slice(0, 2).map(s => Math.hypot(s.x - stars[2].x, s.y - stars[2].y)))
      await save('3-star-position', { stars, gap })
      // A drawn star is about 42 world units across.
      check(gap >= 44, '移动星与固定星重合')
      await draw([boat, [260, 347], [690, 308], tower], '3-direct-count')
      await click('#redo')
      await click('#switch-pilot')
      const roof = await draw([boat, [268, 342], [530, 317], [658, 306], [697, 392], [782, 407]], '3-theatre-roof')
      check(roof.preview.dest === '5' && roof.final.phase === 'dawn' && roof.final.dest === '5', '戏台屋顶没有吸附')
    }
  } finally {
    await page.context().close()
  }
}
try {
  await play(true)
  await play(false)
  assert.equal(sha(), report.sha, '候选文件在测试运行期间发生了变化')
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.failures, [])
  report.ok = true
} finally {
  writeFileSync(join(evidence, 'edge.json'), JSON.stringify(report, null, 2))
  await browser.close()
}
