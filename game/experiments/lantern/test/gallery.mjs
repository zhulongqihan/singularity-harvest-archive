// Check the installed offline exhibition against the installed game, not a copy.
import assert from 'node:assert/strict';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {root,suite,action,fileHash} from './browser.mjs';
const index=path.resolve(root,'experiments/lantern/实录.html');
const sha=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
const final=JSON.parse(readFileSync(path.join(path.dirname(index),'evidence/verification.json'),'utf8'));
assert.equal(final.html,fileHash);
await suite('gallery','chromium',async test=>{
  await test('show',async({page,record,load,q,show,snap})=>{
    await load(index);
    record.gallery=sha(index);
    record.sizes=[];
    for(const [width,height] of [[320,568],[568,320],[390,844],[1440,900]]){
      await page.setViewportSize({width,height});
      await q('#image').evaluate(i=>i.decode());
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
      for(const key of ['.start','.pack','#play'])await q(key).click({trial:true});
      await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
      record.sizes.push([width,height]);
      if(width===390||width===1440)await snap('size-'+width);
    }
    for(const link of await page.locator('a[href]').evaluateAll(a=>a.map(e=>e.href))){
      assert.ok(link.startsWith('file:'),link);
      assert.ok(existsSync(fileURLToPath(link)),link);
    }
    await q('#play').click();
    await page.waitForFunction(()=>document.querySelector('#film').currentTime>.1);
    record.segments=[];
    for(const b of await q('button[data-time]').all()){
      const t=Number(await b.getAttribute('data-time'));
      await b.click();
      await page.waitForFunction((t)=>{
        const v=document.querySelector('#film');
        return v.readyState>=2&&!v.paused&&!v.seeking&&v.currentTime>t+.04&&v.currentTime<t+2;
      },t);
      record.segments.push(t);
    }
    assert.equal(record.segments.length,5);
    record.seconds=await q('#film').evaluate(v=>{v.pause();return v.duration});
    assert.ok(Math.abs(record.seconds-final.film.seconds)<.04);
    record.images=[];
    for(const group of await q('[data-group]').all()){
      await group.click();
      for(const item of await q('.choices button').all()){
        await item.click();
        const img=await q('#image').evaluate(async i=>{await i.decode();return [i.src,i.naturalWidth,i.naturalHeight]});
        const file=fileURLToPath(img[0]),name=path.basename(file),expected=final.screens[name];
        assert.equal(sha(file),expected.sha256);
        assert.deepEqual(img.slice(1),[expected.width,expected.height]);
        assert.equal(await q('#original').evaluate(a=>a.href),img[0]);
        record.images.push(name);
      }
    }
    assert.deepEqual(record.images.slice().sort(),Object.keys(final.screens).sort());
    const pending=page.waitForEvent('download');
    await q('.pack').click();
    const archive=await pending;
    record.zip=sha(await archive.path());
    assert.equal(record.zip,final.zip.sha256);
    await q('.start').click();
    await show(action('prologue'));
    assert.equal(page.url(),pathToFileURL(path.join(root,'release/index.html')).href);
    await q(action('prologue')).click();
    await show('#passage[data-phase="ready"]');
    await snap('entered');
  });
});
