// VERIFY-BREAK 07 — D10: canvas-only pixel motion in a paused, damaged raid (reduce vs no-preference).
// Shortcuts: raid paused via __pw; DOM overlays hidden (test-only CSS) so only the Pixi canvas is compared.
import { openGame, clickButton, waitForScreen, waitForRaid, clickNode, readState, errorSummary, shot } from '../../lib.mjs';
async function diff(page, a, b) {
  return page.evaluate(async ([a64, b64]) => {
    const load = (s) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = 'data:image/png;base64,' + s; });
    const [ia, ib] = await Promise.all([load(a64), load(b64)]); const w = ia.width, h = ia.height;
    const get = (im) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, w, h).data; };
    const da = get(ia), db = get(ib); let n = 0;
    for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 24) n++;
    return n;
  }, [a.toString('base64'), b.toString('base64')]);
}
for (const mode of ['reduce', 'no-preference']) {
  const { page, errors, close } = await openGame({ seed: { core: 5, credits: 10000, raidsPlayed: 3, best: { porch: 3, doors: 3 } }, reducedMotion: mode });
  await clickButton(page, 'The Map'); await waitForScreen(page, 'map');
  await clickButton(page, '1. Porch Light'); await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now'); await waitForRaid(page, 'attack');
  const b = (await readState(page)).raid.targets.find((n) => n.kind === 'border').id;
  for (let i = 0; i < 3; i++) { await clickNode(page, b); await page.waitForTimeout(1500); }
  await page.waitForTimeout(2500);
  await page.evaluate(() => { window.__pw.game.raid.paused = true; window.__pw.game.changed(); });
  await page.addStyleTag({ content: 'body *:not(canvas):not(.stage):not(.app):not(main):not(#root){visibility:hidden !important}' });
  await page.waitForTimeout(400);
  const st = await readState(page);
  const f = [];
  for (let i = 0; i < 6; i++) { f.push(await page.screenshot()); await page.waitForTimeout(110); }
  const d = []; for (let i = 1; i < f.length; i++) d.push(await diff(page, f[0], f[i]));
  const flick = await page.evaluate(() => window.__pw.game.raid.sim.nodes.filter((n) => n.unreachableTicks > 0 && n.alive && !n.breached).length);
  await shot(page, `verify-break/d10-attack-paused-${mode}.png`);
  console.log(JSON.stringify({ mode, paused: st.raid.paused, tick: st.raid.tick, outage: st.raid.outagePct, flickeringNodes: flick, canvasPxChangedVsFirst: d }));
  console.log(errorSummary(errors));
  await close();
}
