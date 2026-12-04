// BREAKER round 2 — verify B2 (result), B9, C9, error boundary; fresh adversarial pass.
import {
  openGame, readState, clickButton, clickNode, clickTile, selectBuild, waitForScreen,
  waitForRaid, shot, errorSummary,
} from '../../../lib.mjs';

const SEED = {
  core: 5, credits: 10000, raidsPlayed: 3,
  best: {
    porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3, star: 3,
    ring: 3, maze: 3, bump: 3, ecmp: 3, fronts: 3, fortress: 3, failopen: 3,
  },
};
const log = (tag, obj) => console.log(`\n=== ${tag} ===\n` + JSON.stringify(obj));
const st = async (page) => {
  const s = await readState(page);
  return {
    screen: s.screen, credits: s.credits, core: s.core, toasts: s.toasts,
    helpOpen: s.helpOpen, resultOpen: s.resultOpen,
    raid: s.raid && { phase: s.raid.phase, paused: s.raid.paused, speed: s.raid.speed, result: s.raid.result },
    dialogs: await page.locator('[role="dialog"], [role="alertdialog"]').count(),
  };
};
const focus = (page) => page.evaluate(() => {
  const a = document.activeElement;
  const d = a?.closest('[role="dialog"], [role="alertdialog"]');
  return { tag: a?.tagName, id: a?.id || null, text: (a?.innerText ?? a?.getAttribute?.('aria-label') ?? '').trim().replace(/\s+/g, ' ').slice(0, 50), inDialog: !!d, label: d?.getAttribute('aria-labelledby') ?? null };
});
const rootInfo = (page) => page.evaluate(() => ({
  rootChildren: document.querySelector('#root')?.childElementCount ?? -1,
  rootText: (document.querySelector('#root')?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 240),
  crash: !!document.querySelector('.crash'),
  notice: document.querySelector('.save-notice')?.innerText.replace(/\s+/g, ' ') ?? null,
  storageKeys: Object.keys(localStorage).filter((k) => k.startsWith('pw.profile')),
  profile: (() => { try { return JSON.parse(localStorage.getItem('pw.profile.v1') ?? 'null'); } catch { return 'unparseable'; } })(),
}));

const main = await openGame({ seed: SEED });
const browser = main.browser;

