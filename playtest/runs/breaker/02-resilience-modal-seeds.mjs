// BREAKER 02 — reload resilience, corrupt storage, resize, modals/focus, impossible seeds.
import {
  openGame, readState, clickButton, clickNode, rightClickNode, waitForScreen, waitForRaid,
  shot, errorSummary,
} from '../../lib.mjs';

const log = (tag, obj) => console.log(`\n=== ${tag} ===\n` + JSON.stringify(obj));
const SEED = {
  core: 5, credits: 10000, raidsPlayed: 3,
  best: {
    porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3, star: 3,
    ring: 3, maze: 3, bump: 3, ecmp: 3, fronts: 3, fortress: 3, failopen: 3,
  },
};
const summary = async (page) => {
  const s = await readState(page);
  return {
    screen: s.screen, credits: s.credits, core: s.core, best: s.best,
    raid: s.raid && { phase: s.raid.phase, tick: s.raid.tick, paused: s.raid.paused, speed: s.raid.speed, armyLeft: s.raid.armyLeft, result: s.raid.result },
    helpOpen: s.helpOpen, resultOpen: s.resultOpen, toasts: s.toasts,
    issues: s.issues.map((i) => `${i.severity}:${i.code}`),
  };
};
const rects = (page) => page.evaluate(() => {
  const q = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), clippedX: r.left < 0 || r.right > innerWidth, clippedY: r.top < 0 || r.bottom > innerHeight };
  };
  return {
    vw: innerWidth, vh: innerHeight,
    canvas: q('.stage canvas'), stage: q('.stage'), topbar: q('.topbar'), helpBtn: q('.topbar .round'),
    chips: q('.topbar .chip'), hudTop: q('.hud-top'), hudBottom: q('.hud-bottom'),
    payloads: q('.payloads'), controls: q('.controls'), result: q('.result'),
    resultButtons: [...document.querySelectorAll('.result .row.end button')].map((b) => ({ text: b.innerText.trim(), ...q(`.result .row.end button:nth-child(${[...b.parentElement.children].indexOf(b) + 1})`) })),
  };
});
const focusInfo = (page) => page.evaluate(() => {
  const a = document.activeElement;
  const dialog = a?.closest('[role="dialog"]');
  return {
    tag: a?.tagName, text: (a?.innerText ?? a?.getAttribute?.('aria-label') ?? '').trim().slice(0, 60),
    aria: a?.getAttribute?.('aria-label'), inDialog: !!dialog, dialogId: dialog?.getAttribute('aria-labelledby'),
  };
});

const main = await openGame({ seed: SEED });
const browser = main.browser;
const { page, errors } = main;

