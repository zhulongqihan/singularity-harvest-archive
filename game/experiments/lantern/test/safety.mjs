// Replay captured gestures to build the two independent save files. Faults are
// injected into browser storage only. Never fast-forward scenes or call the app.
import assert from 'node:assert/strict';
import {suite,action,tripKey,bookKey,straight,school,theatre} from './browser.mjs';

async function seed(page,data) {
  await page.addInitScript(obj=>{
    if(location.protocol!=='file:'||sessionStorage.getItem('seeded'))return;
    sessionStorage.setItem('seeded','1');
    for(const [k,v] of Object.entries(obj))localStorage.setItem(k,v);
  },data);
}

await suite('safety','chromium',async test=>{
  let pending, second, completed, existing;
  await test('keyboard',async({page,read,load,record,click,q,phase,show,snap,drag})=>{
    const key=page.keyboard;
    await load();
    await show(action('prologue'));
    await key.press('Space');
    await phase(1,'ready');
    await key.down('Space');
    await key.down('ArrowRight');
    await phase(1,'draw');
    await key.press('Escape');
    await key.up('ArrowRight');
    await key.up('Space');
    await phase(1,'ready');
    assert.equal(await read(tripKey),null);
    await key.down('Space');
    await key.down('ArrowRight');
    await key.down('ArrowUp');
    await page.waitForTimeout(230);
    await key.up('ArrowUp');
    await page.waitForFunction(()=>document.querySelector('#passage').dataset.dest==='3',null,{timeout:6000});
    await key.up('ArrowRight');
    await snap('held');
    await key.up('Space');
    await phase(1,'dawn');
    record.firstStroke=JSON.parse(await read(tripKey)).runs[0].points.length;
    assert.ok(record.firstStroke>10);
    await key.press('Enter');
    await phase(2,'ready');
    await drag(school);
    await phase(2,'dawn');
    second=await read(tripKey);
    await key.press('r');
    await phase(2,'ready');
    await drag([[969,278]]);
    await phase(2,'miss');
    assert.equal(await read(tripKey),second);
    await page.reload();
    await click('prologue');
    await phase(2,'dawn');
    await key.press('Enter');
    await phase(3,'ready');
    await key.press('q');
    await page.reload();
    await click('prologue');
    await phase(3,'ready');
    assert.equal(await q('#passage').getAttribute('data-role'),'1');
    // This is intentionally a straight line with the bending pilot. The
    // character alone must not force a trip to the theatre.
    await drag(straight);
    await phase(3,'dawn');
    pending=await read(tripKey);
    assert.equal(JSON.parse(pending).runs[2].dest,3);
    await key.press('r');
    await phase(3,'ready');
    await drag(theatre);
    await phase(3,'dawn');
    const b=JSON.parse(await read(tripKey));
    assert.equal(b.runs.length,3);
    assert.equal(b.runs[2].dest,5);
    await key.press('Enter');
    await show('#game');
    completed=await read(tripKey);
    existing=await read(bookKey);
    await click('home');
    await click('reopen');
    await q('#dialog .endrow [data-a="close"]').click();
    assert.equal(await read(tripKey),completed);
    await click('reopen');
    await click('restartTrip');
    await phase(1,'ready');
    assert.equal(JSON.parse(await read(tripKey)).runs.length,0);
    assert.equal(await read(bookKey),existing);
  });

  if(!pending||!existing)throw new Error('Capture of real voyages failed.');
  for (const [width,height] of [[1280,720],[320,568],[568,320]]) {
    await test('double-'+width,async({page,load,show,click,q,phase,record,snap})=>{
      await seed(page,{[tripKey]:pending});
      await load();
      const double=async selector=>{
        const b=await q(selector).boundingBox();
        assert.ok(b);
        await page.mouse.dblclick(b.x+b.width/2,b.y+b.height/2,{delay:23});
        await show('#game');
        await page.waitForTimeout(240);
        assert.equal(await q('#timer').innerText(),'20.0');
        assert.equal(await q('#dialog[open]').count(),0);
        assert.equal(await q('#wrap').isVisible(),false);
      };
      await show(action('start'));
      await double(action('start'));
      await click('home');
      await click('prologue');
      await phase(3,'dawn');
      await double('#advance');
      await snap('ready');
      await page.keyboard.down('Space');
      await show('#wrap');
      await page.keyboard.up('Space');
      await page.waitForFunction(()=>parseFloat(document.getElementById('timer').innerText)<20);
      record.normalInput=true;
    },{viewport:{width,height}});
  }
  const fixture={ [tripKey]:pending,[bookKey]:existing };
  for(const keep of [true,false]) await test(keep?'keep':'replace',async({page,load,show,click,q,phase,read,snap,record})=>{
    await seed(page,fixture);
    await load();
    await click('prologue');
    await phase(3,'dawn');
    await click('advance');
    await show('#dialog [data-a="keepSchedule"]');
    await snap('prompt');
    await q('#dialog .endrow [data-a="keepSchedule"]').waitFor();
    await page.keyboard.press('Escape');
    await q('#dialog').waitFor({state:'hidden'});
    assert.equal(await read(bookKey),existing);
    assert.equal(await read(tripKey),pending);
    await click('advance');
    await click(keep?'keepSchedule':'replaceSchedule');
    await show('#game');
    const saved=JSON.parse(await read(bookKey)).river;
    assert.equal(JSON.parse(await read(tripKey)).finished,true);
    if(keep) assert.deepEqual(saved,JSON.parse(existing).river);
    else{
      assert.deepEqual(saved.now.lines,JSON.parse(pending).runs.slice(1).map(r=>r.line));
      assert.deepEqual(saved.prev,JSON.parse(existing).river.now);
      await click('home');
      await click('morning');
      await click('undo');
      assert.deepEqual(JSON.parse(await read(bookKey)).river.now,JSON.parse(existing).river.now);
    }
    record.river=saved.now.lines.map(l=>l.ids);
  });

  await test('two-tabs',async({page,ctx,load,click,show,phase,read,record})=>{
    await seed(page,{[tripKey]:pending});
    await load();
    await click('prologue');
    await phase(3,'dawn');
    const competitor=await ctx.newPage();
    await competitor.goto(page.url());
    await competitor.locator(action('prologue')).waitFor();
    await competitor.evaluate(([k,v])=>localStorage.setItem(k,v),[tripKey,second]);
    await competitor.close();
    await page.bringToFront();
    assert.equal(await read(tripKey),second);
    await click('advance');
    await show('#game');
    assert.equal(await read(tripKey),second);
    assert.equal(await read(bookKey),null);
    record.warning=await page.locator('#toast').innerText();
    assert.match(record.warning,/窗口/);
  });

  for(const failKey of [tripKey,bookKey])await test('quota-'+failKey.split(':')[2],async({page,load,read,click,show,phase,record})=>{
    await seed(page,{[tripKey]:pending});
    await page.addInitScript(key=>{
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(this===localStorage && k===key)throw new DOMException('Full','QuotaExceededError');
        return set.call(this,k,v);
      };
    },failKey);
    await load();
    await click('prologue');
    await phase(3,'dawn');
    await click('advance');
    await show('#game');
    assert.equal(await read(tripKey),pending);
    if(failKey===bookKey)assert.equal(await read(bookKey),null);
    else assert.deepEqual(JSON.parse(await read(bookKey)).river.now.lines,JSON.parse(pending).runs.slice(1).map(r=>r.line));
    await page.reload();
    await click('prologue');
    await phase(3,'dawn');
    record.retry=true;
  });

  for(const bad of [true,false])await test(bad?'corrupt':'blocked',async({page,load,read,show,click,drag,phase,snap,record})=>{
    const broken={ [tripKey]:'{"v":77}', [bookKey]:'{"version":1,broken' };
    if(bad)await seed(page,broken);
    else await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError');}}));
    await load();
    await click('prologue');
    await show('#temporary-trip');
    await phase(1,'ready');
    await drag(straight);
    await phase(1,'dawn');
    await click('advance');
    await phase(2,'ready');
    await snap('warning');
    await click('home');
    await click('prologue');
    await phase(2,'ready');
    await click('home');
    await click('start');
    await show('#game');
    await show('#save-note');
    if(bad)for(const [k,v] of Object.entries(broken))assert.equal(await read(k),v);
    record.inMemory=true;
  },{viewport:{width:375,height:667}});
});
