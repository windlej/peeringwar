// VERIFY-BREAK 03 — D10 pixel diff of the board over time (reduce vs no-preference); C8 retest.
// Pixels are compared in-page by decoding Playwright PNG screenshots onto a 2D canvas.
import { chromium } from 'playwright';
import {
  openGame, readState, clickButton, waitForScreen, waitForRaid, shot, errorSummary,
  rightClickNode, selectBuild, clickTile,
} from '../../lib.mjs';
import { writeFile } from 'node:fs/promises';

const out = {};
const log = (tag, obj) => { out[tag] = obj; console.log(`\n=== ${tag} ===\n` + JSON.stringify(obj)); };
const allErrors = [];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const SEED5 = { core: 5, credits: 10000, raidsPlayed: 3, best: { porch: 3, doors: 3, watch: 3 } };

async function pixelDiff(page, a, b) {
  return page.evaluate(async ([a64, b64]) => {
    const load = (s) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = 'data:image/png;base64,' + s; });
    const [ia, ib] = await Promise.all([load(a64), load(b64)]);
    const w = ia.width, h = ia.height;
    const get = (im) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, w, h).data; };
    const da = get(ia), db = get(ib);
    let n = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 24) { n++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    }
    return { changedPx: n, pct: +(100 * n / (w * h)).toFixed(3), bbox: n ? [x0, y0, x1, y1] : null };
  }, [a.toString('base64'), b.toString('base64')]);
}
async function series(page, label) {
  const loc = page.locator('.stage canvas').first();
  const f = [];
  for (let i = 0; i < 5; i++) { f.push(await loc.screenshot()); await page.waitForTimeout(230); }
  const d = [];
  for (let i = 1; i < f.length; i++) d.push(await pixelDiff(page, f[0], f[i]));
  return { label, diffsVsFirst: d };
}

for (const mode of ['reduce', 'no-preference']) {
  const { page, errors, close } = await openGame({ seed: SEED5, browser, reducedMotion: mode });
  const res = {};
  try {
    await page.waitForTimeout(800);
    res.home = await series(page, 'home');
    await clickButton(page, 'The Map'); await waitForScreen(page, 'map');
    await clickButton(page, '2. Two Doors').catch(() => clickButton(page, '1. Porch Light'));
    await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
    await page.evaluate(() => { const r = window.__pw.game.raid; r.paused = true; window.__pw.game.changed(); });
    await page.waitForTimeout(600);
    res.scoutPaused = await series(page, 'scout paused');
    await shot(page, `verify-break/d10-scout-${mode}.png`);
  } catch (e) { res.error = String(e.stack ?? e).slice(0, 400); }
  allErrors.push(...errors.map((e) => ({ s: `D10-${mode}`, ...e })));
  log(`D10 ${mode}`, res);
  await close();
}

// ---------------------------------------------------------------- C8 retest
{
  const { page, errors, close } = await openGame({ seed: SEED5, browser });
  const toasts = () => page.evaluate(() => window.__pw.game.toasts.map((t) => t.text));
  try {
    await clickButton(page, 'Edit network'); await waitForScreen(page, 'editor');
    const info = await page.evaluate(() => ({ cam: { ...window.__pw.stage.cam }, lot: window.__pw.game.ed.layout.size ?? null, canvas: (() => { const r = document.querySelector('.stage canvas').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })() }));
    await selectBuild(page, 'router');
    await clickTile(page, 21, 21); await page.waitForTimeout(250);
    const t1 = await toasts();
    await page.waitForTimeout(5000);
    const t1b = await toasts();
    // Out of the lot: aim at the last tile column so the 2x2 footprint runs past the edge.
    const edge = await page.evaluate(() => window.__pw.stage.tileScreen(47.6, 30));
    await clickTile(page, 47.6, 30); await page.waitForTimeout(250);
    const t2 = await toasts();
    const n = (await readState(page)).layout.nodes.length;
    await shot(page, 'verify-break/c8-out-of-lot.png');
    log('C8 refusal toasts', { info, edgePoint: edge, overlapToasts: t1, after5s: t1b, outOfLotToasts: t2, nodes: n });

    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    await rightClickNode(page, 1); await page.waitForTimeout(250);
    const menu = await page.evaluate(() => ({ text: document.querySelector('[role="menu"]')?.innerText.replace(/\s+/g, ' ') ?? null, items: [...document.querySelectorAll('[role="menu"] [role="menuitem"], [role="menu"] button')].map((b) => b.innerText.replace(/\s+/g, ' ')) }));
    await shot(page, 'verify-break/c8-noc-menu.png');
    const sell = page.locator('[role="menu"] [role="menuitem"], [role="menu"] button').filter({ hasText: /Sell|Delete|Remove/ }).first();
    const native = [];
    page.on('dialog', (d) => { native.push(d.message()); d.dismiss(); });
    let step1 = null, step2 = null;
    if (await sell.count()) {
      await sell.click(); await page.waitForTimeout(250);
      step1 = { noc: (await readState(page)).layout.nodes.some((x) => x.kind === 'noc'), menu: await page.evaluate(() => document.querySelector('[role="menu"], [role="alertdialog"], [role="dialog"]')?.innerText.replace(/\s+/g, ' ') ?? null), toasts: await toasts() };
      await shot(page, 'verify-break/c8-noc-confirm.png');
      const confirm = page.locator('[role="menu"] button, [role="menu"] [role="menuitem"], [role="alertdialog"] button').filter({ hasText: /Sell|Confirm|Yes|Delete/ }).first();
      if (await confirm.count()) {
        await confirm.click(); await page.waitForTimeout(250);
        step2 = { noc: (await readState(page)).layout.nodes.some((x) => x.kind === 'noc'), toasts: await toasts() };
        await page.keyboard.press('Control+z'); await page.waitForTimeout(250);
        step2.afterUndo = (await readState(page)).layout.nodes.some((x) => x.kind === 'noc');
      }
    }
    log('C8 sell only NOC', { menu, native, step1, step2 });
  } catch (e) { log('ERROR C8', String(e.stack ?? e).slice(0, 500)); await shot(page, 'verify-break/c8-error.png'); }
  allErrors.push(...errors.map((e) => ({ s: 'C8', ...e })));
  await close();
}

log('ERRORS', allErrors);
await writeFile('playtest/runs/verify-break/03-out.json', JSON.stringify(out, null, 2));
console.log('\n' + errorSummary(allErrors));
await browser.close();
