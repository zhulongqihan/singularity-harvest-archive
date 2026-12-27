import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';

const qaDir=path.resolve(new URL('.',import.meta.url).pathname.replace(/^\/(\w):/,'$1:'));
const repoRoot=path.resolve(qaDir,'..','..','..');
const entry=path.resolve(qaDir,'..','prototype-v2','index.html');
const out=path.join(qaDir,'qa-v3-result.json');
const result={status:'NOT_READY',entry,checks:[],paths:[],warnings:[],errors:[],network:[]};
const check=(id,ok,detail)=>{result.checks.push({id,ok,detail});if(!ok)throw new Error(id+': '+detail)};
const write=()=>fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n','utf8');
const has=(text,re)=>String(text).match(re)?.[1]??null;
const overlap=(a,b)=>!(a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom);

try{
  check('isolated-path',entry.toLowerCase().startsWith(path.resolve(repoRoot,'experiments','market-v2').toLowerCase()),entry);
  check('entry-exists',fs.existsSync(entry),entry);
  const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{cwd:repoRoot,encoding:'utf8',windowsHide:true}).trim();
  const formalDiff=[git('status','--porcelain','--untracked-files=all','--','src','public'),
    git('diff','HEAD','--name-only','--','experiments/last-ferry')].filter(Boolean).join('\n');
  check('formal-diff-empty',formalDiff.length===0,formalDiff||'clean');
  result.status='READY';
}catch(error){result.errors.push(error.message);write();console.error(JSON.stringify(result,null,2));process.exitCode=2;}
if(result.status==='NOT_READY')process.exit();

