// Actual animation timestamps while moving the mouse and while the boat sails.
// One browser and one page at a time. No screenshots or devtools tracing in samples.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {suite, action, straight, school, theatre} from './browser.mjs';
const rounded = n=>Math.round(100*n)/100;
function stats(values) {
  const deltas = values.slice(1).map((t,i)=>t-values[i]).sort((a,b)=>a-b);
  const p = ratio=>rounded(deltas[Math.floor((deltas.length-1)*ratio)]);
  const ms = values.at(-1)-values[0];
  assert.ok(deltas.length>24 && ms>500,'empty animation sample');
  return {seconds:rounded(ms/1000),frames:values.length,fps:rounded(deltas.length*1000/ms),
    medianMs:p(.5),p95Ms:p(.95),p99Ms:p(.99),over25:deltas.filter(x=>x>25).length,over50:deltas.filter(x=>x>50).length};
}
await suite('pace','chromium',async test=>{
  for(const [width,height,scale,light] of [[1280,720,1,false],[390,844,2,false],[1920,1080,1,false],[1920,1080,1,true]]){
    const name=width+'x'+height+'-'+(light?'light':'normal');
    await test(name,async({page,load,show,click,phase,record,drag,q})=>{
      const start=performance.now();
      await load();
      await show(action('prologue'));
      record.coverMs=rounded(performance.now()-start);
      if(light){
        await click('settings');
        await click('opt.light');
        await q('#dialog .endrow [data-a="close"]').click();
      }
      const clock=async()=>page.evaluate(()=>{
        const list=window.frameSamples=[];
        requestAnimationFrame(function record(t){
          if(list===window.frameSamples){ list.push(t); requestAnimationFrame(record); }
        });
      });
      const sample=async label=>{
        const values=await page.evaluate(()=>{const v=window.frameSamples;window.frameSamples=null;return v});
        record[label]=stats(values);
      };
      const enter=performance.now();
      await click('prologue');
      await phase(1,'ready');
      record.readyMs=rounded(performance.now()-enter);
      await drag(straight);
      await phase(1,'dawn');
      await click('advance');
      await phase(2,'ready');
      await drag(school);
      await phase(2,'dawn');
      await click('advance');
      await phase(3,'ready');
      await click('switch-pilot');
      // The third night renders both hulls' projected paths on top of a wake.
      await clock();
      await drag(theatre,true);
      await page.waitForTimeout(1250);
      await sample('held');
      await clock();
      await page.mouse.up();
      await phase(3,'dawn');
      await sample('sailing');
      await click('advance');
      await show('#game');
      const b = await q('#game').boundingBox();
      const pt = (x,y)=>b.width>b.height?[b.x+x*b.width/1120,b.y+y*b.height/630]:
        [b.x+(1-y/630)*b.width,b.y+x*b.height/1120];
      await page.mouse.move(...pt(290,339));
      await page.waitForTimeout(350);
      await clock();
      await page.mouse.down();
      for(let i=1;i<=56;i++) {
        await page.mouse.move(...pt(290+i*6,339-i*.53));
        await page.waitForTimeout(23);
      }
      await page.mouse.up();
      await page.waitForTimeout(1270);
      await sample('fourth');
      record.timer=await q('#timer').innerText();
      assert.ok(parseFloat(record.timer)<20);
      console.log(name, 'fps', ['held','sailing','fourth'].map(k=>record[k].fps).join(' / '));
    },{viewport:{width,height},deviceScaleFactor:scale});
  }
});
