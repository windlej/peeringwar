// Art director round 2 — desktop verification captures (1440x900, 1280x720)
// Writes only under playtest/round2/.
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import {
  openGame, readState, clickButton, shot, startCampaignRaid, autoPlayRaid,
  waitForScreen, REPORTS,
} from '../../../lib.mjs';

const OUT = path.resolve(REPORTS, 'artdirector-measure-desktop.json');
const m = { run: 'desktop', at: new Date().toISOString(), steps: {}, errors: [] };

const seed = {
  core: 3,
  credits: 4800,
  best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 2 },
  raidsPlayed: 3,
  lastOvernightAt: Date.now() - 8 * 3600_000,
  revenue: { pending: 96, at: Date.now() },
};

const rects = (page, sels) => page.evaluate((sels) => {
  const out = {};
  for (const [key, sel] of Object.entries(sels)) {
    const el = document.querySelector(sel);
    if (!el) { out[key] = null; continue; }
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    out[key] = {
      x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
      right: +(r.x + r.width).toFixed(1), bottom: +(r.y + r.height).toFixed(1),
      font: cs.fontSize, color: cs.color, bg: cs.backgroundColor, display: cs.display,
    };
  }
  return out;
}, sels);

const homeMetrics = (page) => page.evaluate(() => {
  const st = window.__pw.stage;
  const nodes = window.__pw.game.ed.layout.nodes.map((n) => st.nodeScreen(n.id)).filter(Boolean);
  const xs = nodes.map((p) => p.x), ys = nodes.map((p) => p.y);
  const c = document.querySelector('.stage canvas').getBoundingClientRect();
  return {
    nodeSpan: { x: +(Math.min(...xs)).toFixed(1), y: +(Math.min(...ys)).toFixed(1), w: +(Math.max(...xs) - Math.min(...xs)).toFixed(1), h: +(Math.max(...ys) - Math.min(...ys)).toFixed(1) },
    canvas: { w: +c.width.toFixed(1), h: +c.height.toFixed(1) },
    cam: { ...st.cam },
    stageKey: `${window.__pw.game.screen}`,
  };
});

const starsMetrics = (page) => page.evaluate(() => {
  const pick = (el) => {
    const cs = getComputedStyle(el);
    return { color: cs.color, stroke: cs.webkitTextStrokeColor, strokeW: cs.webkitTextStrokeWidth, font: cs.fontSize, bg: cs.backgroundColor };
  };
  const empty = document.querySelector('.net-card:not([disabled]) .stars i:not(.on)');
  const on = document.querySelector('.net-card:not([disabled]) .stars i.on');
  const card = document.querySelector('.net-card:not([disabled])');
  const lock = document.querySelector('.net-card[disabled]');
  const lockLabel = lock?.querySelector('.lock');
  return {
    empty: empty ? pick(empty) : null,
    on: on ? pick(on) : null,
    cardBg: card ? getComputedStyle(card).backgroundColor : null,
    cardOpacity: card ? getComputedStyle(card).opacity : null,
    lockCardOpacity: lock ? getComputedStyle(lock).opacity : null,
    lockLabel: lockLabel ? lockLabel.textContent.trim() : null,
    lockHasSvg: !!lockLabel?.querySelector('svg'),
    emptyStarCount: document.querySelectorAll('.net-card:not([disabled]) .stars i:not(.on)').length,
  };
});

