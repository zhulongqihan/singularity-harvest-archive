import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import { resolve, relative, isAbsolute } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { build } from 'esbuild'

export const root = fileURLToPath(new URL('../', import.meta.url))
export const out = resolve(root, '../../output/short-voyage')
export const url = pathToFileURL(resolve(root, 'index.html')).href
export const saveKey = 'singularity-short-voyage:save'
export const original = 'singularity-harvest:save'
export const originalText = '{"version":3,"dust":888,"cores":777,"runs":666,"levels":{"core_wake":2}}'
export async function engine() {
  const {outputFiles} = await build({
    stdin:{contents:['storage','skills','voyage','loadout','battlefield','archive'].map(m=>"export * from './src/game/"+m+"'").join('\n'),loader:'ts',resolveDir:root},
    platform:'node',bundle:true,write:false,format:'esm'
  })
  return import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
}
export async function launch() {
  const executablePath = process.env.origChromium
  if (!executablePath || !existsSync(executablePath)) throw Error('Set origChromium to an installed Chromium headless shell.')
  const rel = relative(out,tmpdir())
  if (isAbsolute(rel) || rel.startsWith('..')) throw Error('Use the isolated environment in check.ps1.')
  for (const dir of ['tmp','shots','downloads','browser-cache']) mkdirSync(resolve(out,dir), {recursive:true})
  return chromium.launch({executablePath, headless:true, downloadsPath:resolve(out,'downloads'),
    args:['--no-first-run','--disable-background-networking','--disable-component-update',
      '--disk-cache-dir='+resolve(out,'browser-cache'),'--disable-gpu-shader-disk-cache']})
}
export async function openPage(browser, width, height, touch, errors, options = {}) {
  const {context,state='ready',...pageOptions} = options
  const page = context ? await context.newPage() :
    await browser.newPage({viewport:{width,height}, isMobile:touch, hasTouch:touch, reducedMotion:'reduce',...pageOptions})
  page.setDefaultTimeout(6000)
  page.on('pageerror', error => errors.push(String(error)))
  page.on('console', message => {if (message.type() === 'error') errors.push(message.text())})
  page.on('request', request => {
    if (request.url() !== url && !/^(data:|blob:)/i.test(request.url())) errors.push('Unexpected request to '+request.url())
  })
  page.on('websocket', ws => errors.push('Unexpected websocket '+ws.url()))
  page.on('console', msg => { if (msg.text().startsWith('Reserved-storage:')) errors.push(msg.text()) })
  await page.context().setOffline(true)
  // Seed an unrelated, synthetic legacy profile. Every app access would be visible.
  await page.addInitScript(({original, originalText}) => {
    window.legacyAccesses = []
    try {
      if (!sessionStorage.getItem('sentinel-installed')) {
        if (localStorage.getItem(original) === null) localStorage.setItem(original, originalText)
        sessionStorage.setItem('sentinel-installed','yes')
      }
      window.auditProfile = () => ({legacy: localStorage[original], visits: [...window.legacyAccesses],
        short: Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('singularity-short-voyage:')).sort().map(k=>[k,localStorage[k]])),
        writes: window.shortWrites})
      window.shortWrites = 0
      for (const op of ['getItem','setItem','removeItem','clear']) {
        const fn = Storage.prototype[op]
        Storage.prototype[op] = function(key,...args) {
          if (op==='clear' || String(key).startsWith('singularity-harvest:')) {
            window.legacyAccesses.push(op+':'+key)
            console.warn('Reserved-storage:'+op+':'+key)
          }
          if (op !== 'getItem' && String(key).startsWith('singularity-short-voyage:')) window.shortWrites++
          return fn.call(this,key,...args)
        }
      }
    } catch {}
  }, {original,originalText})
  await page.goto(url)
  await page.locator('#app[data-save-state='+state+']').waitFor()
  return page
}
export async function inject(page,save) {
  await page.evaluate(([key, raw]) => localStorage.setItem(key,raw),[saveKey,JSON.stringify(save)])
  await page.reload()
  await page.locator('#app[data-save-state=ready]').waitFor()
}
export const shot = (page,name) => page.screenshot({path:resolve(out,'shots',name+'.png'),animations:'disabled'})
export const wallet = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)),saveKey)
