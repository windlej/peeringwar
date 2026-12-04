// BREAKER round 2 — error boundary (browser), double-start, rapid keys, modal stacking.
import {
  openGame, readState, clickButton, clickNode, waitForScreen, waitForRaid, shot, errorSummary,
} from '../../../lib.mjs';

const SEED = {
  core: 5, credits: 10000, raidsPlayed: 3,
  best: {
    porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3, star: 3,
    ring: 3, maze: 3, bump: 3, ecmp: 3, fronts: 3, fortress: 3, failopen: 3,
  },
};
const log = (tag, obj) => console.log(`\n=== ${tag} ===\n` + JSON.stringify(obj));
const info = (page) => page.evaluate(() => ({
  crash: !!document.querySelector('.crash'),
  crashText: document.querySelector('.crash')?.innerText.replace(/\s+/g, ' ').slice(0, 240) ?? null,
  rootText: (document.querySelector('#root')?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 220),
  rootChildren: document.querySelector('#root')?.childElementCount ?? -1,
  dialogs: document.querySelectorAll('[role="dialog"], [role="alertdialog"]').length,
  active: (document.activeElement?.innerText ?? '').trim().replace(/\s+/g, ' ').slice(0, 50),
  inDialog: !!document.activeElement?.closest('[role="dialog"], [role="alertdialog"]'),
  helpOpen: !!document.querySelector('[role="dialog"][aria-labelledby="help-h"]'),
  armyOpen: !!document.querySelector('[role="dialog"][aria-labelledby="army-h"]'),
  storageKeys: Object.keys(localStorage).filter((k) => k.startsWith('pw.profile')),
  screen: window.__pw?.game?.screen ?? null,
}));

const b = await openGame({ seed: SEED });
const browser = b.browser;

try {
  // ---------------------------------------------- error boundary, triggered via ArmyBuilder
  const p = b.page;
  const errors = b.errors;
  await p.evaluate(() => { window.__pw.game.profile.best.porch = 1e9; window.__pw.game.changed(); });
  await p.waitForTimeout(300);
  await clickButton(p, 'The Map');
  await waitForScreen(p, 'map');
  await clickButton(p, '1. Porch Light');
  await p.waitForTimeout(900);
  const crash = { info: await info(p), errors: errorSummary(errors) };
  await shot(p, 'breaker/b9-error-boundary-crash.png');
  let recovery = null;
  const reset = p.getByRole('button', { name: /Reset save/ });
  if (await reset.count()) {
    await reset.click();
    await p.waitForTimeout(1400);
    recovery = { info: await info(p), errors: errorSummary(errors) };
    await shot(p, 'breaker/b9-error-boundary-recovered.png');
  }
  log('ERROR BOUNDARY (in-memory 1e9 stars)', { crash, recovery });
  await b.context.close();

  // ---------------------------------------------- double-start + rapid keys + border spam
  const g = await openGame({ seed: SEED, browser });
  try {
    const q = g.page;
    await clickButton(q, 'The Map');
    await waitForScreen(q, 'map');
    await clickButton(q, '1. Porch Light');
    await q.waitForTimeout(250);
    let dblErr = null;
    try { await q.getByRole('button', { name: 'Start raid' }).first().dblclick({ delay: 20 }); } catch (e) { dblErr = String(e.message).slice(0, 120); }
    await q.waitForTimeout(500);
    let s = await readState(q);
    const doubleStart = { dblErr, phase: s.raid?.phase, dialogs: await q.locator('[role="dialog"]').count(), screen: s.screen, toasts: s.toasts };

    await clickButton(q, 'Start now');
    await waitForRaid(q, 'attack');
    for (let i = 0; i < 15; i++) { await q.keyboard.press('Space'); await q.keyboard.press('f'); }
    await q.waitForTimeout(150);
    s = await readState(q);
    const rapidKeys = { phase: s.raid?.phase, paused: s.raid?.paused, speed: s.raid?.speed, toasts: s.toasts };

    if (s.raid?.paused) { await q.keyboard.press('Space'); await q.waitForTimeout(100); }
    const borders = s.raid.targets.filter((n) => n.kind === 'border').map((n) => n.id);
    const before = { ...(await readState(q)).raid.armyLeft };
    for (let i = 0; i < 30; i++) await clickNode(q, borders[i % borders.length], { settle: 6 });
    await q.waitForTimeout(800);
    const afterState = await readState(q);
    const borderSpam = {
      before, after: afterState.raid?.armyLeft,
      anyNegative: Object.values(afterState.raid?.armyLeft ?? {}).some((n) => n < 0 || !Number.isFinite(n)),
      credits: afterState.credits, tick: afterState.raid?.tick, phase: afterState.raid?.phase,
    };
    log('DOUBLE START / RAPID KEYS / BORDER SPAM', { doubleStart, rapidKeys, borderSpam, errors: errorSummary(g.errors) });
    await shot(q, 'breaker/rapid-spam.png');

    // -------------------------------------------- modal stacking: Help over ArmyBuilder
    await clickButton(q, 'End raid').catch(() => {});
    const endConfirm = q.getByRole('alertdialog').filter({ hasText: 'End this raid now?' });
    if (await endConfirm.count()) await endConfirm.getByRole('button', { name: 'End raid', exact: true }).click();
    await waitForRaid(q, 'ended', 6000).catch(() => {});
    await clickButton(q, 'Back to the Map').catch(() => {});
    await waitForScreen(q, 'map').catch(() => {});
    await clickButton(q, '1. Porch Light');
    await q.waitForTimeout(250);
    const armyOnly = await info(q);
    await q.keyboard.press('?');
    await q.waitForTimeout(250);
    const bothOpen = await info(q);
    await q.keyboard.press('Escape');
    await q.waitForTimeout(300);
    const helpClosed = await info(q);
    await q.keyboard.press('Escape');
    await q.waitForTimeout(300);
    const allClosed = await info(q);
    log('MODAL STACK: HELP OVER ARMY', { armyOnly, bothOpen, helpClosed, allClosed });
    await shot(q, 'breaker/help-over-army.png');
  } finally { await g.close(); }
} catch (e) {
  console.log('\n!!! SCRIPT THREW !!!\n' + (e?.stack ?? e));
  await shot(b.page, 'breaker/99-script3-crash.png').catch(() => {});
} finally {
  await browser.close();
}
