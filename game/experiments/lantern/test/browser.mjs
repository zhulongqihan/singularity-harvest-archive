import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = fileURLToPath(new URL('../../../', import.meta.url));
export const target = path.resolve(process.env.LANTERN_HTML || process.argv[2] || path.join(root, 'release/index.html'));
const qa = path.join(root, 'output/lantern/qa');
const defaults = { HOME:'home', USERPROFILE:'home', APPDATA:'data', LOCALAPPDATA:'local',
  TEMP:'tmp', TMP:'tmp', TMPDIR:'tmp', XDG_CACHE_HOME:'cache', XDG_CONFIG_HOME:'config', XDG_DATA_HOME:'xdg' };
const chrome = process.env.FERRY_CHROME || process.env.CHROME_PATH ||
  (process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA,
    'ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-win64/chrome-headless-shell.exe'));
for (const [key, dir] of Object.entries(defaults)) {
  const location = path.join(qa, 'browsers', dir);
  mkdirSync(location, {recursive:true});
  process.env[key] = location;
}
const local = path.resolve(root, 'output/test-browsers');
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(local)) process.env.PLAYWRIGHT_BROWSERS_PATH = local;
process.env.MOZ_CRASHREPORTER_DISABLE = '1';
const engines = await import('playwright');
export const tripKey = 'singularity:lantern:crossings:1';
export const bookKey = 'singularity:lantern:harbours:1';
export const classicKey = 'singularity:lantern:classic:1';
export const oldKeys = ['singularity-harvest:v1', 'singularity:last-ferry:harbours:1',
  'singularity-harvest:route-trial:v1', 'singularity:market-v2:prototype-v2:1'];
export const fileHash = createHash('sha256').update(readFileSync(target)).digest('hex');
export const action = id => '[data-a="' + id + '"]:visible';

export async function suite(id, engine, run) {
  const out = path.join(qa, id, engine);
  mkdirSync(out, {recursive:true});
  const opts = {headless:true, downloadsPath:out};
  if (engine === 'chromium') {
    opts.args = ['--disable-breakpad','--disable-crash-reporter','--disable-component-update',
      '--disable-extensions','--no-first-run','--disk-cache-dir=' + path.join(out, 'cache')];
    if (chrome && existsSync(chrome)) opts.executablePath = chrome;
  }
  const browser = await engines[engine].launch(opts);
  const report = { target, sha256:fileHash, engine, version:browser.version(), cases:[], errors:[], requests:[] };
  const test = async (name, fn, opts = {}) => {
    const record = {name, screenshots:[]};
    report.cases.push(record);
    const ctx = await browser.newContext({viewport:{width:1280,height:720}, locale:'zh-CN', offline:true, ...opts});
    const page = await ctx.newPage();
    page.setDefaultTimeout(8500);
    const monitor = p => {
      p.on('pageerror', e => report.errors.push([name, e.message]));
      p.on('console', m => { if (m.type()==='error') report.errors.push([name,m.text().slice(0,280)]); });
      p.on('request', r => {
        if (!/^(data:|blob:|about:|file:)/.test(r.url())) report.requests.push([name,r.url().slice(0,150)]);
      });
    };
    monitor(page);
    ctx.on('page', monitor);
    const q = selector => page.locator(selector);
    const click = id => q(action(id)).click();
    const show = id => q(id).waitFor({state:'visible'});
    const load = (f=target) => page.goto(pathToFileURL(f).href, {waitUntil:'load'});
    const snap = async label => {
      const file = name + '-' + label + '.png';
      await page.screenshot({path:path.join(out, file), animations:'disabled'});
      record.screenshots.push(file);
    };
    const read = key => page.evaluate(k => localStorage.getItem(k), key);
    const phase = (night, stage) => show('#passage[data-night="' + night + '"][data-phase="' + stage + '"]');
    const drag = async (pts, hold = false, canvas='#channel') => {
      const b = await q(canvas).boundingBox();
      assert.ok(b, 'No canvas for gesture');
      for (const [i,[x,y]] of pts.entries()) {
        const [u,v] = b.width > b.height ? [x/1120, y/630] : [1-y/630, x/1120];
        await page.mouse.move(b.x+b.width*u, b.y+b.height*v, {steps:i?6:1});
        if (!i) await page.mouse.down();
      }
      if (!hold) await page.mouse.up();
    };
    try {
      await fn({page,ctx,record,q,click,show,load,snap,read,phase,drag,out});
      assert.deepEqual(report.requests, [], 'Attempted external request');
      assert.deepEqual(report.errors, [], 'Browser reported errors');
      record.ok = true;
      console.log(engine, name, 'PASS');
    } catch (err) {
      record.error = String(err.stack || err).slice(0,1100);
      record.screen = await page.evaluate(() => document.body.innerText.slice(0,700)).catch(() => '');
      await snap('failure').catch(() => {});
      console.error(engine, name, record.error, record.screen);
    } finally {
      await ctx.close();
      writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    }
  };
  try {
    await run(test);
    assert.deepEqual(report.requests, []);
    assert.deepEqual(report.errors, []);
    assert.ok(report.cases.length > 0 && report.cases.every(c => c.ok), 'A browser case failed');
    report.ok = true;
  } finally {
    await browser.close();
    writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  }
}
export const straight = [[133,353],[265,341],[530,317],[969,278]];
export const school = [[133,353],[265,341],[351,155],[530,317],[969,278]];
export const theatre = [[133,353],[265,341],[530,317],[658,306],[695,390],[787,482],[969,278]];
