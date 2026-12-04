// BREAKER round 2 — verify B1/B2/B3/C8 + fresh adversarial pass.
// Seed: Core 5, ₵10,000, all 3★. Viewport 1440×900 (audio: none).
import {
  openGame, readState, clickButton, clickNode, rightClickNode, waitForScreen, waitForRaid,
  placeBuilding, selectBuild, clickTile, press, shot, errorSummary,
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
    raid: s.raid && { phase: s.raid.phase, tick: s.raid.tick, paused: s.raid.paused, speed: s.raid.speed, result: s.raid.result },
    dialogs: await page.locator('[role="dialog"], [role="alertdialog"]').count(),
  };
};
const focus = (page) => page.evaluate(() => {
  const a = document.activeElement;
  const d = a?.closest('[role="dialog"], [role="alertdialog"]');
  return {
    tag: a?.tagName, id: a?.id || null,
    text: (a?.innerText ?? a?.getAttribute?.('aria-label') ?? '').trim().replace(/\s+/g, ' ').slice(0, 55),
    inDialog: !!d, dialogLabel: d?.getAttribute('aria-labelledby') ?? null,
  };
});
const toastHas = async (page, re) => (await readState(page)).toasts.some((t) => re.test(t));

const main = await openGame({ seed: SEED });
const browser = main.browser;
const { page, errors } = main;

const startPorchToAttack = async (p) => {
  await clickButton(p, 'The Map').catch(() => {});
  await waitForScreen(p, 'map');
  await clickButton(p, '1. Porch Light');
  await clickButton(p, 'Start raid');
  await waitForRaid(p, 'scout');
  await clickButton(p, 'Start now');
  await waitForRaid(p, 'attack');
};
const endRaidConfirmed = async (p) => {
  await clickButton(p, 'End raid');
  const confirm = p.getByRole('alertdialog').filter({ hasText: 'End this raid now?' });
  await confirm.waitFor({ timeout: 4000 }).catch(() => {});
  if (await confirm.count()) await confirm.getByRole('button', { name: 'End raid', exact: true }).click();
  await waitForRaid(p, 'ended', 8000).catch(() => {});
};

