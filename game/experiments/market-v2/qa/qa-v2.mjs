import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';

const qaDir=path.resolve(new URL('.',import.meta.url).pathname.replace(/^\/(\w):/,'$1:'));
const repoRoot=path.resolve(qaDir,'..','..','..');
const entry=path.resolve(qaDir,'..','prototype','index.html');
const out=path.join(qaDir,'qa-v2-result.json');
const result={status:'NOT_READY',entry,paths:[],checks:[],errors:[],network:[],warnings:[]};
const check=(id,ok,detail)=>{result.checks.push({id,ok,detail});if(!ok)throw new Error(id+': '+detail)};
const write=()=>fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n','utf8');

try{
  check('isolated-path',path.resolve(entry).toLowerCase().startsWith(path.resolve(repoRoot,'experiments','market-v2').toLowerCase()),entry);
  check('entry-exists',fs.existsSync(entry),entry);
  const formalDiff=execFileSync('git',['--no-optional-locks','diff','--name-only','--','src','experiments/last-ferry'],{cwd:repoRoot,encoding:'utf8',windowsHide:true}).trim();
  check('formal-diff-empty',formalDiff.length===0,formalDiff||'clean');
  result.status='READY';
}catch(error){result.status='NOT_READY';result.errors.push(error.message);write();console.error(JSON.stringify(result,null,2));process.exitCode=2;}

if(result.status==='NOT_READY')process.exit();
const executable=process.env.FERRY_CHROME;
const browser=await chromium.launch({headless:true,executablePath:executable&&fs.existsSync(executable)?executable:undefined,args:['--disable-crash-reporter','--disable-breakpad','--disable-component-update','--no-first-run','--disable-extensions']});
try{
  const context=await browser.newContext({offline:true,viewport:{width:1280,height:720},locale:'zh-CN'});
  const page=await context.newPage();
  page.on('pageerror',e=>result.errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')result.errors.push(e.text())});
  page.on('request',r=>{if(/^https?:/i.test(r.url()))result.network.push(r.url())});
  await page.goto(pathToFileURL(entry).href); await page.waitForTimeout(250);
  const box=await page.locator('#game').boundingBox();
  const points=await page.evaluate(()=>window.__marketV2Test.points());
  const screen=p=>({x:box.x+p.x*box.width,y:box.y+p.y*box.height});
  const waitStable=async()=>{await page.waitForTimeout(350);};
  const snapshot=()=>page.evaluate(()=>window.__marketV2Test.snapshot());
  const reset=async()=>{await page.evaluate(()=>window.__marketV2Test.reset());await waitStable();};
  const runPath=async(name,pts,expectSuccess)=>{
    await reset();
    const first=screen(pts[0]); await page.mouse.move(first.x,first.y); await page.mouse.down();
    for(const p of pts.slice(1,-1)){const q=screen(p);await page.mouse.move(q.x,q.y,{steps:5});}
    const beforeUp=await snapshot();
    const last=screen(pts.at(-1)); await page.mouse.move(last.x,last.y,{steps:5});
    const preCommit=await snapshot(); await page.mouse.up(); await waitStable(); const after=await snapshot();
    const morningVisible=await page.locator('#morning-consequence').isVisible().catch(()=>false);
    const row={name,expectSuccess,beforeUp,preCommit,after,morningVisible}; result.paths.push(row);
    check(name+'-real-pointer',preCommit.previewStars===after.previewStars&&preCommit.arrival===after.arrival,JSON.stringify(row));
    if(expectSuccess){check(name+'-success',after.previewStars>=after.objectiveStars&&after.arrival&&morningVisible,JSON.stringify(row));}
    else{check(name+'-failure',after.previewStars<after.objectiveStars&&!morningVisible,JSON.stringify(row));}
  };
  await runPath('miss-target',[points.start,{x:.15,y:.18},points.target],false);
  await runPath('two-stars-to-lighthouse',[points.start,...points.stars,points.target],true);
  check('two-different-paths',result.paths.length===2&&result.paths[0].name!==result.paths[1].name,'real pointer paths recorded');
  const third=await page.locator('[data-testid="night-three"],#night-three,[data-role="third-night"]').count();
  if(!third)result.warnings.push('third-night-role-choice-not-implemented-in-market-v2-prototype');
  check('no-page-errors',result.errors.length===0,result.errors.join(' | '));
  check('no-external-network',result.network.length===0,result.network.join(' | '));
  result.thirdNight=third>0?'present':'not-implemented'; result.status=result.warnings.length?'PASS_WITH_WARNINGS':'PASS'; await context.close();
}catch(error){result.status='FAIL';result.errors.push(error.message);}finally{await browser.close();write();}
if(result.status==='PASS'||result.status==='PASS_WITH_WARNINGS')console.log(JSON.stringify(result,null,2));else{console.error(JSON.stringify(result,null,2));process.exitCode=1;}
