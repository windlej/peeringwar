// verify-combat 06: D3 landing scroll (inner scroller) at 1440x900; C18 raid HUD at 1280x720; C15 home left column overflow at 1280x720. Seeded Core 3 for the raid/home.
import { openGame, clickButton, waitForScreen, startCampaignRaid, waitForRaid, clickNode, shot, errorSummary } from '../../lib.mjs';
const say = (t, v) => console.log(`\n### ${t}\n${typeof v === 'string' ? v : JSON.stringify(v, null, 2)}`);
const D = 'verify-combat/';
const errs = [];
{
  const { page, errors, close } = await openGame({ viewport: { width: 1440, height: 900 } });
  await page.waitForTimeout(800);
  const sc = await page.evaluate(() => { const c = [...document.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY)); return c ? { cls: c.className, sh: c.scrollHeight, ch: c.clientHeight } : { doc: document.documentElement.scrollHeight }; });
  say('scroller', sc);
  const pos = [];
  for (let i = 1; i <= 7; i++) {
    const y = await page.evaluate((i) => { const c = [...document.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY)) || document.scrollingElement; c.scrollTop = i * 900; return c.scrollTop; }, i);
    await page.waitForTimeout(500);
    await shot(page, `${D}1440-landing-scroll-${i}.png`);
    // sample background pixel colour at left gutter via canvas-free method: screenshot buffer
    const buf = await page.screenshot({ clip: { x: 20, y: 450, width: 1, height: 1 } });
    pos.push({ i, y, png: buf.length });
  }
  say('scroll positions', pos);
  errs.push(...errors); await close();
}
{
  const { page, errors, close } = await openGame({ viewport: { width: 1280, height: 720 }, seed: { core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } } });
  await waitForScreen(page, 'home');
  say('home left column', await page.evaluate(() => { const e = document.querySelector('.home-core'); const r = e.getBoundingClientRect(); return { h: r.height, bottom: r.bottom, sh: e.scrollHeight, ch: e.clientHeight, overflow: getComputedStyle(e).overflowY }; }));
  await startCampaignRaid(page, '7. Star', { army: { ping: 6, syn: 3, amp: 2 } });
  await clickNode(page, 4, { settle: 300 });
  await shot(page, `${D}1280-raid-scout.png`);
  await clickButton(page, 'Start now'); await waitForRaid(page, 'attack');
  await clickNode(page, 2, { settle: 600 });
  await shot(page, `${D}1280-raid-attack.png`);
  say('1280 controls', await page.evaluate(() => [...document.querySelectorAll('.controls button')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.innerText.replace(/\n/g, ' '), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width) }; })));
  errs.push(...errors); await close();
}
say('errors', errorSummary(errs));
