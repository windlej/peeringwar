// Shared Playwright harness for Peering War playtest agents.
//
// The game exposes a dev-only `window.__pw = { game, stage }` handle. We use it
// to read state and to aim canvas clicks precisely; all actual play should go
// through the real UI (clicks, keys) wherever possible.
//
// Usage:
//   import { openGame, readState, clickButton, shot, placeAt } from './lib.mjs';
//   const { page, errors, close } = await openGame({ seed: true });
//   await clickButton(page, 'The Map');
//   await shot(page, 'map.png');

import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SHOTS = process.env.PW_SHOTS_DIR ? path.resolve(process.env.PW_SHOTS_DIR) : path.join(HERE, 'shots');
export const REPORTS = process.env.PW_REPORTS_DIR ? path.resolve(process.env.PW_REPORTS_DIR) : path.join(HERE, 'reports');
export const BASE = process.env.PW_BASE ?? 'http://localhost:5199';

export const NODE_SIZE = { noc: 4, border: 3, router: 2, firewall: 2, ids: 2, ratelimiter: 2, hub: 2, vault: 2, dns: 2 };
export const NODE_NAME = {
  noc: 'NOC', border: 'Border Router', router: 'Router', firewall: 'Firewall',
  ids: 'IDS Sensor', ratelimiter: 'Rate Limiter', hub: 'Customer Hub', vault: 'Credit Vault', dns: 'DNS Server',
};

export const STARTER_HOME = {
  schema: 1, ecmp: false,
  nodes: [
    { id: 1, kind: 'noc', level: 1, x: 20, y: 20 },
    { id: 2, kind: 'border', level: 1, x: 7, y: 21 },
    { id: 3, kind: 'border', level: 1, x: 34, y: 21 },
    { id: 10, kind: 'router', level: 1, x: 14, y: 21 },
    { id: 11, kind: 'router', level: 1, x: 28, y: 21 },
    { id: 40, kind: 'hub', level: 1, x: 14, y: 14 },
    { id: 60, kind: 'dns', level: 1, x: 28, y: 14 },
  ],
  links: [
    { id: 100, a: 2, b: 10, tier: 'copper', cost: 10 },
    { id: 101, a: 10, b: 1, tier: 'copper', cost: 10 },
    { id: 102, a: 10, b: 40, tier: 'copper', cost: 10 },
    { id: 103, a: 3, b: 11, tier: 'copper', cost: 10 },
    { id: 104, a: 11, b: 1, tier: 'copper', cost: 10 },
    { id: 105, a: 11, b: 60, tier: 'copper', cost: 10 },
  ],
};

export function baseProfile(patch = {}) {
  const now = Date.now();
  return {
    v: 1, core: 1, credits: 150, asn: 64512 + Math.floor(Math.random() * 1000),
    best: {}, home: structuredClone(STARTER_HOME), overnight: [],
    lastOvernightAt: now, raidsPlayed: 0, revealed: 1,
    revenue: { pending: 0, at: now },
    ...patch,
  };
}

/**
 * Open the game in a fresh browser context.
 * - `seed: true` → a returning Core 1 player (starts on Home).
 * - `seed: {...}` → merge into the base profile (e.g. { core: 3, credits: 5000 }).
 * - no seed → a true first visit (starts on the landing page).
 */
export async function openGame({
  seed = null,
  path: urlPath = '/',
  viewport = { width: 1440, height: 900 },
  browser = null,
  storageState,
  args = ['--enable-unsafe-swiftshader'],
  reducedMotion = 'no-preference',
  deviceScaleFactor = 1,
} = {}) {
  const own = !browser;
  const b = browser ?? await chromium.launch({ args });
  const context = await b.newContext({ viewport, storageState, reducedMotion, deviceScaleFactor });
  if (seed) {
    const profile = baseProfile(seed === true ? {} : seed);
    await context.addInitScript((p) => {
      // Set once per tab: a reload must keep the progress the test made.
      if (!sessionStorage.getItem('pw.seedInit')) {
        localStorage.setItem('pw.profile.v1', JSON.stringify(p));
        sessionStorage.setItem('pw.seedInit', '1');
      }
    }, profile);
  }
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push({ kind: 'pageerror', text: String(e?.message ?? e) }));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push({ kind: 'console', text: m.text() });
  });
  page.on('requestfailed', (r) => {
    const u = r.url();
    if (!u.includes('favicon')) errors.push({ kind: 'requestfailed', text: `${u} ${r.failure()?.errorText ?? ''}` });
  });
  await page.goto(BASE + urlPath, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  return {
    browser: b, context, page, errors,
    close: async () => { await context.close(); if (own) await b.close(); },
  };
}

