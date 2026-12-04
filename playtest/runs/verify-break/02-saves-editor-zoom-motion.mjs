// VERIFY-BREAK 02 — B2 retest, B9/C9 corrupt saves, C8 editor refusals, B10 200% zoom HUD, D10 reduced motion.
// Shortcuts: raw localStorage seeds (disclosed); state read via __pw; D10 compares canvas pixels over time.
import { chromium } from 'playwright';
import {
  openGame, baseProfile, readState, clickButton, waitForScreen, waitForRaid, shot, errorSummary,
  rightClickNode, placeBuilding, clickNode,
} from '../../lib.mjs';
import { writeFile } from 'node:fs/promises';

const out = {};
const log = (tag, obj) => { out[tag] = obj; console.log(`\n=== ${tag} ===\n` + JSON.stringify(obj)); };
const allErrors = [];
const BASE = process.env.PW_BASE ?? 'http://localhost:5199';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const SEED5 = { core: 5, credits: 10000, raidsPlayed: 3, best: { porch: 3, doors: 3, watch: 3 } };

// ---------------------------------------------------------------- B2 retest (help over attack)
{
  const { page, errors, close } = await openGame({ seed: SEED5, browser });
  try {
    await clickButton(page, 'The Map'); await waitForScreen(page, 'map');
    await clickButton(page, '1. Porch Light'); await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
    await clickButton(page, 'Start now'); await waitForRaid(page, 'attack');
    await page.getByRole('button', { name: 'Help and controls' }).click(); await page.waitForTimeout(250);
    const a = await readState(page);
    const focusTag = await page.evaluate(() => ({ tag: document.activeElement?.tagName, text: document.activeElement?.innerText?.slice(0, 30) }));
    const tick0 = a.raid.tick;
    // Space via a non-button target: dispatch on the dialog element itself.
    await page.evaluate(() => document.querySelector('[role="dialog"]')?.focus?.());
    await page.keyboard.press('Space'); await page.waitForTimeout(200);
    await page.keyboard.press('f'); await page.waitForTimeout(150);
    const b = await readState(page);
    await shot(page, 'verify-break/b2-help-over-attack.png');
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const c = await readState(page);
    log('B2 Help over attack: Space/f suspended, Escape closes', { helpOpenAfterOpen: a.helpOpen, focusOnOpen: focusTag, pausedBefore: a.raid.paused, speedBefore: a.raid.speed, helpStillOpen: b.helpOpen, pausedAfterSpace: b.raid.paused, speedAfterF: b.raid.speed, helpAfterEscape: c.helpOpen, screenAfterEscape: c.screen, phase: c.raid?.phase, tick0, tickNow: c.raid?.tick });
  } catch (e) { log('ERROR B2', String(e.stack ?? e).slice(0, 500)); }
  allErrors.push(...errors.map((e) => ({ s: 'B2', ...e })));
  await close();
}

