import { launch, openPage, inject, shot, engine, out } from './browser.mjs'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const {defaultSave,SKILLS,departure,createFlight,logFlight,battlefieldSize} = await engine()
const errors = [], results = []
const browser = await launch()
const sizes = [[320,568],[360,640],[375,667],[390,844],[412,915],[568,320],[667,375],[740,360],[844,390],[768,1024],[1024,768],[1280,720],[1920,1080],[2560,1080]]
const full = Object.fromEntries(SKILLS.map(n => [n.id,n.maxLevel]))
const levels = {...full,wpn_lightning:1,auto_drone:4,grav_auto_nova:1,eco_comet:2}
const sample = {...defaultSave(),muted:true,dust:6259876134,cores:45,runs:6,levels,endless:true,selectedTier:100,highestTier:100}
const prior = departure(sample, battlefieldSize(1280,720),42)
const flight = createFlight(prior)
flight.setCharging(true)
for (let f=0;flight.phase!=='done';f++) {
  if (f===2355) flight.setCharging(false)
  flight.update(1/60)
  flight.drainEvents()
}
sample.lastFlight = logFlight(prior,flight)
sample.runs++

try {
  for (const [width,height] of sizes) {
    const name = width+'x'+height
    const touch = width<1200
    const page = await openPage(browser,width,height,touch,errors)
    await inject(page,sample)
    const tap = async selector => touch ? page.locator(selector).tap() : page.locator(selector).click()
    await tap('[data-act=tree]')
    await page.locator('.atlas-node').first().waitFor()
    const info = await page.evaluate(() => {
      const root = document.querySelector('#tree')
      const one = sel => root.querySelector(sel)
      const all = sel => Array.from(root.querySelectorAll(sel))
      const issues = []
      const fail = text => issues.push(text)
      const inside = (r, b) => r.left>=b.left-.75 && r.right<=b.right+.75 && r.top>=b.top-.75 && r.bottom<=b.bottom+.75
      const screen = {left:0,right:innerWidth,top:0,bottom:innerHeight}
      const visible = el => el && el.getBoundingClientRect().height && getComputedStyle(el).visibility==='visible'
      const check = (selector, id='map') => all(selector).filter(visible).forEach(e=>{
        const rect=e.getBoundingClientRect()
        const label = id+' '+(e.dataset.map || e.className)
        if (!inside(rect, screen)) fail(label+' outside screen')
        if (e.scrollWidth > e.clientWidth + 1) fail(label+' overflows '+e.scrollWidth+' > '+e.clientWidth)
        if (e.matches('button:not(:disabled)') && !e.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)))
          fail(label+' obstructed')
      })
      check('.atlas-foot, .atlas-foot button, .atlas-head, .atlas-bank, .tier-stepper, .tier-stepper button, .atlas-nav button, .atlas-inspector, .atlas-identity, [data-map=expand]')
      const field = one('.atlas-map').getBoundingClientRect()
      const nodes = all('[data-node]')
      for (const n of nodes) {
        if (!inside(n.getBoundingClientRect(),field)) fail(n.dataset.node+' outside star map')
        const r=n.querySelector('.atlas-medal').getBoundingClientRect()
        if (!n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) fail(n.dataset.node+' blocked at centre')
      }
      let minFont=99, minTap=999
      for (const n of nodes) {
        // Geometry scan only. Native touch and keyboard paths run separately below.
        n.dispatchEvent(new MouseEvent('click',{bubbles:true}))
        const id=n.dataset.node
        const info=one('.atlas-info')
        if (!visible(info) || info.clientHeight<84) fail(id+' hidden or unusable details')
        check('.atlas-node-title, .atlas-identity, .atlas-inspector, .atlas-info, .atlas-price, .atlas-actions, .atlas-actions button, [data-map=fold]',id)
        if (!one('.atlas-req').textContent.includes('前置')) fail(id+' missing prerequisites')
        if (!one('.atlas-effect')) fail(id+' missing effects')
        for (const p of all('.atlas-req,.atlas-effect,.atlas-trial')) {
          minFont=Math.min(minFont,parseFloat(getComputedStyle(p).fontSize))
          if (p.scrollWidth > p.clientWidth+1) fail(id+' text width')
        }
        for (const b of all('.atlas-actions button:not(:disabled)').filter(visible)) minTap = Math.min(minTap,b.clientHeight)
        const last = info.lastElementChild
        info.scrollTop=info.scrollHeight
        if (last.getBoundingClientRect().bottom > info.getBoundingClientRect().bottom + 1) fail(id+' cannot read last line')
        info.scrollTop=0
        if (root.classList.contains('expanded')) one('[data-map=fold]').click()
      }
      return {width:innerWidth,height:innerHeight,nodes:nodes.length,minFont,minTap,issues}
    })
    console.log(name,info.nodes,info.minFont,info.minTap,info.issues.slice(0,5))
    results.push(info)
    assert.equal(info.nodes,24)
    if (height<=450 || width<=700) assert(info.minFont>=16)
    assert(info.minTap>=42)
    const keep = [320,390,568,1280].includes(width)
    if (keep) await shot(page,name+'-atlas')
    if (keep) {
      await tap('[data-map=voyages]')
      assert.equal(await page.locator('[data-choose]').count(),24)
      await tap('[data-choose=wpn_lightning]')
      await shot(page,name+'-lightning')
      await tap('[data-map=switch]')
      await shot(page,name+'-dormant')
      await page.keyboard.press('Escape')
      await tap('[data-map=voyages]')
      await tap('[data-choose=grav_auto_nova]')
      await shot(page,name+'-nova')
      await page.keyboard.press('Escape')
      await tap('[data-map=voyages]')
      await tap('[data-log=lastFlight]')
      await shot(page,name+'-last')
    }
    await page.close()
  }
  writeFileSync(resolve(out,'layout.json'),JSON.stringify({results,errors},null,2)+'\n')
  assert.deepEqual(results.flatMap(r=>r.issues.map(issue=>r.width+'x'+r.height+' '+issue)),[])
  assert.deepEqual(errors,[])
} finally {await browser.close()}
