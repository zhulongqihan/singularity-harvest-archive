import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';

const qaDir = path.resolve(new URL('.', import.meta.url).pathname.replace(/^\/(\w):/, '$1:'));
const prototypeDir = path.resolve(qaDir, '..', 'prototype');
const repoRoot = path.resolve(qaDir, '..', '..', '..');
const entry = path.join(prototypeDir, 'index.html');
const resultPath = path.join(qaDir, 'qa-result.json');
const result = {status:'NOT_READY', entry, checks:[], errors:[], network:[]};
const check=(id,ok,detail)=>{result.checks.push({id,ok,detail});if(!ok)throw new Error(id+': '+detail)};
const write=()=>fs.writeFileSync(resultPath,JSON.stringify(result,null,2)+'\n','utf8');

try {
  const root = path.resolve(prototypeDir, '..');
  check('isolated-path', root.toLowerCase().endsWith(path.join('experiments','market-v2').toLowerCase()), root);
  check('entry-exists', fs.existsSync(entry), entry);
  const formalDiff=execFileSync('git',['--no-optional-locks','diff','--name-only','--','src','experiments/last-ferry'],{cwd:repoRoot,encoding:'utf8',windowsHide:true}).trim();
  check('formal-diff-empty', formalDiff.length===0, formalDiff||'clean');
  result.status='READY';
} catch (error) {
  result.status='NOT_READY'; result.errors.push(error.message); write(); console.error(error.message); process.exitCode=2;
}

if (result.status !== 'NOT_READY') {
  const executable = process.env.FERRY_CHROME;
  const browser = await chromium.launch({headless:true, executablePath:executable && fs.existsSync(executable) ? executable : undefined, args:['--disable-crash-reporter','--disable-breakpad','--disable-component-update','--no-first-run','--disable-extensions']});
  try {
    const context = await browser.newContext({offline:true, viewport:{width:1280,height:720}, locale:'zh-CN'});
    const page = await context.newPage();
    page.on('pageerror',e=>result.errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')result.errors.push(e.text())});
    page.on('request',r=>{if(/^https?:/i.test(r.url()))result.network.push(r.url())});
    await page.goto(pathToFileURL(entry).href);
    const getLocator = name => page.locator(`[data-testid="${name}"],#${name}`).first();
    for (const name of ['objective','preview','morning-consequence','night-two']) {
      const locator=getLocator(name);
      check('selector-'+name, await locator.count()>0, name);
    }
    const objective=(await getLocator('objective').innerText()).trim();
    check('objective-readable', objective.length>=4 && objective.length<=40, objective);
    const api=await page.evaluate(()=>typeof window.__marketV2Test?.runCanonical==='function');
    check('canonical-api', api, 'window.__marketV2Test.runCanonical()');
    const canonical=await page.evaluate(async()=>await window.__marketV2Test.runCanonical());
    check('canonical-shape', !!canonical?.preview && !!canonical?.actual && !!canonical?.morning && !!canonical?.nextNight, JSON.stringify(canonical));
    check('preview-stars-match', canonical.preview.stars===canonical.actual.stars, JSON.stringify(canonical));
    check('preview-destination-match', canonical.preview.destination===canonical.actual.destination, JSON.stringify(canonical));
    check('morning-change-visible', Boolean(canonical.morning.id) && canonical.morning.before!==canonical.morning.after, JSON.stringify(canonical.morning));
    check('next-night-reads-change', canonical.nextNight.visible===true && Boolean(canonical.nextNight.cause), JSON.stringify(canonical.nextNight));
    check('no-page-errors', result.errors.length===0, result.errors.join(' | '));
    check('no-external-network', result.network.length===0, result.network.join(' | '));
    result.status='PASS'; result.canonical=canonical; await context.close();
  } catch (error) {
    result.status='FAIL'; result.errors.push(error.message);
  } finally { await browser.close(); write(); }
}

if (result.status==='PASS') console.log(JSON.stringify(result,null,2));
else {write(); console.error(JSON.stringify(result,null,2)); process.exitCode=result.status==='NOT_READY'?2:1;}