/** Current game state, summarised for assertions and logging. */
export async function readState(page) {
  return page.evaluate(() => {
    const pw = window.__pw;
    if (!pw) return { screen: 'landing' };
    const { game } = pw;
    const r = game.raid;
    return {
      screen: game.screen,
      sandbox: game.sandbox,
      core: game.profile.core,
      credits: Math.floor(game.profile.credits),
      best: { ...game.profile.best },
      revenue: { pending: Math.floor(game.profile.revenue.pending), rate: game.incomeRate, storage: game.storage },
      layout: game.ed.layout,
      issues: game.ed.issues.map((i) => ({ code: i.code, severity: i.severity, message: i.message, nodes: i.nodes, links: i.links })),
      toasts: game.toasts.map((t) => t.text),
      menu: game.ed.menu,
      selected: game.ed.selected,
      raid: r ? {
        phase: r.phase,
        tick: r.sim.tick,
        speed: r.speed,
        paused: r.paused,
        stars: r.sim.stars.count,
        outagePct: r.sim.outageBp / 100,
        armyLeft: { ...r.sim.armyLeft },
        payload: r.payload,
        result: r.result ? { stars: r.result.stars.count, outagePct: r.result.outageBp / 100, endReason: r.result.endReason, ticks: r.result.ticks } : null,
        reward: r.reward,
        ctx: r.ctx,
        targets: r.setup.layout.nodes.map((n) => ({ id: n.id, kind: n.kind, x: n.x, y: n.y, level: n.level })),
      } : null,
      helpOpen: !!document.querySelector('[role="dialog"][aria-labelledby="help-h"]'),
      resultOpen: !!document.querySelector('[role="dialog"][aria-labelledby="result-h"]'),
    };
  });
}

export async function waitForScreen(page, screen, timeout = 5000) {
  await page.waitForFunction((s) => window.__pw?.game?.screen === s, screen, { timeout });
  await page.waitForTimeout(120);
}

export async function waitForRaid(page, predicate = 'scout', timeout = 8000) {
  await page.waitForFunction((p) => {
    const r = window.__pw?.game?.raid;
    return !!r && (p === 'any' ? true : r.phase === p);
  }, predicate, { timeout });
  await page.waitForTimeout(150);
}

/** Click an element by its accessible name (button by default). */
export async function clickButton(page, name, opts = {}) {
  const loc = page.getByRole('button', { name, exact: opts.exact ?? false }).first();
  await loc.waitFor({ state: 'visible', timeout: opts.timeout ?? 5000 });
  await loc.click();
  await page.waitForTimeout(opts.settle ?? 150);
}

export async function clickText(page, text, opts = {}) {
  const loc = page.getByText(text, { exact: opts.exact ?? false }).first();
  await loc.waitFor({ state: 'visible', timeout: opts.timeout ?? 5000 });
  await loc.click();
  await page.waitForTimeout(opts.settle ?? 150);
}

export async function press(page, key, opts = {}) {
  await page.keyboard.press(key);
  await page.waitForTimeout(opts.settle ?? 120);
}

/** Canvas-local point → viewport point, then click/drag there. */
async function canvasPointToPage(page, point) {
  const box = await page.locator('.stage canvas').first().boundingBox();
  if (!box) throw new Error('Game canvas not found (.stage canvas)');
  return { x: box.x + point.x, y: box.y + point.y, box };
}

export async function canvasInfo(page) {
  return page.evaluate(() => {
    const st = window.__pw?.stage;
    if (!st) return null;
    return { cam: { ...st.cam }, screen: { w: st.app.screen.width, h: st.app.screen.height } };
  });
}

/** Click the centre of a building (editor or raid node id). */
export async function clickNode(page, id, { button = 'left', shift = false, settle = 150 } = {}) {
  const point = await page.evaluate((n) => window.__pw.stage.nodeScreen(n), id);
  if (!point) throw new Error(`Node ${id} has no screen position`);
  const p = await canvasPointToPage(page, point);
  await page.mouse.click(p.x, p.y, { button });
  await page.waitForTimeout(settle);
}

/** Right-click a building to open its context menu. */
export async function rightClickNode(page, id, opts = {}) {
  return clickNode(page, id, { ...opts, button: 'right' });
}

/** Click the centre of a world tile (editor placement). */
export async function clickTile(page, tx, ty, opts = {}) {
  const point = await page.evaluate(([x, y]) => window.__pw.stage.tileScreen(x, y), [tx, ty]);
  const p = await canvasPointToPage(page, point);
  await page.mouse.click(p.x, p.y, { button: opts.button ?? 'left' });
  await page.waitForTimeout(opts.settle ?? 150);
}

/** Click a building type in the editor palette. */
export async function selectBuild(page, kind) {
  const label = NODE_NAME[kind];
  const btn = page.locator('.palette button').filter({ hasText: new RegExp(`^${label}`) }).first();
  await btn.waitFor({ state: 'visible', timeout: 5000 });
  await btn.click();
  await page.waitForTimeout(120);
}

/** Pick a building in the palette, then place it at tile (tx,ty). */
export async function placeBuilding(page, kind, tx, ty, opts = {}) {
  await selectBuild(page, kind);
  await placeAt(page, kind, tx, ty, opts);
}

