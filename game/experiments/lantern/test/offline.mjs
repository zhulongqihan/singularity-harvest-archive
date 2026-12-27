// A second opinion independent of the simulation modules. Only screen-space
// gestures, live HUD, public file contents and the browser's saved data are read.
import assert from 'node:assert/strict';
import {dirname, join} from 'node:path';
import {existsSync, readFileSync} from 'node:fs';
import {suite, target, action, tripKey, bookKey, classicKey, oldKeys, straight, school, theatre} from './browser.mjs';

const engines = (process.env.LANTERN_ENGINES || 'chromium,firefox,webkit').split(',');
for (const engine of engines) {
  await suite(target.replaceAll('\\','/').includes('/lantern/unpacked/')?'portable':'offline',engine,async test=>{
    await test('cold', async ({page,q,click,read,show,record,load,phase,drag,snap})=>{
      await load();
      await show(action('prologue'));
      assert.equal(await read(tripKey), null);
      assert.equal(await read(bookKey), null);
      const atlas = JSON.parse(readFileSync(target,'utf8').match(/<script id="media" type="application\/json">(.+?)<\/script>/)[1]);
      record.images = await page.evaluate(async art => {
        return Promise.all(Object.entries(art).map(async ([key, value])=>{
          const pic = new Image(); pic.src = value;
          await pic.decode(); return [key,pic.naturalWidth,pic.naturalHeight];
        }));
      }, atlas);
      assert.equal(record.images.length,14);
      assert.ok(record.images.every(([,w,h])=>w>120 && h>100));
      await snap('title');
      await page.keyboard.press('Enter');
      await phase(1,'ready');
      await page.keyboard.press('h');
      assert.equal(await q('#river-guide').getAttribute('aria-pressed'),'true');
      await drag(straight,true);
      await phase(1,'draw');
      await page.setViewportSize({width:400,height:780});
      await phase(1,'ready');
      await page.mouse.up();
      assert.equal(await read(tripKey), null);
      await page.setViewportSize({width:1220,height:700});
      await page.waitForFunction(()=>document.getElementById('channel').clientWidth>document.getElementById('channel').clientHeight);
      await drag(straight);
      await phase(1,'dawn');
      await snap('morning');
      await page.reload();
      await click('prologue');
      await phase(1,'dawn');
      await click('advance');
      await phase(2,'ready');
      await drag([[969,278]]);
      await phase(2,'miss');
      const first = JSON.parse(await read(tripKey));
      assert.equal(first.runs.length,1);
      await drag(school);
      await phase(2,'dawn');
      await click('advance');
      await phase(3,'ready');
      await drag(theatre,true);
      assert.equal(await q('#passage').getAttribute('data-dest'),'3');
      await page.keyboard.press('q');
      assert.equal(await q('#passage').getAttribute('data-dest'),'5');
      await snap('compare');
      await page.mouse.up();
      await phase(3,'dawn');
      const third = JSON.parse(await read(tripKey));
      record.routes = third.runs.map(r=>[r.dest,r.hits.length]);
      assert.deepEqual(record.routes,[[3,2],[3,3],[5,3]]);
      await click('advance');
      await show('#game');
      await snap('fourth');
      const now = JSON.parse(await read(bookKey)).river.now;
      assert.deepEqual(now.lines,third.runs.slice(1).map(r=>r.line));
      await click('pause');
      await q('#dialog [data-a="home"]').click();
      await page.reload();
      await show(action('start'));
      await click('morning');
      await show('#saved-lines');
      assert.deepEqual(JSON.parse(await read(bookKey)).river.now,now);
      await snap('connections');
    });

    await test('classic',async ({q,show,page,read,snap,click,load,record})=>{
      await load();
      await show(action('classic'));
      await page.evaluate(keys=>keys.forEach(k=>localStorage.setItem(k,'keep')),oldKeys);
      await click('classic');
      const game = page.frameLocator('#space-frame');
      const act = id=>game.locator('[data-act="'+id+'"]:visible');
      await act('launch').waitFor();
      await snap('title');
      for (const [width,height] of [[390,844],[844,390],[1280,720]]) {
        await page.setViewportSize({width,height});
        await act('launch').click({trial:true});
        await q('#classic [data-a="leaveClassic"]').click({trial:true});
        if(width<1200)await snap('size-'+width);
      }
      await act('launch').click();
      await game.locator('#interface[data-phase="playing"]').waitFor();
      const b=await game.locator('#space').boundingBox();
      assert.ok(b && b.height>500);
      await page.mouse.move(b.x+b.width*.45,b.y+b.height*.45);
      await page.mouse.down();
      await page.waitForTimeout(600);
      await snap('live');
      await page.mouse.up();
      await page.keyboard.press('m');
      await page.waitForFunction(k=>!!localStorage.getItem(k),classicKey);
      record.muted = JSON.parse(await read(classicKey)).muted;
      await click('leaveClassic');
      await show('#dialog[open]');
      await snap('confirm');
      await q('#dialog [data-a="close"]').last().click();
      await act('resume').waitFor();
      await act('resume').click();
      await click('leaveClassic');
      await q('#dialog [data-a="leaveClassic"]').click();
      await show('#home');
      assert.equal(await q('#space-frame').count(),0);
      for(const k of oldKeys)assert.equal(await read(k),'keep');
      assert.equal(await read(tripKey),null);
      await click('prologue');
      await show('#passage[data-phase="ready"]');
      await page.keyboard.press('Escape');
      await show('#home');
      const path = dirname(target);
      if(existsSync(join(path, 'formal/index.html'))) {
        await load(join(path,'formal/index.html'));
        await act('launch').waitFor();
        await click('leaveClassic');
        await show('#home');
        await load(join(path,'market-v2/index.html'));
        await show(action('prologue'));
        record.legacyLinks=true;
      }
    });
  });
}
