// VERIFY-BREAK 05 — C8 out-of-lot debug: where does the ghost land and what does the game refuse?
import { openGame, clickButton, waitForScreen, selectBuild, shot, errorSummary } from '../../lib.mjs';
const { page, errors, close } = await openGame({ seed: { core: 5, credits: 10000, raidsPlayed: 3, best: { porch: 3 } } });
await clickButton(page, 'Edit network'); await waitForScreen(page, 'editor');
await selectBuild(page, 'router');
const box = await page.locator('.stage canvas').boundingBox();
// Zoom out with the real mouse wheel so the lot edge is on screen.
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(80); }
console.log('cam', JSON.stringify(await page.evaluate(() => window.__pw.stage.cam)));
for (const tx of [44, 47.5, 48.2, 49]) {
  const pt = await page.evaluate(([x]) => window.__pw.stage.tileScreen(x, 30), [tx]);
  await page.mouse.move(box.x + pt.x, box.y + pt.y); await page.waitForTimeout(120);
  const dbg = await page.evaluate(() => { const st = window.__pw.stage; const g = window.__pw.game; const s = 2; const t = [Math.floor(st.mouse.wx / 20 - s / 2 + 0.5), Math.floor(st.mouse.wy / 20 - s / 2 + 0.5)]; return { mouse: { ...st.mouse }, ghost: t, refusal: g.placementRefusal('router', t[0], t[1]) }; });
  await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(200);
  const res = await page.evaluate(() => ({ toasts: window.__pw.game.toasts.map((t) => t.text), nodes: window.__pw.game.ed.layout.nodes.length }));
  console.log(JSON.stringify({ tx, inCanvas: pt.x < box.width && pt.y < box.height, pt, ...dbg, ...res }));
  if (tx === 48.2) await shot(page, 'verify-break/c8-out-of-lot.png');
}
console.log(errorSummary(errors));
await close();
