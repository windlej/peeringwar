// Round-2 accessibility: reflow (B10/D9/C14), reduced motion (D10), mobile regression,
// and the scout "Start now" focus hand-off.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import {
  openGame, readState, clickButton, shot, waitForScreen, waitForRaid,
  startCampaignRaid, errorSummary,
} from '../../../lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};

const rect = (page, sel) => page.evaluate((s) => {
  const e = document.querySelector(s);
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
}, sel);
const overlap = (a, b) => (a && b ? !(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y) : null);

const measureHud = (page) => page.evaluate(() => {
  const r = (s) => {
    const e = document.querySelector(s);
    if (!e) return null;
    const b = e.getBoundingClientRect();
    return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), right: +b.right.toFixed(1), bottom: +b.bottom.toFixed(1) };
  };
  const ov = (a, b) => (a && b ? !(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y) : null);
  const top = r('.hud-top'), brand = r('.topbar .mark'), help = r('.topbar .round'), bottom = r('.hud-bottom');
  return {
    vw: innerWidth, vh: innerHeight, scrollWidth: document.documentElement.scrollWidth,
    top, brand, help, bottom,
    topOverlapBrand: ov(top, brand), topOverlapHelp: ov(top, help),
    topInside: top ? top.x >= 0 && top.right <= innerWidth : null,
    bottomInside: bottom ? bottom.x >= 0 && bottom.right <= innerWidth && bottom.y >= 0 && bottom.bottom <= innerHeight : null,
    timer: r('.timer'), sev: r('.sev'), title: r('.hud-title'),
    payloads: r('.payloads'), borders: r('.border-list'), controls: r('.controls'),
  };
});