const executable=process.env.FERRY_CHROME;
const browser=await chromium.launch({headless:true,executablePath:executable&&fs.existsSync(executable)?executable:undefined,args:['--disable-crash-reporter','--disable-breakpad','--disable-component-update','--no-first-run','--disable-extensions']});
try{
  const context=await browser.newContext({offline:true,viewport:{width:1280,height:720},locale:'zh-CN'});
  const page=await context.newPage();
  page.on('pageerror',e=>result.errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')result.errors.push(e.text())});
  page.on('request',r=>{if(/^https?:/i.test(r.url()))result.network.push(r.url())});
  await page.goto(pathToFileURL(entry).href); await page.waitForTimeout(350);
  const points=await page.evaluate(()=>window.__marketV2Test.points());
  const box=await page.locator('#game').boundingBox();
  const screen=p=>({x:box.x+p.x*box.width,y:box.y+p.y*box.height});
  const snapshot=()=>page.evaluate(()=>window.__marketV2Test.snapshot());
  const reset=async()=>{await page.evaluate(()=>window.__marketV2Test.reset());await page.waitForTimeout(350)};
  const click=async(selector)=>{await page.locator(selector).click();await page.waitForTimeout(250)};
  async function mousePath(name,pts){
    const first=screen(pts[0]); await page.mouse.move(first.x,first.y); await page.mouse.down();
    for(const p of pts.slice(1)){const q=screen(p);await page.mouse.move(q.x,q.y,{steps:5});}
    const preview=(await page.locator('#preview').innerText()).trim();
    const before=await snapshot(); await page.mouse.up(); await page.waitForTimeout(350); const after=await snapshot();
    const row={name,preview,before,after}; result.paths.push(row); return row;
  }
  const night1Path=[points.start,{x:.31,y:.68},{x:.49,y:.55},points.target1];
  const failPath=[points.start,{x:.15,y:.18},points.target1];
  const adventurePath=[points.start,{x:.20,y:.98},{x:.47,y:.57},{x:.78,y:.75},{x:.65,y:.45},points.target2];
  const runNight1Success=async()=>{await reset();const row=await mousePath('night1-success',night1Path);check('night1-success-state',row.after.phase==='morning1'&&row.after.night1.done&&row.after.night1.path.length>2,JSON.stringify(row));check('night1-success-preview',/2\s*\/\s*2/.test(row.preview)&&/灯塔/.test(row.preview),row.preview);await click('#continue-night2');check('night2-open', (await snapshot()).phase==='night2',JSON.stringify(await snapshot()));};

  await reset();
  const failed=await mousePath('night1-failure',failPath);
  check('night1-failure-state',failed.after.phase==='night1'&&!failed.after.night1.done&&!failed.after.morningChange,JSON.stringify(failed));
  check('night1-failure-preview',/0\s*\/\s*2/.test(failed.preview),failed.preview);

  await runNight1Success();
  const stable=await mousePath('night2-stable',points.oldWake);
  check('night2-stable-preview',/稳定线/.test(stable.preview)&&/灯塔/.test(stable.preview),stable.preview);
  check('night2-stable-state',stable.after.phase==='morning2'&&stable.after.night2.done&&stable.after.night2.route==='stable',JSON.stringify(stable));
  check('night2-stable-tradeoff',stable.after.night2.stars===2&&stable.after.night2.risk==='低',JSON.stringify(stable.after.night2));
  await click('#keep-stable'); const stableNext=await snapshot();
  check('night2-stable-saved',stableNext.phase==='night3'&&stableNext.night2.savedRoute==='stable',JSON.stringify(stableNext));

  await runNight1Success();
  const adventure=await mousePath('night2-adventure',adventurePath);
  check('night2-adventure-preview',/冒险线/.test(adventure.preview)&&/灯塔/.test(adventure.preview),adventure.preview);
  check('night2-adventure-state',adventure.after.phase==='morning2'&&adventure.after.night2.done&&adventure.after.night2.route==='adventure',JSON.stringify(adventure));
  check('night2-adventure-tradeoff',adventure.after.night2.stars===3&&adventure.after.night2.risk==='高',JSON.stringify(adventure.after.night2));
  await click('#keep-adventure'); const adventureNext=await snapshot();
  check('night2-adventure-saved',adventureNext.phase==='night3'&&adventureNext.night2.savedRoute==='adventure'&&/新航迹/.test(adventureNext.nextNightChange),JSON.stringify(adventureNext));

  await runNight1Success();
  await mousePath('night2-stable-for-night3',points.oldWake); await click('#keep-stable');
  check('night3-open',(await snapshot()).phase==='night3',JSON.stringify(await snapshot()));
  await click('#pilot-lu'); const lu=await mousePath('night3-lu',points.thirdLine);
  check('night3-lu-preview',/陆师傅/.test(lu.preview)&&/戏台/.test(lu.preview),lu.preview);
  check('night3-lu-state',lu.after.phase==='done'&&lu.after.night3.lu?.destination==='戏台',JSON.stringify(lu));

  await click('#restart'); await runNight1Success(); await mousePath('night2-stable-for-yun',points.oldWake); await click('#keep-stable');
  await click('#pilot-yun'); const yun=await mousePath('night3-yun',points.thirdLine);
  check('night3-yun-preview',/云姨/.test(yun.preview)&&/菜场/.test(yun.preview),yun.preview);
  check('night3-yun-state',yun.after.phase==='done'&&yun.after.night3.yun?.destination==='菜场',JSON.stringify(yun));
  check('night3-same-input',JSON.stringify(lu.after.night3.path.map(p=>[+p.x.toFixed(3),+p.y.toFixed(3)]))===JSON.stringify(yun.after.night3.path.map(p=>[+p.x.toFixed(3),+p.y.toFixed(3)])),'same path submitted');
  check('night3-different-answer',lu.after.night3.lu.destination!==yun.after.night3.yun.destination,JSON.stringify({lu:lu.after.night3.lu,yun:yun.after.night3.yun}));

  const key=yun.after.saveKey;check('isolated-save-key',key==='singularity:market-v2:prototype-v2:1',key);check('formal-key-not-used',!JSON.stringify(yun.after).includes('singularity:last-ferry:harbours:1'),JSON.stringify(yun.after));

  const mobile=await browser.newPage({viewport:{width:390,height:844}}); mobile.on('pageerror',e=>result.errors.push('mobile:'+e.message)); mobile.on('console',e=>{if(e.type()==='error')result.errors.push('mobile:'+e.text())}); mobile.on('request',r=>{if(/^https?:/i.test(r.url()))result.network.push(r.url())});
  await mobile.goto(pathToFileURL(entry).href);await mobile.waitForTimeout(350);
  const mobileInfo=await mobile.evaluate(()=>{
    const c=document.querySelector('#game'),r=c.getBoundingClientRect(),target=window.__marketV2Test.points().target1,q={x:r.left+target.x*r.width,y:r.top+target.y*r.height};
    const names=['#guide','#hud','#hint','#legend','#pilot-switch']; const rects=names.map(s=>{const e=document.querySelector(s);if(!e)return null;const z=e.getBoundingClientRect();const visible=getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden';return{selector:s,visible,left:z.left,top:z.top,right:z.right,bottom:z.bottom}}).filter(Boolean);
    const pointCovered=rects.some(z=>z.visible&&q.x>=z.left&&q.x<=z.right&&q.y>=z.top&&q.y<=z.bottom);
    const hint=rects.find(z=>z.selector==='#hint'),legend=rects.find(z=>z.selector==='#legend');
    return{viewport:[innerWidth,innerHeight],target:q,pointCovered,hintLegendOverlap:hint&&legend&&!(hint.right<=legend.left||hint.left>=legend.right||hint.bottom<=legend.top||hint.top>=legend.bottom),rects};
  });
  result.mobile=mobileInfo;check('mobile-target-unobstructed',!mobileInfo.pointCovered,JSON.stringify(mobileInfo));if(mobileInfo.hintLegendOverlap)result.warnings.push('mobile-hint-legend-overlap');await mobile.close();
  check('no-page-errors',result.errors.length===0,result.errors.join(' | '));check('no-external-network',result.network.length===0,result.network.join(' | '));
  result.status=result.warnings.length?'PASS_WITH_WARNINGS':'PASS';await context.close();
}catch(error){result.status='FAIL';result.errors.push(error.message);}finally{await browser.close();write();}
if(result.status==='PASS'||result.status==='PASS_WITH_WARNINGS')console.log(JSON.stringify(result,null,2));else{console.error(JSON.stringify(result,null,2));process.exitCode=1;}