// ---------------------------------------------------------------- B9 / C9 corrupt saves
async function corrupt(name, raw) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript((r) => { if (!sessionStorage.getItem('pw.seedInit')) { localStorage.setItem('pw.profile.v1', r); sessionStorage.setItem('pw.seedInit', '1'); } }, raw);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push({ kind: 'pageerror', text: String(e.message) }));
  page.on('console', (m) => { if (m.type() === 'error') errors.push({ kind: 'console', text: m.text().slice(0, 200) }); });
  const res = {};
  try {
    await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(600);
    const snap = () => page.evaluate(() => ({
      body: document.body.innerText.replace(/\s+/g, ' ').slice(0, 200),
      rootChildren: document.querySelector('#root')?.childElementCount ?? -1,
      crash: !!document.querySelector('.crash'),
      notice: document.querySelector('.save-notice')?.innerText?.replace(/\s+/g, ' ') ?? null,
      keys: Object.keys(localStorage).filter((k) => k.startsWith('pw.')),
      profile: (() => { try { const p = JSON.parse(localStorage.getItem('pw.profile.v1')); return p && { core: p.core, best: p.best, credits: p.credits }; } catch { return 'unparseable:' + localStorage.getItem('pw.profile.v1')?.slice(0, 30); } })(),
      game: window.__pw?.game ? { screen: window.__pw.game.screen, core: window.__pw.game.profile.core, best: window.__pw.game.profile.best, credits: Math.floor(window.__pw.game.profile.credits) } : null,
    }));
    res.load = await snap();
    await shot(page, `verify-break/b9-${name}-load.png`);
    // Exercise the crash paths: Map + Porch Light ArmyBuilder.
    const mapBtn = page.getByRole('button', { name: 'The Map' }).first();
    const play = page.getByRole('button', { name: /Play now|Play/ }).first();
    if (!(await mapBtn.count()) && (await play.count())) { await play.click(); await page.waitForTimeout(500); }
    if (await page.getByRole('button', { name: 'The Map' }).count()) {
      await clickButton(page, 'The Map'); await page.waitForTimeout(300);
      await clickButton(page, '1. Porch Light').catch((e) => { res.porchErr = String(e.message).slice(0, 120); });
      await page.waitForTimeout(400);
      res.army = { dialog: await page.getByRole('dialog').count(), text: await page.evaluate(() => document.querySelector('[role="dialog"]')?.innerText.replace(/\s+/g, ' ').slice(0, 160) ?? null) };
      await shot(page, `verify-break/b9-${name}-army.png`);
    }
    res.after = await snap();
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(500);
    res.afterReload = await snap();
  } catch (e) { res.error = String(e.stack ?? e).slice(0, 400); await shot(page, `verify-break/b9-${name}-error.png`); }
  res.errors = errors;
  allErrors.push(...errors.map((e) => ({ s: `B9-${name}`, ...e })));
  log(`B9/C9 ${name}`, res);
  await context.close();
}
await corrupt('core0', JSON.stringify(baseProfile({ core: 0, credits: 500 })));
await corrupt('best1e9', JSON.stringify(baseProfile({ best: { porch: 1e9 }, credits: -50 })));
await corrupt('badjson', '{bad json');

// ---------------------------------------------------------------- C8 editor refusals + NOC sell
{
  const { page, errors, close } = await openGame({ seed: SEED5, browser });
  try {
    await clickButton(page, 'Edit network'); await waitForScreen(page, 'editor');
    const n0 = (await readState(page)).layout.nodes.length;
    await placeBuilding(page, 'router', 20, 20); await page.waitForTimeout(200);
    const ov = await readState(page);
    await shot(page, 'verify-break/c8-overlap.png');
    await page.keyboard.press('Escape');
    await placeBuilding(page, 'router', 47, 47); await page.waitForTimeout(200);
    const oob = await readState(page);
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    log('C8 overlap / out-of-bounds', { nodes: n0, afterOverlap: ov.layout.nodes.length, overlapToasts: ov.toasts, afterOob: oob.layout.nodes.length, oobToasts: oob.toasts, domToasts: await page.evaluate(() => [...document.querySelectorAll('.toast, [role="status"]')].map((t) => t.innerText).slice(0, 6)) });

    await rightClickNode(page, 1); await page.waitForTimeout(200);
    const menu = await page.evaluate(() => document.querySelector('[role="menu"]')?.innerText.replace(/\s+/g, ' ') ?? null);
    const item = page.getByRole('menuitem').filter({ hasText: /Sell|Delete/ }).first();
    const nativeDialogs = [];
    page.on('dialog', (d) => { nativeDialogs.push(d.message()); d.dismiss(); });
    await item.click(); await page.waitForTimeout(250);
    const s1 = await readState(page);
    const confirmUi = await page.evaluate(() => document.querySelector('[role="alertdialog"], [role="dialog"], [role="menu"]')?.innerText.replace(/\s+/g, ' ').slice(0, 200) ?? null);
    await shot(page, 'verify-break/c8-sell-noc-confirm.png');
    log('C8 sell only NOC', { menu, nocStillThere: s1.layout.nodes.some((n) => n.kind === 'noc'), nativeDialogs, confirmUi, toasts: s1.toasts, menuState: s1.menu });
  } catch (e) { log('ERROR C8', String(e.stack ?? e).slice(0, 500)); await shot(page, 'verify-break/c8-error.png'); }
  allErrors.push(...errors.map((e) => ({ s: 'C8', ...e })));
  await close();
}

