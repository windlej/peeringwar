// VERIFY-BREAK 01 — B1, B2, C13 (modals/focus), A1 (scoped keyboard), B11, D8 (semantics).
// Shortcuts: seeded profile (core 5 for B1/B2, default Core 1 for the keyboard raid); state read via __pw only.
import {
  openGame, readState, clickButton, waitForScreen, waitForRaid, shot, errorSummary,
} from '../../lib.mjs';
import { writeFile, mkdir } from 'node:fs/promises';

const out = {};
const log = (tag, obj) => { out[tag] = obj; console.log(`\n=== ${tag} ===\n` + JSON.stringify(obj)); };
const focus = (page) => page.evaluate(() => {
  const a = document.activeElement;
  const d = a?.closest('[role="dialog"]');
  return { tag: a?.tagName, cls: a?.className?.toString?.().slice(0, 40), text: (a?.innerText || a?.getAttribute?.('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 60), inDialog: !!d, dialog: d?.getAttribute('aria-labelledby') ?? d?.getAttribute('aria-label') ?? null };
});
async function tabTo(page, re, max = 60, key = 'Tab') {
  const seen = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(key); await page.waitForTimeout(30);
    const f = await focus(page);
    seen.push(f.text);
    if (re.test(f.text)) return { ok: true, steps: i + 1, f };
  }
  return { ok: false, seen: seen.slice(0, 25) };
}
const SEED5 = { core: 5, credits: 10000, raidsPlayed: 3, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3, star: 3, ring: 3, maze: 3 } };
const allErrors = [];

// ---------------------------------------------------------------- B1 / C13 / B2
{
  const { page, errors, browser, close } = await openGame({ seed: SEED5 });
  try {
    await clickButton(page, 'The Map');
    await waitForScreen(page, 'map');
    log('C13 focus after Home->Map', await focus(page));
    const mapHeading = await page.evaluate(() => [...document.querySelectorAll('h1')].map((h) => h.innerText.replace(/\s+/g, ' ').trim()));
    log('D8 map h1', mapHeading);
    log('D8 map ariaSnapshot h1', await page.locator('h1').first().ariaSnapshot().catch((e) => String(e)));

    await clickButton(page, '1. Porch Light');
    await page.waitForTimeout(250);
    const armyFocus = await focus(page);
    const trap = [];
    for (let i = 0; i < 25; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(25); trap.push((await focus(page)).inDialog); }
    log('B1 army open focus + 25 Tabs stay in dialog', { armyFocus, allInDialog: trap.every(Boolean), outside: trap.filter((x) => !x).length });
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const afterEsc = await readState(page);
    log('B1 Escape over ArmyBuilder', { screen: afterEsc.screen, armyDialogs: await page.getByRole('dialog').count(), focus: await focus(page) });
    await shot(page, 'verify-break/b1-after-escape.png');

    // Help from Map: trap + restore.
    await page.getByRole('button', { name: 'Help and controls' }).focus();
    await page.keyboard.press('Enter'); await page.waitForTimeout(250);
    const hTrap = [];
    for (let i = 0; i < 20; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(25); hTrap.push((await focus(page)).inDialog); }
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    log('C13 Help trap + restore', { allInDialog: hTrap.every(Boolean), helpOpenAfterEsc: (await readState(page)).helpOpen, screen: (await readState(page)).screen, focusAfter: await focus(page) });

    // B2: Help over a running raid.
    await clickButton(page, '1. Porch Light');
    await clickButton(page, 'Start raid');
    await waitForRaid(page, 'scout');
    log('C13 focus at raid start', await focus(page));
    log('D8 raid main', await page.evaluate(() => {
      const m = document.querySelector('main');
      const h = m?.querySelector('h1,h2,h3');
      const st = [...document.querySelectorAll('[aria-label]')].filter((e) => e.tagName === 'DIV').map((e) => ({ label: e.getAttribute('aria-label'), role: e.getAttribute('role') }));
      return { mainLabel: m?.getAttribute('aria-label'), mainLabelledby: m?.getAttribute('aria-labelledby'), heading: h ? { tag: h.tagName, text: h.innerText.trim().slice(0, 80), cls: h.className } : null, labelledDivs: st };
    }));
    await clickButton(page, 'Start now');
    await waitForRaid(page, 'attack');
    await page.keyboard.press('?'); await page.waitForTimeout(250);
    const t0 = await readState(page);
    await page.keyboard.press('Space'); await page.waitForTimeout(200);
    const t1 = await readState(page);
    log('B2 Space with Help open over raid', { helpOpen: t1.helpOpen, pausedBefore: t0.raid.paused, pausedAfter: t1.raid.paused });
    await shot(page, 'verify-break/b2-help-over-raid.png');
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const t2 = await readState(page);
    log('B2 Escape closes Help over raid', { helpOpen: t2.helpOpen, screen: t2.screen, phase: t2.raid?.phase, focus: await focus(page) });

    // End the raid via the danger button and test Help over the result.
    page.once('dialog', (d) => d.accept());
    const endBtn = page.getByRole('button', { name: /End raid/ }).first();
    await endBtn.click(); await page.waitForTimeout(400);
    const confirm = page.getByRole('button', { name: /End raid|Abandon|Yes/ });
    if ((await readState(page)).raid?.phase !== 'ended' && await confirm.count()) { await confirm.last().click(); await page.waitForTimeout(400); }
    await page.waitForFunction(() => window.__pw.game.raid?.phase === 'ended', null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(500);
    const rs = await readState(page);
    log('B1 result dialog initial focus', { phase: rs.raid?.phase, resultOpen: rs.resultOpen, focus: await focus(page) });
    await page.keyboard.press('?'); await page.waitForTimeout(250);
    const hr = await readState(page);
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const hr2 = await readState(page);
    log('B2 Escape with Help over result', { helpOpenBefore: hr.helpOpen, helpOpenAfter: hr2.helpOpen, screenAfter: hr2.screen, resultOpenAfter: hr2.resultOpen });
    await shot(page, 'verify-break/b2-result-after-help-escape.png');
  } catch (e) { log('ERROR section B1/B2', String(e.stack ?? e).slice(0, 600)); await shot(page, 'verify-break/err-b1b2.png'); }
  allErrors.push(...errors.map((e) => ({ s: 'B1/B2', ...e })));

  // ---------------------------------------------------------- A1 editor + B11 board labels
  const ed = await openGame({ seed: SEED5, browser });
  try {
    const p = ed.page;
    log('B11 home canvas', await p.evaluate(() => { const c = document.querySelector('.stage canvas'); return { role: c?.getAttribute('role'), label: c?.getAttribute('aria-label'), tabIndex: c?.tabIndex }; }));
    await clickButton(p, 'Edit network');
    await waitForScreen(p, 'editor');
    log('C13 focus entering editor', await focus(p));
    const tabs = [];
    for (let i = 0; i < 6; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(40); tabs.push((await focus(p)).text); }
    log('A1 Tab in editor moves focus', tabs);
    log('B11 editor canvas', await p.evaluate(() => { const c = document.querySelector('.stage canvas'); return { role: c?.getAttribute('role'), label: c?.getAttribute('aria-label') }; }));
    // T toggles copper/fiber (move focus off any button first).
    await p.evaluate(() => document.activeElement?.blur());
    const tierBefore = await p.evaluate(() => window.__pw.game.ed.tier ?? window.__pw.game.ed.cableTier ?? null);
    await p.keyboard.press('t'); await p.waitForTimeout(120);
    const tierAfter = await p.evaluate(() => window.__pw.game.ed.tier ?? window.__pw.game.ed.cableTier ?? null);
    log('A1 T toggles cable tier', { tierBefore, tierAfter, toasts: (await readState(p)).toasts, edKeys: await p.evaluate(() => Object.keys(window.__pw.game.ed)) });
    await shot(p, 'verify-break/a1-editor-tab.png');
  } catch (e) { log('ERROR section editor', String(e.stack ?? e).slice(0, 600)); }
  allErrors.push(...ed.errors.map((e) => ({ s: 'editor', ...e })));
  await ed.close();

  // ---------------------------------------------------------- A1 keyboard-only campaign raid (Core 1)
  const kb = await openGame({ seed: true, browser });
  try {
    const p = kb.page;
    const steps = {};
    steps.toMap = await tabTo(p, /^The Map/);
    await p.keyboard.press('Enter'); await waitForScreen(p, 'map');
    steps.toPorch = await tabTo(p, /Porch Light/);
    await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    steps.toStart = await tabTo(p, /^Start raid/);
    await p.keyboard.press('Enter'); await waitForRaid(p, 'scout');
    steps.raidCanvas = await p.evaluate(() => { const c = document.querySelector('.stage canvas'); return { role: c?.getAttribute('role'), label: c?.getAttribute('aria-label') }; });
    steps.borderGroup = await p.evaluate(() => { const g = document.querySelector('.border-list'); return g ? { label: g.getAttribute('aria-label'), buttons: [...g.querySelectorAll('button')].map((b) => b.innerText.replace(/\s+/g, ' ')) } : null; });
    await shot(p, 'verify-break/a1-kb-raid-scout.png');
    steps.toBorderScout = await tabTo(p, /^Border Router/);
    await p.keyboard.press('Enter'); await p.waitForTimeout(250);
    steps.previewAfterEnter = await p.evaluate(() => window.__pw.game.raid?.preview?.border ?? null);
    steps.toStartNow = await tabTo(p, /Start now/);
    await p.keyboard.press('Enter'); await waitForRaid(p, 'attack');
    steps.groupInAttack = await p.evaluate(() => document.querySelector('.border-list')?.getAttribute('aria-label'));
    steps.toBorderAttack = await tabTo(p, /^Border Router/);
    const army0 = (await readState(p)).raid.armyLeft;
    await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    const army1 = (await readState(p)).raid.armyLeft;
    steps.enterDeploys = { army0, army1 };
    await shot(p, 'verify-break/a1-kb-raid-attack.png');
    // Keep pressing Enter on the focused border, one squad per ~1.2s (game time 1x), until the raid ends.
    const t0 = Date.now();
    while (Date.now() - t0 < 120000) {
      const s = await readState(p);
      if (s.raid?.phase === 'ended' || s.resultOpen) break;
      const f = await focus(p);
      if (!/^Border Router/.test(f.text)) { const r = await tabTo(p, /^Border Router/, 40); if (!r.ok) { steps.lostFocus = f; break; } }
      if (Object.values(s.raid.armyLeft).some((n) => n > 0)) await p.keyboard.press('Enter');
      await p.waitForTimeout(1200);
    }
    const end = await readState(p);
    steps.result = { phase: end.raid?.phase, result: end.raid?.result, resultOpen: end.resultOpen, focus: await focus(p), elapsedMs: Date.now() - t0 };
    await shot(p, 'verify-break/a1-kb-raid-result.png');
    steps.toContinue = await tabTo(p, /Map|Continue|Next|Home/, 15);
    if (steps.toContinue.ok) { await p.keyboard.press('Enter'); await p.waitForTimeout(400); }
    steps.after = { screen: (await readState(p)).screen, best: (await readState(p)).best };
    log('A1 keyboard-only campaign raid', steps);
  } catch (e) { log('ERROR section kb raid', String(e.stack ?? e).slice(0, 600)); await shot(kb.page, 'verify-break/err-kb.png'); }
  allErrors.push(...kb.errors.map((e) => ({ s: 'kb', ...e })));
  await kb.close();
  await close();
}

log('ERRORS', allErrors);
await mkdir('playtest/runs/verify-break', { recursive: true });
await writeFile('playtest/runs/verify-break/01-out.json', JSON.stringify(out, null, 2));
console.log('\n' + errorSummary(allErrors));