(async () => {
  const { page, errors, close } = await openGame({ seed, viewport: { width: 1440, height: 900 } });
  try {
    await page.waitForTimeout(900);
    m.steps.initial = await readState(page);

    // ---------- Home 1440
    m.steps.home1440 = {
      rects: await rects(page, {
        h1: '.home-core h1', core: '.home-core', go: '.home-go', status: '.home-status',
        attack: '.home-go .btn.primary.huge', mapNext: '.home-go .next', side: '.home-side', canvas: '.stage canvas',
      }),
      net: await homeMetrics(page),
      text: await page.evaluate(() => ({
        h1: document.querySelector('.home-core h1')?.innerText,
        goRow: document.querySelector('.home-go .row')?.innerText.replace(/\n/g, ' | '),
        status: document.querySelector('.home-status')?.innerText.replace(/\n/g, ' / '),
      })),
    };
    await shot(page, 'artdirector/r2-home-1440.png');

    // ---------- Home 1280x720 (declared minimum)
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(700);
    m.steps.home1280 = {
      rects: await rects(page, {
        h1: '.home-core h1', core: '.home-core', go: '.home-go', status: '.home-status',
        attack: '.home-go .btn.primary.huge', canvas: '.stage canvas', upgrade: '.home-core .progress .btn.primary',
      }),
      net: await homeMetrics(page),
    };
    await shot(page, 'artdirector/r2-home-1280.png');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(500);

    // ---------- Overnight population (real "Simulate a night" click)
    const sim = page.getByRole('button', { name: 'Simulate a night' });
    if (await sim.isVisible().catch(() => false)) { await sim.click(); await page.waitForTimeout(700); }
    m.steps.homeOvernight = await rects(page, { overnight: '.home-side .overnight', hit: '.home-side .overnight h2', repaired: '.repaired', fix: '.home-side .btn.fix' });
    await shot(page, 'artdirector/r2-home-overnight.png');

    // ---------- Map
    await clickButton(page, 'The Map');
    await waitForScreen(page, 'map');
    m.steps.mapTop = { rects: await rects(page, { head: '.map-head', first: '.chapter.current', firstCard: '.net-card' }), stars: await starsMetrics(page) };
    await shot(page, 'artdirector/r2-map-top.png');
    await page.locator('.chapter.locked').first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    m.steps.mapLocked = { stars: await starsMetrics(page), visibleLockedCard: await page.evaluate(() => {
      const c = document.querySelector('.chapter.locked .net-card');
      if (!c) return null;
      const r = c.getBoundingClientRect();
      return { y: +r.y.toFixed(0), h: +r.height.toFixed(0), label: c.getAttribute('aria-label') };
    }) };
    await shot(page, 'artdirector/r2-map-locked.png');

    // ---------- Editor
    await clickButton(page, 'Back to your network');
    await waitForScreen(page, 'home');
    await clickButton(page, 'Edit network');
    await waitForScreen(page, 'editor');
    await page.waitForTimeout(900);
    m.steps.editor = await page.evaluate(() => {
      const st = window.__pw.stage;
      const ns = window.__pw.game.ed.layout.nodes.map((n) => st.nodeScreen(n.id)).filter(Boolean);
      const c = document.querySelector('.stage canvas').getBoundingClientRect();
      const xs = ns.map((p) => p.x), ys = ns.map((p) => p.y);
      return {
        cam: { ...st.cam },
        nodeSpan: { w: +(Math.max(...xs) - Math.min(...xs)).toFixed(1), h: +(Math.max(...ys) - Math.min(...ys)).toFixed(1) },
        canvas: { w: +c.width.toFixed(1), h: +c.height.toFixed(1) },
        coverageW: +(((Math.max(...xs) - Math.min(...xs)) / c.width) * 100).toFixed(1),
        palette: [...document.querySelectorAll('.palette button')].slice(0, 8).map((b) => ({ text: b.innerText.replace(/\n/g, ' '), disabled: b.disabled })),
      };
    });
    await shot(page, 'artdirector/r2-editor.png');

    // invalid ghost: Firewall over the NOC
    const fw = page.locator('.palette button').filter({ hasText: /^Firewall/ }).first();
    await fw.click();
    const p = await page.evaluate(() => {
      const st = window.__pw.stage;
      const c = document.querySelector('.stage canvas').getBoundingClientRect();
      const n = st.nodeScreen(1);
      return { x: c.x + n.x, y: c.y + n.y };
    });
    await page.mouse.move(p.x, p.y, { steps: 4 });
    await page.waitForTimeout(350);
    await shot(page, 'artdirector/r2-editor-ghost.png');
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(450);
    m.steps.editorGhost = await readState(page);
    m.steps.editorGhostToast = await page.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => t.innerText));
    await shot(page, 'artdirector/r2-editor-ghost-refused.png');

    // ---------- Help
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.keyboard.press('?');
    await page.waitForTimeout(400);
    m.steps.help = await page.evaluate(() => {
      const modal = document.querySelector('[role="dialog"][aria-labelledby="help-h"]');
      const r = modal?.getBoundingClientRect();
      const rows = [...document.querySelectorAll('.help .keys-list > div')];
      return {
        modal: r ? { w: +r.width.toFixed(0), h: +r.height.toFixed(0) } : null,
        kbd: document.querySelectorAll('.help kbd').length,
        rows: rows.length,
        firstRowText: rows[0]?.innerText.replace(/\n/g, ' '),
        colWidths: [...document.querySelectorAll('.help .keys-list')].map((d) => +d.getBoundingClientRect().width.toFixed(0)),
      };
    });
    await shot(page, 'artdirector/r2-help.png');
    await clickButton(page, 'Got it');

    // ---------- Raid: scout / attack
    await startCampaignRaid(page, 'Porch Light');
    await page.waitForTimeout(500);
    m.steps.scout = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), right: +(b.x + b.width).toFixed(1) }; };
      const payloads = document.querySelectorAll('.hud-bottom .payloads');
      const pickers = document.querySelectorAll('.hud-bottom .payloads, .hud-bottom .hotkeys, .hud-bottom .pay');
      const trace = [...document.querySelectorAll('.hud-bottom .controls .btn.tool')].find((b) => /Trace/.test(b.innerText));
      const exit = q('.hud-exit');
      return {
        payloadGroups: payloads.length,
        payloadButtons: document.querySelectorAll('.hud-bottom .pay').length,
        tray: r(q('.hud-bottom')),
        timer: q('.scout-clock')?.innerText,
        start: q('.hud-bottom .btn.primary')?.innerText,
        trace: r(trace), exit: r(exit),
        gapTraceExit: trace && exit ? +(exit.getBoundingClientRect().left - trace.getBoundingClientRect().left - trace.getBoundingClientRect().width).toFixed(1) : null,
        duplicateSecondRow: pickers.length,
      };
    });
    await shot(page, 'artdirector/r2-raid-scout.png');

    const startNow = page.getByRole('button', { name: /Start now/ }).first();
    await startNow.click();
    await page.waitForTimeout(700);
    m.steps.attack = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const exit = q('.hud-exit');
      const danger = q('.hud-exit .btn.danger');
      const trace = [...document.querySelectorAll('.hud-bottom .controls .btn.tool')].find((b) => /Trace/.test(b.innerText));
      const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: +b.x.toFixed(1), w: +b.width.toFixed(1), right: +(b.x + b.width).toFixed(1) }; };
      return {
        payloadGroups: document.querySelectorAll('.hud-bottom .payloads').length,
        timer: q('.timer')?.innerText,
        trace: r(trace), exitSep: exit ? getComputedStyle(exit).borderLeftWidth + '/' + getComputedStyle(exit).marginLeft : null,
        danger: r(danger),
        dangerStyle: danger ? { bg: getComputedStyle(danger).backgroundColor, color: getComputedStyle(danger).color, border: getComputedStyle(danger).borderColor } : null,
        gapDangerTrace: trace && danger ? +(danger.getBoundingClientRect().left - trace.getBoundingClientRect().left - trace.getBoundingClientRect().width).toFixed(1) : null,
      };
    });
    await shot(page, 'artdirector/r2-raid-attack.png');

    // ---------- Result (capture during star animation)
    await autoPlayRaid(page, { maxMs: 50000, speed: 4 });
    await page.waitForTimeout(250);
    m.steps.result0 = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const star = document.querySelector('.result .stars i.on');
      const cs = star ? getComputedStyle(star) : null;
      const pay = q('.result .payout b');
      const tray = q('.hud-bottom');
      const result = q('.result');
      return {
        open: !!result,
        trayDisplay: tray ? getComputedStyle(tray).display : 'absent',
        backButtons: [...document.querySelectorAll('.result button')].map((b) => b.innerText),
        backCountInDoc: [...document.querySelectorAll('button')].filter((b) => /Back to the Map/.test(b.innerText) && b.offsetParent !== null).length,
        payout: pay ? { text: pay.innerText, font: getComputedStyle(pay).fontSize, color: getComputedStyle(pay).color } : null,
        star: star ? { font: cs.fontSize, animation: cs.animationName, opacity: cs.opacity, transform: cs.transform } : null,
        starCount: document.querySelectorAll('.result .stars i.on').length,
        title: q('.result h2')?.innerText,
        resultRect: result ? (() => { const b = result.getBoundingClientRect(); return { x: +b.x.toFixed(0), y: +b.y.toFixed(0), w: +b.width.toFixed(0), h: +b.height.toFixed(0) }; })() : null,
        endLine: q('.result-line')?.innerText,
        rewardNote: q('.result .payout small')?.innerText,
        pacingTip: q('.result .pacing-tip')?.innerText ?? null,
      };
    });
    await shot(page, 'artdirector/r2-result-0.png');
    await page.waitForTimeout(1500);
    m.steps.result1 = await page.evaluate(() => {
      const star = document.querySelector('.result .stars i.on');
      const cs = star ? getComputedStyle(star) : null;
      return { animation: cs?.animationName, opacity: cs?.opacity, transform: cs?.transform };
    });
    await shot(page, 'artdirector/r2-result-1.png');

    // single exit back to Map
    const back = page.locator('.result button').filter({ hasText: 'Back to the Map' }).first();
    await back.click();
    await waitForScreen(page, 'map');

    // ---------- Battle log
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
        firstRow: r ? { h: +r.height.toFixed(0) } : null,
        expanded: sum?.getAttribute('aria-expanded'),
        chev: !!document.querySelector('.battle-sum .chev'),
        chevColor: document.querySelector('.battle-sum .chev') ? getComputedStyle(document.querySelector('.battle-sum .chev')).color : null,
        cursor: sum ? getComputedStyle(sum).cursor : null,
      };
    });
    await shot(page, 'artdirector/r2-battlelog.png');
    await page.locator('.battle-sum').first().click();
    await page.waitForTimeout(400);
    m.steps.logOpen = await page.evaluate(() => ({
      expanded: document.querySelector('.battle-sum')?.getAttribute('aria-expanded'),
      detail: !!document.querySelector('.battle-detail'),
      rows: document.querySelectorAll('.battle-sum').length,
    }));
    await shot(page, 'artdirector/r2-battlelog-open.png');
  } catch (e) {
    m.errors.push({ step: 'desktop', error: String(e?.stack ?? e) });
    await shot(page, 'artdirector/r2-desktop-failure.png').catch(() => {});
  } finally {
    m.browserErrors = errors;
    await mkdir(path.dirname(OUT), { recursive: true });
    await writeFile(OUT, JSON.stringify(m, null, 2));
    console.log(JSON.stringify(m, null, 2));
    await close();
  }
})();
