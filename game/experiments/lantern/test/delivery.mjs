// Final gate for this workspace. All artefacts must describe the same HTML,
// including the restarted browser, portable package and frame-by-frame film.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const here=path.join(root,'experiments/lantern');
const work=path.join(root,'output/lantern');
const out=path.join(here,'evidence');
const file=(base,rel)=>fs.readFileSync(path.join(base,rel));
const hash=buf=>createHash('sha256').update(buf).digest('hex');
const read=(rel,base=work)=>JSON.parse(file(base,rel).toString('utf8').replace(/^\uFEFF/,''));
const html=hash(file(root,'release/index.html'));
const files=read('release.json').files;
assert.equal(html,files['index.html']);
assert.deepEqual(files,read('candidate.json').files);
for(const [name,sum] of Object.entries(files)) {
  assert.equal(hash(file(root,'release/'+name)),sum);
  assert.equal(hash(file(work,'candidate/'+name)),sum);
}
assert.equal(read('acceptance.json').sha256,html);
assert.equal(read('acceptance.json').passed,true);
const zip=read('portable.json');
assert.equal(hash(file(root,'release/'+zip.name)),zip.zipSha256);
assert.equal(zip.files['index.html'],html);
assert.equal(hash(file(root,zip.unpacked)),html);
const film=read('film/render/verified.json');
const clip=read('film/render/clip.json');
assert.equal(clip.htmlSha256,html);
assert.equal(film.htmlSha256,html);
assert.equal(clip.frames,film.decodedFrames);
assert.ok(film.decodedSamples>=clip.sfx.samples&&clip.sfx.peak>0);
assert.deepEqual(clip.requests,[]);assert.deepEqual(clip.errors,[]);
assert.equal(hash(file(out,'临江四夜.mp4')),film.sha256);
const old=read('experiments/last-ferry/evidence/delivery.json',root);
assert.equal(old.game,hash(file(root,'experiments/last-ferry/末班渡.html')));
assert.equal(old.originals,14);
assert.equal(old.previous.originalProject,53);
assert.equal(old.previous.priorReview,697);
for(const rel of ['output/review-20261226/baseline.json','output/last-ferry/preserve.json']){
  const entries=read(rel,root);
  for(const row of entries){
    assert.ok(path.resolve(row.Path).toLowerCase().startsWith(path.resolve(root).toLowerCase()+path.sep));
    assert.equal(hash(fs.readFileSync(row.Path)),row.Hash.toLowerCase(),row.Path);
  }
}
const status=execFileSync('git',['--no-optional-locks','status','--porcelain','--untracked-files=all','--','src','public','docs/screenshots'],{cwd:root,encoding:'utf8',windowsHide:true});
assert.equal(status.trim(),'');
function result(id){
  const qa=read('qa/'+id+'/report.json');
  assert.equal(qa.sha256,html,id);
  assert.equal(qa.ok??qa.passed,true,id);
  assert.deepEqual(qa.errors,[],id);
  if('requests' in qa)assert.deepEqual(qa.requests,[],id);
  return qa;
}
const engines=['chromium','firefox','webkit'];
const browsers=engines.map(engine=>{
  const {cases,version}=result('offline/'+engine);
  assert.equal(cases[0].images.length,14);
  assert.ok(cases[1].legacyLinks);
  return {engine,version,checks:cases.map(c=>c.name)};
});
const portable=result('portable/chromium');
assert.equal(path.resolve(portable.target),path.resolve(root,zip.unpacked));
const safety=result('safety/chromium'),story=result('story/chromium').cases[0],voyage=result('voyage');
assert.equal(story.undo,true);
assert.equal(voyage.contexts.length,5);
const seasons=read('qa/seasons/report.json');
assert.equal(seasons.ok,true);
const longPlay={};
for (const [strategy,ports] of Object.entries(seasons.scenarios)){
  const rows=longPlay[strategy]={};
  for(const [port,record] of Object.entries(ports)){
    assert.equal(record.nights.length,50);
    const {attempts,noLanding,crewChanges,requestImproved,withTransfer,allDirect,allPairsDirect,distinctNetworks,distinctPassengerStates}=record;
    rows[port]={attempts,noLanding,crewChanges,requestImproved,withTransfer,allDirect,allPairsDirect,distinctNetworks,distinctPassengerStates,
      alternatives:Object.fromEntries(Object.entries(record.checkpoints||{}).map(([k,r])=>[k,r.outcomes?.length]))};
  }
}
const harbour=result('harbour'),pace=result('pace/chromium'),residents=result('residents');
const edge=read('qa/edge/'+html.slice(0,8)+'/regression/edge.json');
assert.equal(edge.sha,html);assert.ok(edge.ok);assert.deepEqual(edge.failures,[]);assert.deepEqual(edge.errors,[]);
const pictures = {
  '雪港近路':'residents/short-snow-mobile','临江近路':'residents/short-river-dispatch',
  '渡口':'voyage/stable-lu-home','第一夜':'voyage/stable-lu-1-ready','第三夜陆师傅':'voyage/stable-lu-3-held',
  '第三夜云姨':'voyage/stable-lu-3-held-yun','竖屏':'voyage/touch-3-dawn','排班':'story/chromium/keeper-two-choices',
  '换船':'story/chromium/keeper-changing','抵达':'story/chromium/keeper-show','收灯':'story/chromium/keeper-sunrise',
  '雪港':'harbour/snow-preview','票根':'harbour/ticket','经典版':'offline/chromium/classic-live'
};
const previous=fs.existsSync(path.join(out,'verification.json'))?read('verification.json',out).screens:{};
const screens={};
for(const [name,from] of Object.entries(pictures)){
  if(from.startsWith('residents/'))assert.ok(residents.shots.includes(from.slice('residents/'.length)),from);
  const data=file(work,'qa/'+from+'.png');
  assert.equal(data.toString('ascii',1,4),'PNG');
  const key=name+'.png',dest=path.join(out,key);
  screens[key]={width:data.readUInt32BE(16),height:data.readUInt32BE(20),sha256:hash(data)};
  if(fs.existsSync(dest)){
    const saved=hash(fs.readFileSync(dest));
    assert.ok([previous?.[key]?.sha256,screens[key].sha256].includes(saved),key+' changed locally');
  }
  fs.writeFileSync(dest,data);
  assert.equal(hash(fs.readFileSync(dest)),screens[key].sha256);
}
const summary={
  html,bytes:read('release.json').bytes,zip:{file:zip.name,bytes:zip.bytes,sha256:zip.zipSha256,opened:portable.ok},
  film:{frames:clip.frames,width:clip.width,height:clip.height,seconds:clip.seconds,fps:clip.fps,verified:film},
  protected:{...old.previous,originals:old.originals,sha256:old.game,sourceClean:true},
  art:read('release.json').paintings,browsers,checks:read('acceptance.json').suites,
  routeComparison:voyage.sameStroke,branches:voyage.contexts.map(c=>({name:c.name,night4:c.handoff})),
  gestures:edge.samples.length,storageAndControls:safety.cases.map(c=>c.name),longPlay,
  story,flights:harbour.nights,retirements:harbour.retire,cover:harbour.restoredCover,
  badFiles:harbour.rejected.length,passengerScreens:residents.shots.length,
  performance:pace.cases.map(({name,coverMs,held,sailing,fourth})=>({name,coverMs,held,sailing,fourth})),screens
};
for(const document of ['README.md','验收.md']){
  const md=file(here,document).toString('utf8');
  for(const match of md.matchAll(/\]\(([^)]+)\)/g)){
    const ref=match[1].split('#')[0];
    if(!ref || /^(?:https?:|evidence\/verification.json$)/.test(ref))continue;
    assert.ok(fs.existsSync(path.resolve(here,ref)),document+' missing '+ref);
  }
}
fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(summary,null,2)+'\n');
console.log('Verified',html,zip.bytes,'ZIP bytes,',clip.frames,'film frames,',Object.keys(screens).length,'captured screens.');