// ---------------------------------------------------------------- B10 720x450 HUD
{
  const { page, errors, close } = await openGame({ seed: SEED5, browser, viewport: { width: 720, height: 450 } });
  const rects = () => page.evaluate(() => {
    const q = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) }; };
    const hud = document.querySelector('.hud-top');
    const kids = hud ? [...hud.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.innerText?.trim()) : [];
    const clipped = kids.map((e) => ({ t: e.innerText.trim().slice(0, 30), ...q(e) })).filter((r) => r.x < 0 || r.right > innerWidth || r.y < 0);
    return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, hudTop: hud && q(hud), hudBottom: document.querySelector('.hud-bottom') && q(document.querySelector('.hud-bottom')), clippedLeaves: clipped, leafCount: kids.length, sampleLeaves: kids.slice(0, 12).map((e) => e.innerText.trim().slice(0, 24)) };
  });
  try {
    await clickButton(page, 'The Map'); await waitForScreen(page, 'map');
    await clickButton(page, '1. Porch Light'); await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
    log('B10 720x450 scout HUD', await rects());
    await shot(page, 'verify-break/b10-720x450-scout.png');
    await clickButton(page, 'Start now'); await waitForRaid(page, 'attack');
    log('B10 720x450 attack HUD', await rects());
    await shot(page, 'verify-break/b10-720x450-attack.png');
  } catch (e) { log('ERROR B10', String(e.stack ?? e).slice(0, 500)); await shot(page, 'verify-break/b10-error.png'); }
  allErrors.push(...errors.map((e) => ({ s: 'B10', ...e })));
  await close();
}

// ---------------------------------------------------------------- D10 reduced motion
async function motion(mode) {
  const { page, errors, close } = await openGame({ seed: SEED5, browser, reducedMotion: mode });
  const res = {};
  try {
    res.flag = await page.evaluate(() => ({ stage: window.__pw.stage.reducedMotion, mq: matchMedia('(prefers-reduced-motion: reduce)').matches }));
    // Home board: compare canvas pixels at several moments.
    const grab = async () => (await page.locator('.stage canvas').first().screenshot());
    const frames = [];
    for (let i = 0; i < 4; i++) { frames.push(await grab()); await page.waitForTimeout(170); }
    const diff = (a, b) => { let d = 0; const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) d++; return d + Math.abs(a.length - b.length); };
    res.homeByteDiffs = frames.slice(1).map((f, i) => diff(frames[i], f));
    await shot(page, `verify-break/d10-home-${mode}.png`);
    // Raid scout board as well (unreachable flicker uses the same pulse).
    await clickButton(page, 'The Map'); await waitForScreen(page, 'map');
    await clickButton(page, '1. Porch Light'); await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
    await page.evaluate(() => { const r = window.__pw.game.raid; r.paused = true; window.__pw.game.changed(); });
    await page.waitForTimeout(300);
    const rf = [];
    for (let i = 0; i < 4; i++) { rf.push(await grab()); await page.waitForTimeout(170); }
    res.raidPausedByteDiffs = rf.slice(1).map((f, i) => diff(rf[i], f));
    res.cssAnim = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName ?? a.constructor.name).slice(0, 10));
  } catch (e) { res.error = String(e.stack ?? e).slice(0, 400); }
  allErrors.push(...errors.map((e) => ({ s: `D10-${mode}`, ...e })));
  log(`D10 ${mode}`, res);
  await close();
}
await motion('reduce');
await motion('no-preference');

log('ERRORS', allErrors);
await writeFile('playtest/runs/verify-break/02-out.json', JSON.stringify(out, null, 2));
console.log('\n' + errorSummary(allErrors));
await browser.close();
