// Optional compatibility checks, using only the engines installed locally.
import { firefox, webkit } from 'playwright'
import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve, relative, isAbsolute } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { out, openPage, inject, engine, wallet, originalText, shot } from './browser.mjs'

const dir = relative(out,tmpdir())
if (isAbsolute(dir) || dir.startsWith('..')) throw Error('Use check.ps1 to isolate browser data.')
for (const folder of ['downloads','shots']) mkdirSync(resolve(out,folder),{recursive:true})
const {defaultSave,SKILLS} = await engine()
const sample = {...defaultSave(),muted:true,dust:1000,cores:45,runs:5,
  levels:Object.fromEntries(SKILLS.map(n=>[n.id,n.maxLevel])),endless:true,selectedTier:100,highestTier:100}
const results = []
for (const type of [firefox,webkit]) {
  const name = type.name()
  const browser = await type.launch({headless:true,downloadsPath:resolve(out,'downloads')})
  const errors = []
  const result = {name,version:browser.version(),errors}
  results.push(result)
  try {
    const page = await openPage(browser,320,568,false,errors)
    await inject(page,sample)
    const click = selector => page.locator(selector).click()
    const profile = () => page.evaluate(()=>window.auditProfile())
    await click('[data-act=tree]')
    await click('[data-map=voyages]')
    await click('[data-choose=grav_auto_nova]')
    assert.match(await page.locator('.atlas-trial').innerText(),/同时停用双星伴生奇点/)
    await shot(page,name+'-switch')
    await click('[data-map=switch]')
    assert.deepEqual((await wallet(page)).disabled,['grav_auto_nova'])
    await page.reload()
    await page.locator('#app[data-save-state=ready]').waitFor()
    await click('[data-act=launch]')
    await page.keyboard.down('Space')
    await page.waitForTimeout(720)
    await page.keyboard.up('Space')
    await click('.tools [data-act=settings]')
    await click('[data-act=end-early]')
    const before = await profile()
    const flight = (await wallet(page)).lastFlight
    assert.equal(flight.status,'early')
    assert.deepEqual(flight.disabled,['grav_auto_nova'])
    await click('#tree [data-act=last-field]')
    await page.locator('#space.remembered-field').waitFor()
    await click('.tools [data-act=settings]')
    await click('[data-act=end-early]')
    await page.locator('.retry-table').waitFor()
    await shot(page,name+'-retry')
    const after = await profile()
    assert.deepEqual(after,before)
    assert.equal(after.legacy,originalText)
    assert.deepEqual(after.visits,[])
    assert.deepEqual(errors,[])
    Object.assign(result,{savedSwitch:true,earlyFinish:true,retryWrites:after.writes-before.writes,legacyUnchanged:true})
  } catch(error) {
    result.failure=String(error)
    console.error(error)
    process.exitCode=1
  } finally {
    await browser.close()
    console.log(result)
  }
}
writeFileSync(resolve(out,'compat.json'),JSON.stringify(results,null,2)+'\n')
