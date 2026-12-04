import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const dir = '/Users/jeremiahwindle/Documents/web/peeringwar/playtest/shots/verify-combat/';
const imgs = [1,2,3,4,5,6,7].map((i) => 'data:image/png;base64,' + readFileSync(`${dir}1440-landing-scroll-${i}.png`).toString('base64'));
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1960, height: 620 } });
await p.setContent(`<body style="margin:0;background:#555;display:flex;flex-wrap:wrap;gap:6px">${imgs.map((s, i) => `<div style="position:relative"><img src="${s}" width="480"><b style="position:absolute;left:4px;top:2px;color:#f0f">${i+1}</b></div>`).join('')}</body>`);
await p.screenshot({ path: dir + 'landing-scroll-sheet.png', fullPage: true }); await b.close();
