// VERIFY-BREAK 06 — D10: what still moves on the Home board and raid scout under reducedMotion: 'reduce'?
import { openGame, clickButton, waitForScreen, waitForRaid, errorSummary, SHOTS } from '../../lib.mjs';
import path from 'node:path';
const { page, errors, close } = await openGame({ seed: { core: 5, credits: 10000, raidsPlayed: 3, best: { porch: 3, doors: 3 } }, reducedMotion: 'reduce' });
await page.waitForTimeout(800);
const c = await page.locator('.stage canvas').first().boundingBox();
console.log('home canvas box', JSON.stringify(c));
for (let i = 0; i < 3; i++) {
  await page.screenshot({ path: path.join(SHOTS, `verify-break/d10-reduce-home-strip-${i}.png`), clip: { x: c.x + 1120, y: c.y + 390, width: 160, height: 280 } });
  await page.waitForTimeout(300);
}
await clickButton(page, 'The Map'); await waitForScreen(page, 'map');
await clickButton(page, '2. Two Doors'); await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
await page.evaluate(() => { window.__pw.game.raid.paused = true; window.__pw.game.changed(); });
await page.waitForTimeout(500);
const r = await page.locator('.stage canvas').first().boundingBox();
for (let i = 0; i < 3; i++) {
  await page.screenshot({ path: path.join(SHOTS, `verify-break/d10-reduce-scout-spot-${i}.png`), clip: { x: r.x + 500, y: r.y + 10, width: 140, height: 60 } });
  await page.waitForTimeout(300);
}
console.log('raid canvas box', JSON.stringify(r), 'labels near', await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return e.children.length === 0 && b.width && b.x < 700 && b.right > 500 && b.y < 90 && e.innerText?.trim(); }).map((e) => e.innerText.trim().slice(0, 40))));
console.log(errorSummary(errors));
await close();
