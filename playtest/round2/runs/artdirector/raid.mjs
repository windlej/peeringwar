// Art director round 2 — raid, result, battle log (desktop 1440x900)
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { openGame, readState, clickButton, shot, startCampaignRaid, autoPlayRaid, waitForScreen, REPORTS } from '../../../lib.mjs';

const OUT = path.resolve(REPORTS, 'artdirector-measure-raid.json');
const m = { run: 'raid', at: new Date().toISOString(), steps: {}, errors: [] };
const seed = {
  core: 3, credits: 4800,
  best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 2 },
  raidsPlayed: 3, revenue: { pending: 96, at: Date.now() },
};

(async () => {
  const { page, errors, close } = await openGame({ seed, viewport: { width: 1440, height: 900 } });
  try {
    await page.waitForTimeout(800);
    await clickButton(page, 'The Map');
    await waitForScreen(page, 'map');

    await startCampaignRaid(page, 'Porch Light');
    await page.waitForTimeout(500);
    m.steps.scout = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), right: +(b.x + b.width).toFixed(1) }; };
      const trace = [...document.querySelectorAll('.hud-bottom .controls .btn.tool')].find((b) => /Trace/.test(b.innerText));
      const exit = q('.hud-exit');
      return {
        payloadGroups: document.querySelectorAll('.hud-bottom .payloads').length,
        payloadButtons: document.querySelectorAll('.hud-bottom .pay').length,
        legacyHotkeys: document.querySelectorAll('.hud-bottom .hotkeys').length,
        tray: r(q('.hud-bottom')),
        timer: q('.scout-clock')?.innerText,
        start: q('.hud-bottom .btn.primary')?.innerText,
        trace: r(trace), exit: r(exit),
        gapTraceExit: trace && exit ? +(exit.getBoundingClientRect().left - (trace.getBoundingClientRect().left + trace.getBoundingClientRect().width)).toFixed(1) : null,
      };
    });
    await shot(page, 'artdirector/r2-raid-scout.png');

    await page.getByRole('button', { name: /Start now/ }).first().click();
    await page.waitForTimeout(700);
    m.steps.attack = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: +b.x.toFixed(1), w: +b.width.toFixed(1), right: +(b.x + b.width).toFixed(1) }; };
      const trace = [...document.querySelectorAll('.hud-bottom .controls .btn.tool')].find((b) => /Trace/.test(b.innerText));
      const danger = q('.hud-exit .btn.danger');
      const exit = q('.hud-exit');
      return {
        payloadGroups: document.querySelectorAll('.hud-bottom .payloads').length,
        timer: q('.timer')?.innerText,
        trace: r(trace), danger: r(danger),
        exitStyle: exit ? { borderLeft: getComputedStyle(exit).borderLeftWidth, marginLeft: getComputedStyle(exit).marginLeft } : null,
        dangerStyle: danger ? { bg: getComputedStyle(danger).backgroundColor, color: getComputedStyle(danger).color, border: getComputedStyle(danger).borderColor } : null,
        gapDangerTrace: trace && danger ? +(danger.getBoundingClientRect().left - (trace.getBoundingClientRect().left + trace.getBoundingClientRect().width)).toFixed(1) : null,
        backVisible: [...document.querySelectorAll('.hud-bottom button')].filter((b) => /Back to the Map/.test(b.innerText)).length,
      };
    });
    await shot(page, 'artdirector/r2-raid-attack.png');

    await autoPlayRaid(page, { maxMs: 50000, speed: 4 });
    await page.waitForTimeout(250);
    const snap = () => page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const star = document.querySelector('.result .stars i.on');
      const cs = star ? getComputedStyle(star) : null;
      const pay = q('.result .payout b');
      const tray = q('.hud-bottom');
      const result = q('.result');
      return {
        open: !!result,
        trayDisplay: tray ? getComputedStyle(tray).display : 'absent',
        trayButtons: [...document.querySelectorAll('.hud-bottom button')].filter((b) => b.offsetParent !== null).length,
        resultButtons: [...document.querySelectorAll('.result button')].map((b) => b.innerText),
        visibleBackToMap: [...document.querySelectorAll('button')].filter((b) => /Back to the Map/.test(b.innerText) && b.offsetParent !== null).length,
        payout: pay ? { text: pay.innerText, font: getComputedStyle(pay).fontSize, color: getComputedStyle(pay).color } : null,
        stars: [...document.querySelectorAll('.result .stars i')].map((s) => ({ on: s.classList.contains('on'), font: getComputedStyle(s).fontSize, color: getComputedStyle(s).color, animation: getComputedStyle(s).animationName, delay: getComputedStyle(s).animationDelay, opacity: getComputedStyle(s).opacity, transform: getComputedStyle(s).transform })),
        title: q('.result h2')?.innerText,
        resultRect: result ? (() => { const b = result.getBoundingClientRect(); return { x: +b.x.toFixed(0), y: +b.y.toFixed(0), w: +b.width.toFixed(0), h: +b.height.toFixed(0), bottom: +(b.y + b.height).toFixed(0) }; })() : null,
        endLine: q('.result-line')?.innerText,
        rewardNote: q('.result .payout small')?.innerText,
        pacingTip: q('.result .pacing-tip')?.innerText ?? null,
      };
    });
    m.steps.result0 = await snap();
    await shot(page, 'artdirector/r2-result-0.png');
    await page.waitForTimeout(500);
    m.steps.result500 = await snap();
    await shot(page, 'artdirector/r2-result-500.png');
    await page.waitForTimeout(1400);
    m.steps.result1900 = await snap();
    await shot(page, 'artdirector/r2-result-1.png');

    const back = page.locator('.result button').filter({ hasText: 'Back to the Map' }).first();
    await back.click();
    await waitForScreen(page, 'map');

    await clickButton(page, 'Back to your network');
    await waitForScreen(page, 'home');
    await clickButton(page, 'Battle log');
    await waitForScreen(page, 'log');
    await page.waitForTimeout(500);
    m.steps.log = await page.evaluate(() => {
      const sum = document.querySelector('.battle-sum');
      const r = sum?.getBoundingClientRect();
      return {
        rows: document.querySelectorAll('.battle-sum').length,
        firstRowH: r ? +r.height.toFixed(0) : null,
        expanded: sum?.getAttribute('aria-expanded'),
        chev: document.querySelector('.battle-sum .chev')?.innerText ?? null,
        chevColor: document.querySelector('.battle-sum .chev') ? getComputedStyle(document.querySelector('.battle-sum .chev')).color : null,
        cursor: sum ? getComputedStyle(sum).cursor : null,
        tendencyCards: document.querySelectorAll('.tend').length,
      };
    });
    await shot(page, 'artdirector/r2-battlelog.png');
    await page.locator('.battle-sum').first().click();
    await page.waitForTimeout(400);
    m.steps.logOpen = await page.evaluate(() => ({
      expanded: document.querySelector('.battle-sum')?.getAttribute('aria-expanded'),
      detail: !!document.querySelector('.battle-detail'),
      rows: document.querySelectorAll('.battle-sum').length,
      detailFacts: [...document.querySelectorAll('.battle-detail .facts > div')].map((d) => d.innerText.replace(/\n/g, ' / ')),
    }));
    await shot(page, 'artdirector/r2-battlelog-open.png');
  } catch (e) {
    m.errors.push({ error: String(e?.stack ?? e) });
    await shot(page, 'artdirector/r2-raid-failure.png').catch(() => {});
  } finally {
    m.browserErrors = errors;
    await mkdir(path.dirname(OUT), { recursive: true });
    await writeFile(OUT, JSON.stringify(m, null, 2));
    console.log(JSON.stringify(m, null, 2));
    await close();
  }
})();