try {
  // ---------------------------------------------------------------- B1 Army focus trap / Esc
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await clickButton(page, '1. Porch Light');
  await page.waitForTimeout(250);
  const armyOpen = { state: await st(page), focus: await focus(page) };

  const tabRows = [];
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(25);
    const f = await focus(page);
    tabRows.push({ i: i + 1, inDialog: f.inDialog, text: f.text });
  }
  const outside = tabRows.filter((r) => !r.inDialog).length;
  log('B1 ARMY OPEN + 25 TABS', {
    armyOpen, outsideTabs: outside, uniqueTargets: [...new Set(tabRows.map((r) => r.text))],
  });
  await shot(page, 'breaker/b1-army-focus.png');

  await press(page, 'Escape');
  await page.waitForTimeout(250);
  log('B1 ESC ONCE', { state: await st(page), focus: await focus(page) });
  await shot(page, 'breaker/b1-army-after-escape.png');

  // Fresh: double Escape (rapid input) — does the second press navigate Map→Home?
  await clickButton(page, '1. Porch Light');
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  log('B1 DOUBLE ESC', { state: await st(page), focus: await focus(page) });

  // ---------------------------------------------------------------- B1 result dialog focus
  await startPorchToAttack(page);
  await endRaidConfirmed(page);
  await page.waitForTimeout(300);
  log('B1 RESULT FOCUS', { state: await st(page), focus: await focus(page) });
  await shot(page, 'breaker/b1-result-focus.png');
  await clickButton(page, 'Back to the Map').catch(() => {});
  await waitForScreen(page, 'map').catch(() => {});

  // ---------------------------------------------------------------- B2 Help over a live raid
  await startPorchToAttack(page);
  const border = (await readState(page)).raid.targets.find((n) => n.kind === 'border').id;
  await clickNode(page, border);
  await page.waitForTimeout(200);
  await press(page, '?');
  const helpAttackOpen = { state: await st(page), focus: await focus(page) };
  const speedBefore = (await readState(page)).raid.speed;

  await press(page, 'f');
  const afterF = await st(page);
  await page.keyboard.press(' ');
  await page.waitForTimeout(250);
  const afterSpace = { state: await st(page), focus: await focus(page) };
  log('B2 HELP OVER ATTACK: F / SPACE', {
    helpAttackOpen, speedBefore, afterF: { speed: afterF.raid?.speed, paused: afterF.raid?.paused, helpOpen: afterF.helpOpen },
    afterSpace,
  });
  // Re-open if Space activated the focused "Got it" button.
  if (!afterSpace.state.helpOpen) { await press(page, '?'); }
  await press(page, 'Escape');
  await page.waitForTimeout(250);
  log('B2 ESC ONCE OVER ATTACK', { state: await st(page), focus: await focus(page) });
  await shot(page, 'breaker/b2-help-after-escape.png');

  // ---------------------------------------------------------------- B3 Back to the Map confirm
  await clickButton(page, 'Back to the Map');
  await page.waitForTimeout(200);
  const confirmOpen = {
    state: await st(page),
    dialogText: await page.evaluate(() => document.querySelector('.abandon-confirm')?.innerText.replace(/\s+/g, ' ').slice(0, 160) ?? null),
    focus: await focus(page),
  };
  await shot(page, 'breaker/b3-abandon-confirm.png');
  const keep = page.getByRole('button', { name: 'Keep raiding' });
  if (await keep.count()) await keep.click();
  await page.waitForTimeout(200);
  const afterKeep = await st(page);
  await clickButton(page, 'Back to the Map');
  await page.waitForTimeout(150);
  const abandon = page.getByRole('button', { name: 'Abandon raid' });
  if (await abandon.count()) await abandon.click();
  await waitForRaid(page, 'ended', 8000).catch(() => {});
  await page.waitForTimeout(300);
  log('B3 ABANDON FLOW', { confirmOpen, afterKeep, afterAbandon: { state: await st(page), focus: await focus(page) } });
  await shot(page, 'breaker/b3-after-abandon-result.png');
  await clickButton(page, 'Back to the Map').catch(() => {});
  await waitForScreen(page, 'map').catch(() => {});

  // ---------------------------------------------------------------- B3 reload mid-raid notice
  await startPorchToAttack(page);
  await clickNode(page, border);
  await page.waitForTimeout(400);
  const preReload = await st(page);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  const postReload = await st(page);
  await shot(page, 'breaker/b3-reload-abandoned-notice.png');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const postReload2 = await st(page);
  log('B3 RELOAD MID-RAID', { preReload, postReload, secondReload: postReload2 });

  // ---------------------------------------------------------------- C8 editor refusals + NOC sell
  await clickButton(page, 'Edit network');
  await waitForScreen(page, 'editor');
  const credits0 = (await readState(page)).credits;
  const nodes0 = (await readState(page)).layout.nodes.length;

  await selectBuild(page, 'router');
  await clickTile(page, 20.5, 20.5); // ghost centred over the NOC (4×4 at 20,20)
  await page.waitForTimeout(250);
  const overlap = { state: await st(page), credits: (await readState(page)).credits, nodes: (await readState(page)).layout.nodes.length };

  await selectBuild(page, 'router');
  await clickTile(page, 47.5, 47.5); // ghost tile 47 + size 2 > 48
  await page.waitForTimeout(250);
  const outsideLot = { state: await st(page), credits: (await readState(page)).credits, nodes: (await readState(page)).layout.nodes.length };
  await shot(page, 'breaker/c8-outside-lot.png');
  log('C8 REFUSALS', { credits0, nodes0, overlap: { toasts: overlap.state.toasts, credits: overlap.credits, nodes: overlap.nodes }, outsideLot: { toasts: outsideLot.state.toasts, credits: outsideLot.credits, nodes: outsideLot.nodes } });

  // Only NOC: Delete… → confirm (Esc keeps it), then confirm removes, then Ctrl+Z restores.
  await rightClickNode(page, 1);
  await page.waitForTimeout(200);
  await page.getByRole('menuitem', { name: /Delete/ }).click();
  await page.waitForTimeout(250);
  const sellConfirm = {
    dialogs: await page.locator('[role="alertdialog"]').count(),
    text: await page.evaluate(() => document.querySelector('.sell-confirm')?.innerText.replace(/\s+/g, ' ').slice(0, 150) ?? null),
    focus: await focus(page),
  };
  await shot(page, 'breaker/c8-noc-confirm.png');
  await press(page, 'Escape');
  await page.waitForTimeout(250);
  const afterEsc = { state: await st(page), nodes: (await readState(page)).layout.nodes.length, focus: await focus(page) };
  const nocStill = (await readState(page)).layout.nodes.some((n) => n.kind === 'noc');

  await rightClickNode(page, 1);
  await page.getByRole('menuitem', { name: /Delete/ }).click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Remove NOC' }).click();
  await page.waitForTimeout(300);
  const afterRemove = {
    nodes: (await readState(page)).layout.nodes.length,
    hasNoc: (await readState(page)).layout.nodes.some((n) => n.kind === 'noc'),
    issues: (await readState(page)).issues.map((i) => i.code),
    credits: (await readState(page)).credits,
    attackDisabled: await page.getByRole('button', { name: /Test-attack your network/ }).isDisabled().catch(() => null),
  };
  await press(page, 'Control+z');
  await page.waitForTimeout(300);
  const afterUndo = {
    nodes: (await readState(page)).layout.nodes.length,
    hasNoc: (await readState(page)).layout.nodes.some((n) => n.kind === 'noc'),
    credits: (await readState(page)).credits,
    issues: (await readState(page)).issues.map((i) => i.code),
  };
  log('C8 NOC SELL CONFIRM / UNDO', { sellConfirm, afterEsc, nocStill, afterRemove, afterUndo });
  await shot(page, 'breaker/c8-noc-after-undo.png');

  // ---------------------------------------------------------------- economy quick pass (fresh)
  await clickButton(page, 'Done');
  await waitForScreen(page, 'home');
  await clickButton(page, 'Edit network');
  await waitForScreen(page, 'editor');
  const ec0 = (await readState(page)).credits;
  const n0 = (await readState(page)).layout.nodes.length;
  await placeBuilding(page, 'router', 5, 5);
  await page.waitForTimeout(300);
  const ecBuy = { credits: (await readState(page)).credits, nodes: (await readState(page)).layout.nodes.length };
  await press(page, 'Control+z');
  await page.waitForTimeout(250);
  const ecUndo = { credits: (await readState(page)).credits, nodes: (await readState(page)).layout.nodes.length };
  for (let i = 0; i < 8; i++) await page.keyboard.press('Control+z');
  await page.waitForTimeout(250);
  const ecSpam = { credits: (await readState(page)).credits, nodes: (await readState(page)).layout.nodes.length, hasNoc: (await readState(page)).layout.nodes.some((n) => n.kind === 'noc') };
  log('ECONOMY BUY/UNDO/SPAM', { ec0, n0, ecBuy, ecUndo, ecSpam });
  await shot(page, 'breaker/economy-after-undo.png');

  log('MAIN ERRORS', errorSummary(errors));
} catch (e) {
  console.log('\n!!! SCRIPT THREW !!!\n' + (e?.stack ?? e));
  console.log('MAIN ERRORS', errorSummary(errors));
  await shot(page, 'breaker/99-modals-crash.png').catch(() => {});
} finally {
  await main.close();
  await browser.close();
}