try {
  // ---------------------------------------------- B2 remainder: Help over an ENDED raid
  const { page, errors } = main;
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await clickButton(page, '1. Porch Light');
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  await page.waitForTimeout(300);
  await clickButton(page, 'End raid');
  const endConfirm = page.getByRole('alertdialog').filter({ hasText: 'End this raid now?' });
  if (await endConfirm.count()) await endConfirm.getByRole('button', { name: 'End raid', exact: true }).click();
  await waitForRaid(page, 'ended', 8000).catch(() => {});
  await page.waitForTimeout(300);

  await page.keyboard.press('?');
  await page.waitForTimeout(250);
  const helpOverResult = { state: await st(page), focus: await focus(page) };
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const escOnceResult = { state: await st(page), focus: await focus(page) };
  await shot(page, 'breaker/b2-help-over-result-after-esc.png');

  // Fresh: a second Esc (double press) with Help re-opened — does it exit the result behind Help?
  await page.keyboard.press('?');
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const escTwiceResult = { state: await st(page), focus: await focus(page) };
  log('B2 HELP OVER RESULT', { helpOverResult, escOnceResult, escTwiceResult });
  await shot(page, 'breaker/b2-double-esc-result.png');
  if ((await readState(page)).resultOpen) { await clickButton(page, 'Back to the Map').catch(() => {}); await waitForScreen(page, 'map').catch(() => {}); }

  // ---------------------------------------------- C8 retry: out-of-lot with the camera zoomed out
  await clickButton(page, 'The Map').catch(() => {}); // map -> no-op; then Home
  if ((await readState(page)).screen === 'map') await clickButton(page, 'Back to your network').catch(() => {});
  await waitForScreen(page, 'home').catch(() => {});
  await clickButton(page, 'Edit network');
  await waitForScreen(page, 'editor');
  const canvas = await page.locator('.stage canvas').first().boundingBox();
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
  await page.mouse.wheel(0, 1200);
  await page.waitForTimeout(300);
  const zoom = await page.evaluate(() => {
    const st = window.__pw.stage;
    const box = document.querySelector('.stage canvas').getBoundingClientRect();
    const p = st.tileScreen(47.5, 47.5);
    return { scale: st.cam.scale, tilePoint: p, canvas: { x: box.x, y: box.y, w: box.width, h: box.height }, inside: p.x >= 0 && p.y >= 0 && p.x <= box.width && p.y <= box.height };
  });
  await selectBuild(page, 'router');
  await clickTile(page, 47.5, 47.5);
  await page.waitForTimeout(300);
  const outside = { state: await st(page), credits: (await readState(page)).credits, nodes: (await readState(page)).layout.nodes.length, zoom };
  log('C8 OUTSIDE LOT (ZOOMED OUT)', outside);
  await shot(page, 'breaker/c8-outside-lot-zoom.png');

  // ---------------------------------------------- fresh: resize during a live raid at 1280×720
  await clickButton(page, 'Done');
  await waitForScreen(page, 'home');
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await clickButton(page, '1. Porch Light');
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  const border = (await readState(page)).raid.targets.find((n) => n.kind === 'border').id;
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(500);
  const rects720 = await page.evaluate(() => {
    const q = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), right: Math.round(r.right), bottom: Math.round(r.bottom), clipped: r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight }; };
    return { vw: innerWidth, vh: innerHeight, hudTop: q('.hud-top'), hudBottom: q('.hud-bottom'), canvas: q('.stage canvas') };
  });
  const armyBefore = (await readState(page)).raid.armyLeft;
  await clickNode(page, border);
  await page.waitForTimeout(500);
  const armyAfter = (await readState(page)).raid.armyLeft;
  log('RESIZE DURING RAID 1280x720', { rects720, armyBefore, armyAfter, clickRegistered: JSON.stringify(armyBefore) !== JSON.stringify(armyAfter) });
  await shot(page, 'breaker/raid-1280x720.png');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);
  log('MAIN ERRORS', errorSummary(errors));
  // Keep this context open; browser.close() in finally tears everything down.

  // ---------------------------------------------- C9 corrupt JSON: backup + one-time notice
  const c = await openGame({ seed: SEED, browser });
  try {
    const p = c.page;
    await p.evaluate(() => localStorage.setItem('pw.profile.v1', '{bad'));
    await p.reload({ waitUntil: 'networkidle' });
    await p.waitForTimeout(700);
    const beforePlay = { root: await rootInfo(p), state: await st(p), errors: errorSummary(c.errors) };
    await shot(p, 'breaker/c9-corrupt-notice.png');
    await clickButton(p, 'Play now');
    await p.waitForTimeout(600);
    const afterPlay = { root: await rootInfo(p), state: await st(p) };
    await p.reload({ waitUntil: 'networkidle' });
    await p.waitForTimeout(700);
    const afterReload = { root: await rootInfo(p), state: await st(p) };
    log('C9 CORRUPT JSON', { beforePlay, afterPlay, afterReload });
    await shot(p, 'breaker/c9-corrupt-after-play.png');
  } finally { await c.close(); }

  // ---------------------------------------------- B9 impossible profile seeds
  const seeds = [
    { name: 'core-0', patch: { core: 0, credits: 1000, best: {} }, shot: 'breaker/b9-core0.png' },
    { name: 'best-1e9-neg-credits', patch: { core: 2, credits: -50, best: { porch: 1e9 } }, shot: 'breaker/b9-best-1e9.png' },
    { name: 'garbage-fields', patch: { core: 'x', credits: 'lots', best: { porch: -4, doors: 99 } }, shot: 'breaker/b9-garbage.png' },
  ];
  for (const cfg of seeds) {
    const g = await openGame({ seed: cfg.patch, browser });
    const p = g.page;
    try {
      await p.waitForTimeout(700);
      const info = await p.evaluate(() => ({
        hasPw: !!window.__pw, screen: window.__pw?.game?.screen ?? null,
        core: window.__pw?.game?.profile?.core ?? null,
        credits: window.__pw?.game?.profile?.credits ?? null,
        bestPorch: window.__pw?.game?.profile?.best?.porch ?? null,
        totalStarsText: document.querySelector('.topbar .chip:nth-of-type(2)')?.innerText.replace(/\s+/g, ' ') ?? null,
        rootChildren: document.querySelector('#root')?.childElementCount ?? -1,
        rootText: (document.querySelector('#root')?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 220),
      })).catch((e) => ({ evalError: String(e.message) }));
      let porch = null;
      if (info.hasPw && info.screen === 'home') {
        await clickButton(p, 'The Map').catch(() => {});
        await p.waitForTimeout(300);
        await clickButton(p, '1. Porch Light').catch(() => {});
        await p.waitForTimeout(500);
        porch = { dialogs: await p.locator('[role="dialog"]').count().catch(() => -1), root: await p.evaluate(() => (document.querySelector('#root')?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 120)).catch(() => null) };
      }
      log(`B9 SEED ${cfg.name}`, { info, porch, errors: errorSummary(g.errors) });
      await shot(p, cfg.shot);
    } finally { await g.close(); }
  }

  // ---------------------------------------------- error boundary (injected in-memory crash)
  const eb = await openGame({ seed: SEED, browser });
  try {
    const p = eb.page;
    await p.waitForTimeout(400);
    await p.evaluate(() => { window.__pw.game.profile.best.porch = 1e9; window.__pw.game.changed(); });
    await p.waitForTimeout(900);
    const crash = { root: await rootInfo(p), state: await st(p).catch((e) => ({ readError: String(e.message) })), errors: errorSummary(eb.errors) };
    await shot(p, 'breaker/b9-error-boundary.png');
    let recovery = null;
    const reset = p.getByRole('button', { name: /Reset save/ });
    if (await reset.count()) {
      await reset.click();
      await p.waitForTimeout(1200);
      recovery = { root: await rootInfo(p), state: await st(p).catch((e) => ({ readError: String(e.message) })) };
      await shot(p, 'breaker/b9-error-boundary-recovered.png');
    }
    log('B9 ERROR BOUNDARY', { crash, recovery });
  } finally { await eb.close(); }
} catch (e) {
  console.log('\n!!! SCRIPT THREW !!!\n' + (e?.stack ?? e));
  await shot(main.page, 'breaker/99-script2-crash.png').catch(() => {});
} finally {
  await browser.close();
}
