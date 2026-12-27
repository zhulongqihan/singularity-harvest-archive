import { chromium } from 'playwright';
const b=await chromium.launch({headless:true,executablePath:(process.env.FERRY_CHROME || (process.env.LOCALAPPDATA ? process.env.LOCALAPPDATA + '/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe' : undefined))});
const p=await b.newPage({viewport:{width:1440,height:900}}); await p.goto('http://127.0.0.1:5173/',{waitUntil:'networkidle'}); await p.getByRole('button',{name:'三晚试航'}).click();
const drag=async pts=>{await p.mouse.move(...pts[0]);await p.mouse.down();for(const q of pts.slice(1))await p.mouse.move(...q);await p.mouse.up();await p.waitForTimeout(100)};
await drag([[187,693],[446,612],[706,495],[1195,315]]); console.log('n1',await p.locator('[data-field=route-title]').textContent()); await p.getByRole('button',{name:'开第二夜'}).click();
await drag([[187,693],[300,640],[750,477],[1137,279]]); console.log('n2',await p.locator('[data-field=route-title]').textContent(), await p.locator('[data-field=route-preview]').textContent()); await p.getByRole('button',{name:/保留稳定线/}).click(); console.log('n3',await p.locator('[data-field=route-title]').textContent()); await p.mouse.move(187,693); await p.mouse.down(); await p.mouse.move(400,600); await p.keyboard.press('q'); await p.mouse.move(1123,351); await p.mouse.up(); console.log('done?',await p.locator('[data-field=route-title]').textContent()); await p.screenshot({path:'experiments/market-v2/route-done.png'}); await b.close();


