import { chromium } from 'playwright';
const browser=await chromium.launch({headless:true,executablePath:(process.env.FERRY_CHROME || (process.env.LOCALAPPDATA ? process.env.LOCALAPPDATA + '/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-win64/chrome-headless-shell.exe' : undefined))});
for (const viewport of [{width:1440,height:900},{width:390,height:844}]) {
 const page=await browser.newPage({viewport});
 await page.goto('http://127.0.0.1:5173/',{waitUntil:'networkidle'});
 await page.screenshot({path:`experiments/market-v2/route-${viewport.width}.png`,fullPage:false});
 await page.getByRole('button',{name:'三晚试航'}).click();
 await page.waitForTimeout(300);
 await page.screenshot({path:`experiments/market-v2/route-active-${viewport.width}.png`,fullPage:false});
 console.log(viewport, await page.locator('[data-phase]').getAttribute('data-phase'), await page.locator('[data-field=route-title]').textContent(), await page.locator('[data-field=route-preview]').textContent());
 await page.getByRole('button',{name:'返回主界面'}).click();
 console.log('back', await page.locator('[data-phase]').getAttribute('data-phase'));
 await page.close();
}
await browser.close();