const { page, errors, close } = await openGame({ seed: true });
try {
  // ---------- B10: HUD at the claimed widths ----------
  const sizes = [
    [720, 450], [960, 600], [1100, 700], [1180, 720], [1280, 720], [1440, 900],
  ];
  out.hud = {};
  for (const [w, h] of sizes) {
    const g = await openGame({ seed: true, viewport: { width: w, height: h } });
    try {
      await startCampaignRaid(g.page, '1. Porch Light');
      const scout = await measureHud(g.page);
      if (w === 720) await shot(g.page, 'accessibility/r2-raid-scout-720x450.png');
      await g.page.getByRole('button', { name: /Start now/ }).click();
      await waitForRaid(g.page, 'attack');
      await sleep(250);
      const attack = await measureHud(g.page);
      if (w === 720) await shot(g.page, 'accessibility/r2-raid-attack-720x450.png');
      if (w === 1280) await shot(g.page, 'accessibility/r2-raid-attack-1280x720.png');
      out.hud[`${w}x${h}`] = { scout, attack, errors: errorSummary(g.errors) };
    } finally {
      await g.close();
    }
  }

  // ---------- C14: Home upgrade CTA at 1280x720 ----------
  {
    const g = await openGame({ seed: true, viewport: { width: 1280, height: 720 } });
    try {
      await waitForScreen(g.page, 'home');
      const btn = g.page.getByRole('button', { name: /Upgrade to Core 2/ });
      out.cta1280 = await btn.evaluate((e) => {
        const r = e.getBoundingClientRect();
        const panel = e.closest('.home-core');
        return {
          rect: { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom },
          visibleInViewport: r.top >= 0 && r.bottom <= innerHeight,
          panel: panel ? { clientHeight: panel.clientHeight, scrollHeight: panel.scrollHeight, scrollTop: panel.scrollTop } : null,
        };
      });
      await shot(g.page, 'accessibility/r2-home-1280x720.png');
    } finally { await g.close(); }
  }

  // ---------- D9: editor board at 720x450 (deferred but measured) ----------
  {
    const g = await openGame({ seed: true, viewport: { width: 720, height: 450 } });
    try {
      await clickButton(g.page, 'Edit network');
      await waitForScreen(g.page, 'editor');
      out.editor720 = {
        canvas: await rect(g.page, '.stage canvas'),
        left: await rect(g.page, '.panel.left'),
        right: await rect(g.page, '.panel.right'),
        stage: await rect(g.page, '.stage'),
        scrollWidth: await g.page.evaluate(() => document.documentElement.scrollWidth),
      };
      await shot(g.page, 'accessibility/r2-editor-720x450.png');
    } finally { await g.close(); }
  }

  // ---------- D10: reduced motion, paused raid, canvas pixel diff ----------
  out.motion = {};
  for (const mode of ['reduce', 'no-preference']) {
    const g = await openGame({ seed: true, reducedMotion: mode });
    try {
      await startCampaignRaid(g.page, '1. Porch Light');
      await g.page.getByRole('button', { name: /Start now/ }).click();
      await waitForRaid(g.page, 'attack');
      await g.page.getByRole('button', { name: /^Pause/ }).click();
      await sleep(500);
      const st = await readState(g.page);
      const hashes = [];
      const bufs = [];
      for (let i = 0; i < 3; i++) {
        const b = await g.page.locator('.stage canvas').screenshot();
        bufs.push(b);
        hashes.push(createHash('sha256').update(b).digest('hex').slice(0, 16));
        await sleep(900);
      }
      let diffBytes = null;
      if (bufs[0].length === bufs[1].length) {
        let n = 0;
        for (let i = 0; i < bufs[0].length; i++) if (bufs[0][i] !== bufs[1][i]) n++;
        diffBytes = n;
      }
      out.motion[mode] = {
        paused: st.raid?.paused, phase: st.raid?.phase, hashes,
        identical01: bufs[0].equals(bufs[1]), identical12: bufs[1].equals(bufs[2]),
        diffBytes, sizes: bufs.map((b) => b.length), errors: errorSummary(g.errors),
      };
      if (mode === 'reduce') await shot(g.page, 'accessibility/r2-reduced-motion-raid.png');
    } finally { await g.close(); }
  }

  // ---------- Fresh pass: focus when scout's "Start now" unmounts ----------
  {
    const g = await openGame({ seed: true });
    try {
      await startCampaignRaid(g.page, '1. Porch Light');
      const seq = [];
      for (let i = 0; i < 6; i++) {
        await g.page.keyboard.press('Tab');
        await g.page.waitForTimeout(50);
        seq.push(await g.page.evaluate(() => {
          const a = document.activeElement;
          return { tag: a?.tagName, text: (a?.getAttribute?.('aria-label') || a?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60) };
        }));
        if (/Start now/.test(seq[seq.length - 1].text)) break;
      }
      out.startNowFocus = { before: seq };
      await g.page.keyboard.press('Enter');
      await waitForRaid(g.page, 'attack');
      await sleep(200);
      out.startNowFocus.after = await g.page.evaluate(() => {
        const a = document.activeElement;
        return { tag: a?.tagName, text: (a?.getAttribute?.('aria-label') || a?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60), inMain: !!a?.closest?.('main') };
      });
      // Where does the next Tab land?
      await g.page.keyboard.press('Tab');
      await sleep(80);
      out.startNowFocus.nextTab = await g.page.evaluate(() => {
        const a = document.activeElement;
        return { tag: a?.tagName, text: (a?.getAttribute?.('aria-label') || a?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60) };
      });
      out.startNowFocus.errors = errorSummary(g.errors);
    } finally { await g.close(); }
  }

  // ---------- Mobile/tablet quick regression (out of scope) ----------
  out.mobile = {};
  for (const [w, h, name] of [[390, 844, 'phone'], [768, 1024, 'tablet']]) {
    const g = await openGame({ seed: true, viewport: { width: w, height: h } });
    try {
      await waitForScreen(g.page, 'home');
      out.mobile[name] = await g.page.evaluate(() => {
        const r = (s) => {
          const e = document.querySelector(s);
          if (!e) return null;
          const b = e.getBoundingClientRect();
          return { x: +b.x.toFixed(0), w: +b.width.toFixed(0), right: +b.right.toFixed(0) };
        };
        return {
          vw: innerWidth, scrollWidth: document.documentElement.scrollWidth,
          brand: r('.topbar .mark'), help: r('.topbar .round'), homeGo: r('.home-go'),
          bodyOverflowX: getComputedStyle(document.body).overflowX,
        };
      });
      await shot(g.page, `accessibility/r2-home-${w}x${h}.png`);
    } finally { await g.close(); }
  }
} catch (e) {
  out.fatal = String(e?.stack || e);
} finally {
  out.errors = errorSummary(errors);
  await writeFile(path.join(HERE, 'reflow-motion.json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await close();
}
