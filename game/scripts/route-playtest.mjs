// Assemble a candidate without altering the installed game, then exercise the
// exact file delivered to the player. Browser profiles stay under output/.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../',import.meta.url));
const folder = path.resolve(root,'output/lantern');
const source = path.resolve(root,'experiments/lantern');
const env = {...process.env, NODE_DISABLE_COMPILE_CACHE:'1', MOZ_CRASHREPORTER_DISABLE:'1'};
const oldHome = process.env.LOCALAPPDATA;
const binaries = path.resolve(root,'output/test-browsers');
if(!env.PLAYWRIGHT_BROWSERS_PATH && existsSync(binaries))env.PLAYWRIGHT_BROWSERS_PATH=binaries;
for(const [key,dir] of Object.entries({
  TEMP:'tmp',TMP:'tmp',TMPDIR:'tmp',APPDATA:'roaming',LOCALAPPDATA:'app',HOME:'home',
  USERPROFILE:'home',XDG_CACHE_HOME:'cache',XDG_CONFIG_HOME:'config',XDG_DATA_HOME:'data',
  npm_config_cache:'npm'
})){
  const loc=path.join(folder,dir);
  mkdirSync(loc,{recursive:true});
  env[key]=loc;
}
if(!env.FERRY_CHROME&&!env.CHROME_PATH&&oldHome){
  const chrome=path.join(oldHome,'ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-win64/chrome-headless-shell.exe');
  if(existsSync(chrome))env.FERRY_CHROME=chrome;
}
const sha = file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const read = file=>JSON.parse(readFileSync(path.join(folder,file),'utf8'));
const run = (rel,...args)=>execFileSync(process.execPath,[path.join(source,rel+'.mjs'),...args],
  {stdio:'inherit',env,cwd:root,windowsHide:true});
delete env.LANTERN_HTML;
run('build');
const game=read('candidate.json');
const hash=game.files['index.html'];
for(const [name,expected] of Object.entries(game.files)){
  assert.equal(sha(path.resolve(root,'release',name)),expected,'Stale release file: '+name);
}
const files = ['sailing','trip','adaptive','seasons','requests','voyage','edge','safety','harbour','story','offline','pace'];
const report={sha256:hash,paintings:game.paintings,bytes:game.bytes,suites:[]};
for(const name of files){
  console.log('Testing',name);
  const start=Date.now();
  if(name==='requests')run('test/'+name,path.resolve(root,'release/index.html'));
  else run('test/'+name);
  assert.equal(sha(path.resolve(root,'release/index.html')),hash);
  report.suites.push({name,elapsedSeconds:Math.round((Date.now()-start)/100)/10});
}
const checks=['voyage','safety/chromium','harbour','story/chromium','pace/chromium',
  ...(env.LANTERN_ENGINES||'chromium,firefox,webkit').split(',').map(e=>'offline/'+e)];
for(const key of checks){
  const qa=read('qa/'+key+'/report.json');
  assert.equal(qa.sha256,hash,key);
  assert.equal(qa.ok??qa.passed,true,key);
  assert.deepEqual(qa.errors,[],key);
  assert.deepEqual(qa.requests,[],key);
}
const edge=read('qa/edge/'+hash.slice(0,8)+'/regression/edge.json');
const residents=read('qa/residents/report.json');
assert.equal(edge.sha,hash);
assert.equal(edge.ok,true);
assert.deepEqual(edge.errors,[]);
assert.deepEqual(edge.failures,[]);
assert.equal(residents.sha256,hash);
assert.equal(residents.ok,true);
assert.deepEqual(residents.errors,[]);
const seasons=read('qa/seasons/report.json');
assert.equal(seasons.ok,true);
for(const policy of ['explore','fixed','protected']){
  for(const port of ['river','snow'])assert.equal(seasons.scenarios[policy][port].nights.length,50);
}
report.browserChecks=[...checks,'edge','residents'];
report.passed=true;
writeFileSync(path.join(folder,'acceptance.json'),JSON.stringify(report,null,2)+'\n');
console.log('PASS',hash,files.join(', '));
