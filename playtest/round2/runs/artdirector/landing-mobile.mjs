// Art director round 2 — landing (D3) + mobile out-of-scope check (D1)
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { openGame, readState, shot, startCampaignRaid, waitForScreen, REPORTS } from '../../../lib.mjs';

const OUT = path.resolve(REPORTS, 'artdirector-measure-landing-mobile.json');
const m = { run: 'landing-mobile', at: new Date().toISOString(), steps: {}, errors: [] };
const seed = {
  core: 3, credits: 4800,
  best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 2 },
  raidsPlayed: 3, revenue: { pending: 96, at: Date.now() },
};

(async () => {
  // ---------------- Landing, no profile (true first visit)
  {
    const { page, errors, close } = await openGame({ viewport: { width: 1440, height: 900 } });
    try {
      await page.waitForTimeout(900);
      m.steps.landing = await page.evaluate(() => {
        const btns = [...document.querySelectorAll('button')].filter((b) => /Play now/.test(b.innerText) && b.offsetParent !== null);
        const info = (b) => {
          const cs = getComputedStyle(b); const r = b.getBoundingClientRect();
          return { text: b.innerText, x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), h: +r.height.toFixed(0), bg: cs.backgroundColor, color: cs.color, border: cs.borderColor, font: cs.fontSize, filled: cs.backgroundColor !== 'rgba(0, 0, 0, 0)' };
        };
        return {
          playButtons: btns.map(info),
          navFont: getComputedStyle(document.querySelector('nav a') ?? document.body).fontSize,
        };
      });
      await shot(page, 'artdirector/r2-landing-hero.png');
      // Scroll to the Play band and capture the register at that stop.
      await page.evaluate(() => document.querySelector('#play-h').scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(700);
      m.steps.landingPlay = await page.evaluate(() => {
        const root = document.querySelector('.landing, .scroll, body');
        const h = document.querySelector('#play-h');
        const r = h.getBoundingClientRect();
        const band = h.closest('.band');
        const cs = band ? getComputedStyle(band) : null;
        return {
          scrollTop: window.scrollY,
          h: r ? { y: +r.y.toFixed(0) } : null,
          bandBg: cs?.backgroundColor, bandColor: cs?.color,
          bodyBg: getComputedStyle(document.body).backgroundColor,
          rootBg: root ? getComputedStyle(root).backgroundColor : null,
        };
      });
      await shot(page, 'artdirector/r2-landing-play.png');
      await page.evaluate(() => document.querySelector('#log-h').scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(700);
      m.steps.landingLog = await page.evaluate(() => ({ bodyBg: getComputedStyle(document.body).backgroundColor, scrollTop: window.scrollY }));
      await shot(page, 'artdirector/r2-landing-morning.png');
    } catch (e) {
      m.errors.push({ part: 'landing', error: String(e?.stack ?? e) });
      await shot(page, 'artdirector/r2-landing-failure.png').catch(() => {});
    } finally {
      m.landingErrors = errors;
      await close();
    }
  }

  // ---------------- Mobile 390x844 (out of declared scope)
  {
    const { page, errors, close } = await openGame({ seed, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    try {
      await page.waitForTimeout(900);
      m.steps.mHome = await page.evaluate(() => {
        const rect = (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), h: +r.height.toFixed(0), right: +(r.x + r.width).toFixed(0), bottom: +(r.y + r.height).toFixed(0), display: getComputedStyle(el).display }; };
        const next = [...document.querySelectorAll('.home-go .next')].map((el) => { const r = el.getBoundingClientRect(); return { text: el.innerText.slice(0, 45), y: +r.y.toFixed(0), h: +r.height.toFixed(0) }; });
        return {
          docScrollW: document.documentElement.scrollWidth, innerW: innerWidth,
          core: rect('.home-core'), go: rect('.home-go'), row: rect('.home-go .row'), status: rect('.home-status'),
          nextLines: next,
          attack: rect('.home-go .btn.primary.huge'),
          edit: rect('.home-go .btn.secondary'),
          help: rect('.topbar .btn, .topbar button'),
        };
      });
      await shot(page, 'artdirector/r2-m-home.png');

      // Editor
      const editBtn = page.getByRole('button', { name: 'Edit network' });
      if (await editBtn.isVisible().catch(() => false)) await editBtn.click();
      else { m.steps.editShortcut = 'DOM click: Edit network offscreen'; await page.evaluate(() => window.__pw.game.go('editor')); }
      await waitForScreen(page, 'editor');
      await page.waitForTimeout(700);
      m.steps.mEditor = await page.evaluate(() => {
        const rect = (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), right: +(r.x + r.width).toFixed(0), display: getComputedStyle(el).display }; };
        const c = document.querySelector('.stage canvas').getBoundingClientRect();
        return { canvas: { x: +c.x.toFixed(0), w: +c.width.toFixed(0), right: +(c.x + c.width).toFixed(0) }, left: rect('.editor-left, .palette'), right: rect('.editor-right, .checks'), docScrollW: document.documentElement.scrollWidth };
      });
      await shot(page, 'artdirector/r2-m-editor.png');

      // Raid scout/attack
      await page.evaluate(() => window.__pw.game.go('map'));
      await waitForScreen(page, 'map');
      await startCampaignRaid(page, 'Porch Light');
      await page.waitForTimeout(500);
      m.steps.mScout = await page.evaluate(() => {
        const hud = document.querySelector('.hud-top'); const r = hud?.getBoundingClientRect();
        return { hudTop: r ? { x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), right: +(r.x + r.width).toFixed(0) } : null, timer: document.querySelector('.timer')?.innerText, timerRect: (() => { const t = document.querySelector('.timer'); if (!t) return null; const b = t.getBoundingClientRect(); return { x: +b.x.toFixed(0), w: +b.width.toFixed(0), right: +(b.x + b.width).toFixed(0) }; })(), phase: document.querySelector('.phase')?.innerText };
      });
      await shot(page, 'artdirector/r2-m-raid-scout.png');
      await page.getByRole('button', { name: /Start now/ }).first().click();
      await page.waitForTimeout(700);
      m.steps.mAttack = await page.evaluate(() => {
        const hud = document.querySelector('.hud-top'); const r = hud?.getBoundingClientRect();
        const t = document.querySelector('.timer'); const b = t?.getBoundingClientRect();
        return { hudTop: r ? { x: +r.x.toFixed(0), w: +r.width.toFixed(0), right: +(r.x + r.width).toFixed(0) } : null, timer: t?.innerText, timerRect: b ? { x: +b.x.toFixed(0), right: +(b.x + b.width).toFixed(0) } : null, docScrollW: document.documentElement.scrollWidth };
      });
      await shot(page, 'artdirector/r2-m-raid-attack.png');
    } catch (e) {
      m.errors.push({ part: 'mobile', error: String(e?.stack ?? e) });
      await shot(page, 'artdirector/r2-mobile-failure.png').catch(() => {});
    } finally {
      m.mobileErrors = errors;
      await close();
    }
  }

  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(m, null, 2));
  console.log(JSON.stringify(m, null, 2));
})();