try {
  // ------------------------------------------------------- 1. reload mid-raid
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await clickButton(page, '1. Porch Light');
  await page.waitForTimeout(250);
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  await page.waitForTimeout(900);
  const beforeReload = await summary(page);
  const borderId = (await readState(page)).raid.targets.find((n) => n.kind === 'border').id;
  await clickNode(page, borderId);
  await page.waitForTimeout(700);
  const beforeReload2 = await summary(page);
  log('BEFORE RELOAD MID-RAID', { beforeReload, beforeReload2 });

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const afterReload = await summary(page).catch((e) => ({ readError: String(e.message) }));
  log('AFTER RELOAD MID-RAID', {
    afterReload,
    hasPw: await page.evaluate(() => !!window.__pw),
    bodyStart: await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 220)),
    dialogs: await page.locator('[role="dialog"]').count(),
  });
  await shot(page, 'breaker/08-after-reload-mid-raid.png');

  // App still usable after the reload: start the raid again.
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await clickButton(page, '1. Porch Light');
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  log('RELOAD RECOVERY RAID', await summary(page));

  // ------------------------------------------------------- 2. corrupt storage
  await page.evaluate(() => { localStorage.setItem('pw.profile.v1', '{bad'); sessionStorage.removeItem('pw.seedInit'); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const corrupt = {
    hasPw: await page.evaluate(() => !!window.__pw),
    screen: await page.evaluate(() => window.__pw?.game?.screen ?? null),
    bodyStart: await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 240)),
    rootChildren: await page.evaluate(() => document.querySelector('#root')?.childElementCount ?? -1),
  };
  log('CORRUPT PROFILE RELOAD', corrupt);
  await shot(page, 'breaker/09-corrupt-profile.png');
  const playBtn = page.getByRole('button', { name: /Play now/ }).first();
  if (await playBtn.count()) { await playBtn.click(); await page.waitForTimeout(500); }
  log('CORRUPT PROFILE AFTER PLAY', {
    state: await summary(page).catch((e) => ({ readError: String(e.message) })),
    storage: await page.evaluate(() => localStorage.getItem('pw.profile.v1')?.slice(0, 160)),
  });

  // ------------------------------------------------------- 3. double-click + spam + resize
  const res = await openGame({ seed: SEED, browser });
  try {
    const p = res.page;
    await clickButton(p, 'The Map');
    await waitForScreen(p, 'map');
    await clickButton(p, '1. Porch Light');
    await p.waitForTimeout(250);
    let dblStartErr = null;
    try { await p.getByRole('button', { name: 'Start raid' }).first().dblclick({ delay: 25 }); } catch (e) { dblStartErr = String(e.message).slice(0, 160); }
    await p.waitForTimeout(400);
    log('DOUBLE-CLICK START RAID', {
      dblStartErr, phase: (await readState(p)).raid?.phase,
      dialogs: await p.locator('[role="dialog"]').count(), toasts: (await readState(p)).toasts,
    });

    let dblNowErr = null;
    try { await p.getByRole('button', { name: /Start now/ }).first().dblclick({ delay: 20 }); } catch (e) { dblNowErr = String(e.message).slice(0, 160); }
    await waitForRaid(p, 'attack').catch(() => {});
    log('DOUBLE-CLICK START NOW', { dblNowErr, phase: (await readState(p)).raid?.phase, toasts: (await readState(p)).toasts });

    for (let i = 0; i < 15; i++) { await p.keyboard.press('Space'); await p.keyboard.press('f'); }
    await p.waitForTimeout(80);
    const spamKeys = await readState(p);
    log('SPAM SPACE/F', { phase: spamKeys.raid?.phase, paused: spamKeys.raid?.paused, speed: spamKeys.raid?.speed });

    // Recover to a known state and spam a border.
    if (spamKeys.raid?.paused) { await p.keyboard.press('Space'); await p.waitForTimeout(80); }
    const st0 = await readState(p);
    const borders = st0.raid.targets.filter((n) => n.kind === 'border').map((n) => n.id);
    const beforeSpam = { ...st0.raid.armyLeft };
    for (let i = 0; i < 40; i++) await clickNode(p, borders[i % borders.length], { settle: 8 });
    await p.waitForTimeout(1000);
    const afterSpam = await readState(p);
    log('SPAM BORDER x40', { borders, beforeSpam, afterSpam: afterSpam.raid?.armyLeft, anyNegative: Object.values(afterSpam.raid?.armyLeft ?? {}).some((n) => n < 0), toasts: afterSpam.toasts });
    await shot(p, 'breaker/10-spam-border.png');

    log('RECTS 1440 RAID', await rects(p));
    await p.setViewportSize({ width: 375, height: 812 });
    await p.waitForTimeout(600);
    log('RECTS 375 RAID', await rects(p));
    log('CANVAS 375', await p.evaluate(() => {
      const st = window.__pw.stage;
      return { cam: { ...st.cam }, screen: { w: st.app.screen.width, h: st.app.screen.height } };
    }));
    const army375a = (await readState(p)).raid.armyLeft;
    await clickNode(p, borders[0]);
    await p.waitForTimeout(500);
    const army375b = (await readState(p)).raid.armyLeft;
    log('BORDER CLICK AT 375', { before: army375a, after: army375b, changed: JSON.stringify(army375a) !== JSON.stringify(army375b) });
    await shot(p, 'breaker/11-raid-375x812.png');

    await p.setViewportSize({ width: 1440, height: 900 });
    await p.waitForTimeout(500);
    const armyBackA = (await readState(p)).raid.armyLeft;
    await clickNode(p, borders[0]);
    await p.waitForTimeout(500);
    const armyBackB = (await readState(p)).raid.armyLeft;
    log('BORDER CLICK BACK AT 1440', { before: armyBackA, after: armyBackB, changed: JSON.stringify(armyBackA) !== JSON.stringify(armyBackB) });

    // End and inspect the result panel at phone width.
    const endBtn = p.getByRole('button', { name: 'End raid' });
    if (await endBtn.count()) { if ((await readState(p)).raid?.paused) await p.keyboard.press('Space'); await endBtn.click(); await waitForRaid(p, 'ended', 6000).catch(() => {}); }
    log('RAID ENDED', await summary(p));
    await p.setViewportSize({ width: 375, height: 812 });
    await p.waitForTimeout(500);
    log('RECTS 375 RESULT', await rects(p));
    await shot(p, 'breaker/12-result-375x812.png');
    await p.setViewportSize({ width: 1440, height: 900 });
  } finally { await res.close(); }

  // ------------------------------------------------------- 4. modals & focus
  const mod = await openGame({ seed: SEED, browser });
  try {
    const p = mod.page;
    await clickButton(p, 'The Map');
    await waitForScreen(p, 'map');
    await clickButton(p, '1. Porch Light');
    await p.waitForTimeout(300);
    log('ARMY OPEN', { dialogs: await p.locator('[role="dialog"]').count(), focus: await focusInfo(p) });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    log('ARMY ESCAPE', {
      screen: (await readState(p)).screen,
      dialogs: await p.locator('[role="dialog"]').count(),
      dialogText: await p.evaluate(() => document.querySelector('[role="dialog"]')?.innerText.replace(/\s+/g, ' ').slice(0, 120) ?? null),
      focus: await focusInfo(p),
    });
    await shot(p, 'breaker/13-army-after-escape.png');

    // Tab while the orphaned dialog is open: does focus stay inside it?
    const tabRows = [];
    for (let i = 0; i < 10; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(40); tabRows.push({ i: i + 1, ...(await focusInfo(p)) }); }
    log('ARMY TAB FOCUS', tabRows);

    const cancel = p.getByRole('button', { name: 'Cancel' }).first();
    if (await cancel.count()) await cancel.click();
    await p.waitForTimeout(200);
    log('ARMY CANCEL', { screen: (await readState(p)).screen, dialogs: await p.locator('[role="dialog"]').count() });

    // Help over an active raid: do hotkeys leak through the modal?
    await clickButton(p, 'The Map');
    await waitForScreen(p, 'map');
    await clickButton(p, '1. Porch Light');
    await clickButton(p, 'Start raid');
    await waitForRaid(p, 'scout');
    await clickButton(p, 'Start now');
    await waitForRaid(p, 'attack');
    await p.keyboard.press('?');
    await p.waitForTimeout(300);
    let s = await readState(p);
    log('HELP OPEN OVER RAID', { helpOpen: s.helpOpen, dialogs: await p.locator('[role="dialog"]').count(), paused: s.raid?.paused });
    await shot(p, 'breaker/14-help-over-raid.png');
    const helpTabs = [];
    for (let i = 0; i < 8; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(40); helpTabs.push(await focusInfo(p)); }
    log('HELP TAB FOCUS', helpTabs);
    await p.keyboard.press('Space');
    await p.waitForTimeout(150);
    log('SPACE WHILE HELP OPEN', { helpOpen: (await readState(p)).helpOpen, paused: (await readState(p)).raid?.paused });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    s = await readState(p);
    log('ESCAPE WHILE HELP OPEN (ATTACK)', { screen: s.screen, helpOpen: s.helpOpen, phase: s.raid?.phase, paused: s.raid?.paused });

    // Finish the raid, then Help over the result: Escape should close only the top layer.
    if (s.raid?.paused) { await p.keyboard.press('Space'); await p.waitForTimeout(80); }
    const endBtn = p.getByRole('button', { name: 'End raid' });
    if (await endBtn.count()) { await endBtn.click(); await waitForRaid(p, 'ended', 6000).catch(() => {}); }
    await p.keyboard.press('?');
    await p.waitForTimeout(300);
    s = await readState(p);
    log('HELP OVER RESULT OPEN', { helpOpen: s.helpOpen, resultOpen: s.resultOpen, screen: s.screen });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(400);
    s = await readState(p);
    log('ESCAPE WHILE HELP OVER RESULT', { screen: s.screen, helpOpen: s.helpOpen, hasRaid: !!s.raid, resultOpen: s.resultOpen });

    // Context menu Escape in the editor.
    await clickButton(p, 'Back to your network').catch(async () => { await p.evaluate(() => window.__pw.game.go('home')); });
    await p.waitForTimeout(200);
    await clickButton(p, 'Edit network');
    await waitForScreen(p, 'editor');
    await rightClickNode(p, 11);
    await p.waitForTimeout(200);
    log('CONTEXT MENU OPEN', { menu: (await readState(p)).menu, dialogs: await p.locator('[role="menu"]').count() });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(250);
    log('CONTEXT MENU ESCAPE', { screen: (await readState(p)).screen, menu: (await readState(p)).menu });
  } finally { await mod.close(); }

  // ------------------------------------------------------- 5. impossible seeds
  const seeds = [
    { name: 'core-0', patch: { core: 0, credits: 1000, best: {} }, shot: 'breaker/15-seed-core0.png' },
    { name: 'negative-credits', patch: { core: 2, credits: -500, best: {} }, shot: 'breaker/16-seed-negative-credits.png' },
    { name: 'huge-credits', patch: { core: 2, credits: 1e21, best: {} }, shot: 'breaker/17-seed-huge-credits.png' },
    { name: 'best-1e9', patch: { core: 1, credits: 1000, best: { porch: 1e9 } }, shot: 'breaker/18-seed-best-1e9.png' },
    { name: 'empty-home', patch: { core: 1, credits: 1000, best: {}, home: { schema: 1, ecmp: false, nodes: [], links: [] } }, shot: 'breaker/19-seed-empty-home.png' },
  ];
  for (const cfg of seeds) {
    const g = await openGame({ seed: cfg.patch, browser });
    const p = g.page;
    try {
      await p.waitForTimeout(600);
      const info = await p.evaluate(() => ({
        hasPw: !!window.__pw,
        screen: window.__pw?.game?.screen ?? null,
        core: window.__pw?.game?.profile?.core ?? null,
        credits: window.__pw?.game?.profile?.credits ?? null,
        rootText: (document.querySelector('#root')?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 260),
        rootChildren: document.querySelector('#root')?.childElementCount ?? -1,
        helpRect: (() => { const e = document.querySelector('.topbar .round'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), right: Math.round(r.right) }; })(),
        chipText: document.querySelector('.topbar .chip')?.innerText.replace(/\s+/g, ' ') ?? null,
      })).catch((e) => ({ evalError: String(e.message) }));
      let extra = {};
      if (cfg.name === 'best-1e9' && info.screen === 'home') {
        await clickButton(p, 'The Map').catch(() => {});
        await p.waitForTimeout(300);
        await clickButton(p, '1. Porch Light').catch(() => {});
        await p.waitForTimeout(600);
        extra = {
          afterOpenPorch: await p.evaluate(() => ({ hasPw: !!window.__pw, screen: window.__pw?.game?.screen ?? null, rootText: (document.querySelector('#root')?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 200) })).catch((e) => ({ evalError: String(e.message) })),
          dialogs: await p.locator('[role="dialog"]').count().catch(() => -1),
        };
      }
      if (cfg.name === 'empty-home' && info.screen === 'home') {
        extra = {
          state: await summary(p).catch((e) => ({ readError: String(e.message) })),
          homeText: await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 300)),
        };
      }
      log(`SEED ${cfg.name}`, { info, extra, errors: errorSummary(g.errors) });
      await shot(p, cfg.shot);
    } finally { await g.close(); }
  }

  log('MAIN ERRORS', errorSummary(errors));
} catch (e) {
  console.log('\n!!! SCRIPT THREW !!!\n' + (e?.stack ?? e));
  console.log('MAIN ERRORS', errorSummary(errors));
  await shot(page, 'breaker/99-resilience-crash.png').catch(() => {});
} finally {
  await main.close();
  await browser.close();
}