/**
 * Place a building at tile (tx,ty). The game centres the ghost on the pointer,
 * so aim at the centre of the footprint. Assumes the palette tool is selected.
 */
export async function placeAt(page, kind, tx, ty, opts = {}) {
  const s = NODE_SIZE[kind];
  await clickTile(page, tx + s / 2, ty + s / 2, opts);
}

/** Drag from a building's centre to another point (canvas-local px). */
export async function dragNode(page, id, dxTiles, dyTiles) {
  const point = await page.evaluate((n) => window.__pw.stage.nodeScreen(n), id);
  const p = await canvasPointToPage(page, point);
  const tile = await page.evaluate(() => 20 * window.__pw.stage.cam.scale);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + dxTiles * tile, p.y + dyTiles * tile, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(200);
}

/** Save a screenshot under playtest/shots/<name>. */
export async function shot(page, name, opts = {}) {
  const file = path.join(SHOTS, name);
  await mkdir(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage: opts.fullPage ?? false });
  return file;
}

export async function saveReport(name, markdown) {
  const file = path.join(REPORTS, name);
  await mkdir(path.dirname(file), { recursive: true });
  const { writeFile } = await import('node:fs/promises');
  await writeFile(file, markdown.trimEnd() + '\n');
  return file;
}

const PAYLOAD_LABEL = { ping: 'Ping Flood', syn: 'SYN Flood', amp: 'Amplifier' };

/** Set the army stepper counts in the open ArmyBuilder dialog. */
export async function setArmy(page, counts) {
  for (const [kind, want] of Object.entries(counts)) {
    const label = PAYLOAD_LABEL[kind];
    const row = page.locator('.army-row').filter({ hasText: label }).first();
    await row.waitFor({ state: 'visible' });
    const read = async () => Number(await row.locator('span[aria-live]').innerText());
    for (let i = 0; i < 40 && (await read()) > want; i++) await row.getByRole('button', { name: `Fewer ${label}` }).click();
    for (let i = 0; i < 40 && (await read()) < want; i++) {
      const more = row.getByRole('button', { name: `More ${label}` });
      if (await more.isDisabled()) break;
      await more.click();
    }
  }
  await page.waitForTimeout(120);
}

/** Start a campaign raid from the Map with the default army. */
export async function startCampaignRaid(page, networkLabel, { army = null } = {}) {
  const screen = await page.evaluate(() => window.__pw?.game?.screen);
  if (screen !== 'map') {
    await clickButton(page, 'The Map');
    await waitForScreen(page, 'map');
  }
  await clickButton(page, networkLabel);
  await page.getByRole('button', { name: 'Start raid' }).waitFor({ timeout: 5000 });
  if (army) await setArmy(page, army);
  await page.getByRole('dialog', { name: 'Army' }).waitFor({ timeout: 5000 }).catch(() => {});
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
}

/**
 * Play the current raid: skip scouting, set 4×, and repeatedly send every
 * payload at every border. Returns when the raid ends (or `maxMs` elapses).
 */
export async function autoPlayRaid(page, { maxMs = 60000, speed = 4, shift = false } = {}) {
  const st = await readState(page);
  if (!st.raid) throw new Error('No active raid');
  if (st.raid.phase === 'scout') {
    const beginAttack = page.getByRole('button', { name: /Begin attack/ }).first();
    if (await beginAttack.isVisible().catch(() => false)) await beginAttack.click();
    else await page.evaluate(() => { window.__pw.game.beginAttack(); window.__pw.game.changed(); });
  }
  await page.waitForTimeout(150);
  await page.evaluate((s) => {
    const r = window.__pw.game.raid;
    if (r) { r.speed = s; r.paused = false; }
  }, speed);

  const borders = st.raid.targets.filter((n) => n.kind === 'border').map((n) => n.id);
  const started = Date.now();
  while (Date.now() - started < maxMs) {
    const s = await readState(page);
    if (!s.raid || s.raid.phase === 'ended') return s;
    // Pick payloads that still have units, deploy at borders that still have army.
    const order = Object.entries(s.raid.armyLeft).filter(([, n]) => n > 0).map(([k]) => k);
    if (order.length === 0) {
      // Army spent: the raid still runs until the timer or a win.
      await page.waitForTimeout(500);
      continue;
    }
    for (const kind of order) {
      if (s.raid.armyLeft[kind] <= 0) continue;
      await page.evaluate((k) => { window.__pw.game.raid.payload = k; window.__pw.game.changed(); }, kind);
      for (const id of borders) {
        if (s.raid.phase !== 'attack') break;
        await clickNode(page, id, { shift, settle: 60 });
        await page.waitForTimeout(80);
      }
    }
    await page.waitForTimeout(500);
  }
  return readState(page);
}

/** Reload the page keeping storage. */
export async function reload(page) {
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
}

/** Describe captured browser errors for a report. */
export function errorSummary(errors) {
  if (!errors.length) return 'No console errors, page errors, or failed requests were captured.';
  return errors.map((e) => `- [${e.kind}] ${e.text}`).join('\n');
}
