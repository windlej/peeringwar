// Art director round 2 — mobile editor/raid, Help sizing at 900/720, log hover
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { openGame, readState, shot, startCampaignRaid, waitForScreen, REPORTS } from '../../../lib.mjs';

const OUT = path.resolve(REPORTS, 'artdirector-measure-checks.json');
const m = { run: 'checks', at: new Date().toISOString(), steps: {}, errors: [] };
const seed = {
  core: 3, credits: 4800,
  best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 2 },
  raidsPlayed: 3, revenue: { pending: 96, at: Date.now() },
};

(async () => {
  // ---------------- Mobile editor + raid
  {
    const { page, errors, close } = await openGame({ seed, viewport: { width: 390, height: 844 } });
    try {
      await page.waitForTimeout(800);
      m.steps.mTopbar = await page.evaluate(() => {
        const rect = (el) => { const r = el.getBoundingClientRect(); return { x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), right: +(r.x + r.width).toFixed(0) }; };
        const rows = [...document.querySelectorAll('.topbar > *')].map((el) => ({ cls: el.className, ...rect(el), text: el.innerText.replace(/\n/g, ' ') }));
        return { rows, scrollW: document.documentElement.scrollWidth };
      });
      // Disclosed shortcut: the real Edit network button is offscreen (x=-163), so navigate directly.
      m.steps.mEditShortcut = 'game.go("editor") — the real Edit network button sits at x=-163';
      await page.evaluate(() => window.__pw.game.go('editor'));
      await waitForScreen(page, 'editor');
      await page.waitForTimeout(800);
      m.steps.mEditor = await page.evaluate(() => {
        const rect = (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), right: +(r.x + r.width).toFixed(0), display: getComputedStyle(el).display }; };
        const c = document.querySelector('.stage canvas').getBoundingClientRect();
        return {
          canvas: { x: +c.x.toFixed(0), w: +c.width.toFixed(0), right: +(c.x + c.width).toFixed(0) },
          panels: [...document.querySelectorAll('.panel, .editor-left, .editor-right, main > div')].slice(0, 6).map((el) => { const r = el.getBoundingClientRect(); return { cls: el.className, x: +r.x.toFixed(0), w: +r.width.toFixed(0), right: +(r.x + r.width).toFixed(0) }; }),
          scrollW: document.documentElement.scrollWidth,
          done: rect('.topbar .btn.primary.sm'),
        };
      });
      await shot(page, 'artdirector/r2-m-editor.png');

      await page.evaluate(() => window.__pw.game.go('map'));
      await waitForScreen(page, 'map');
      await startCampaignRaid(page, 'Porch Light');
      await page.waitForTimeout(500);
      const hud = () => page.evaluate(() => {
        const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: +b.x.toFixed(0), y: +b.y.toFixed(0), w: +b.width.toFixed(0), right: +(b.x + b.width).toFixed(0) }; };
        return { hud: r(document.querySelector('.hud-top')), timer: document.querySelector('.timer')?.innerText, timerRect: r(document.querySelector('.timer')), tray: r(document.querySelector('.hud-bottom')), scrollW: document.documentElement.scrollWidth };
      });
      m.steps.mScout = await hud();
      await shot(page, 'artdirector/r2-m-raid-scout.png');
      await page.getByRole('button', { name: /Start now/ }).first().click();
      await page.waitForTimeout(700);
      m.steps.mAttack = await hud();
      await shot(page, 'artdirector/r2-m-raid-attack.png');
    } catch (e) {
      m.errors.push({ part: 'mobile', error: String(e?.stack ?? e) });
      await shot(page, 'artdirector/r2-m-checks-failure.png').catch(() => {});
    } finally {
      m.mobileErrors = errors;
      await close();
    }
  }

  // ---------------- Help sizing at 1440x900 and 1280x720
  {
    const { page, errors, close } = await openGame({ seed, viewport: { width: 1440, height: 900 } });
    try {
      await page.waitForTimeout(700);
      await page.keyboard.press('?');
      await page.waitForTimeout(400);
      const helpInfo = () => page.evaluate(() => {
        const dlg = document.querySelector('[role="dialog"][aria-labelledby="help-h"]');
        const got = [...dlg.querySelectorAll('button')].find((b) => /Got it/.test(b.innerText));
        const dr = dlg.getBoundingClientRect(), gr = got.getBoundingClientRect();
        const cs = getComputedStyle(dlg);
        return {
          modal: { y: +dr.y.toFixed(0), h: +dr.height.toFixed(0), bottom: +(dr.y + dr.height).toFixed(0) },
          scrollHeight: dlg.scrollHeight, clientHeight: dlg.clientHeight, overflowY: cs.overflowY,
          gotIt: { y: +gr.y.toFixed(0), bottom: +(gr.y + gr.height).toFixed(0), visible: gr.bottom <= innerHeight && gr.top >= 0 },
        };
      });
      m.steps.help900 = await helpInfo();
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(500);
      m.steps.help720 = await helpInfo();
      await shot(page, 'artdirector/r2-help-1280.png');
      await page.keyboard.press('Escape');
    } catch (e) {
      m.errors.push({ part: 'help', error: String(e?.stack ?? e) });
    } finally {
      m.helpErrors = errors;
      await close();
    }
  }

  // ---------------- Battle log hover (seeded via Simulate-night game API)
  {
    const { page, errors, close } = await openGame({ seed, viewport: { width: 1440, height: 900 } });
    try {
      await page.waitForTimeout(700);
      m.steps.logHoverShortcut = 'game.checkOvernight(1) + game.go("log") via window.__pw (hover-only check)';
      await page.evaluate(() => { window.__pw.game.checkOvernight(1); window.__pw.game.go('log'); });
      await waitForScreen(page, 'log');
      await page.waitForTimeout(500);
      const before = await page.evaluate(() => getComputedStyle(document.querySelector('.battle-sum')).backgroundColor);
      await page.locator('.battle-sum').first().hover();
      await page.waitForTimeout(300);
      m.steps.logHover = await page.evaluate(() => ({
        rows: document.querySelectorAll('.battle-sum').length,
        bg: getComputedStyle(document.querySelector('.battle-sum')).backgroundColor,
        chevColor: getComputedStyle(document.querySelector('.battle-sum .chev')).color,
        expanded: document.querySelector('.battle-sum').getAttribute('aria-expanded'),
      }));
      m.steps.logHover.before = before;
      await shot(page, 'artdirector/r2-battlelog-hover.png');
    } catch (e) {
      m.errors.push({ part: 'hover', error: String(e?.stack ?? e) });
    } finally {
      m.hoverErrors = errors;
      await close();
    }
  }

  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(m, null, 2));
  console.log(JSON.stringify(m, null, 2));
})();
