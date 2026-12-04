// Round 2 · Tactician · Star shift-click rush (B5), Maze opening (B7), Fortress/Fail Open (C12), own-network test (C11)
import {
  openGame, readState, clickButton, clickNode, autoPlayRaid,
  waitForRaid, waitForScreen, errorSummary, shot,
} from '../../../lib.mjs';

const log = [];
const L = (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); log.push(s); console.log(s); };

const SEED3 = { core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } };
const SEED5 = { core: 5, credits: 10000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3, star: 3, ring: 3, maze: 3, bump: 3, ecmp: 3, fronts: 3 } };

async function raidInfo(page) {
  return page.evaluate(() => {
    const g = window.__pw?.game;
    const r = g?.raid;
    if (!r) return null;
    return {
      phase: r.phase, tick: r.sim.tick, speed: r.speed,
      stars: r.sim.stars, outagePct: r.sim.outageBp / 100,
      armyLeft: { ...r.sim.armyLeft }, payload: r.payload,
      preview: r.preview ? { border: r.preview.border, paths: r.preview.paths.map((p) => ({ profile: p.profile, nodes: p.targetNodes, links: p.targetLinks })) } : null,
      trace: { used: r.traceroute.used, border: r.traceroute.border, hasPath: !!r.traceroute.path },
      reveal: [...(r.traceroute.revealed ?? [])],
      toasts: g.toasts.map((t) => t.text),
      result: r.result ? { stars: r.result.stars, outagePct: r.result.outageBp / 100, endReason: r.result.endReason, ticks: r.result.ticks } : null,
    };
  });
}

async function pickPayload(page, label) {
  await page.locator('.payloads button').filter({ hasText: label }).first().click();
  await page.waitForTimeout(100);
}

async function shiftClickNode(page, id) {
  const point = await page.evaluate((n) => window.__pw.stage.nodeScreen(n), id);
  const box = await page.locator('.stage canvas').first().boundingBox();
  await page.keyboard.down('Shift');
  await page.mouse.click(box.x + point.x, box.y + point.y);
  await page.keyboard.up('Shift');
  await page.waitForTimeout(120);
}

const p1 = await openGame({ seed: SEED3 });
const page = p1.page;
const errors = p1.errors;

try {
  // ---------------------------------------------------------------- D. Star shift-click rush (B5)
  await clickButton(page, 'The Map'); await waitForScreen(page, 'map');
  await clickButton(page, '7. Star');
  await page.locator('.modal.army').waitFor({ timeout: 5000 });
  // ping-only army
  const row = page.locator('.army-row').filter({ hasText: 'SYN Flood' }).first();
  for (let i = 0; i < 10 && (await row.locator('span[aria-live]').innerText()) !== '0'; i++) await row.getByRole('button', { name: /Fewer SYN/ }).click();
  const arow = page.locator('.army-row').filter({ hasText: 'Amplifier' }).first();
  for (let i = 0; i < 10 && (await arow.locator('span[aria-live]').innerText()) !== '0'; i++) await arow.getByRole('button', { name: /Fewer Amplifier/ }).click();
  await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now'); await waitForRaid(page, 'attack');
  await pickPayload(page, 'Ping Flood');
  const t0 = (await raidInfo(page)).tick;
  await shiftClickNode(page, 2); // five squads in one click
  const rushArr = [];
  for (const wait of [250, 600, 1200, 2500]) {
    await page.waitForTimeout(wait);
    const s = await raidInfo(page);
    rushArr.push({ at: s.tick, toasts: s.toasts });
  }
  L('D shift-rush from tick', t0, JSON.stringify(rushArr));
  await shot(page, 'tactician/r2-15-star-shift-rush.png');
  await page.evaluate(() => { window.__pw.game.raid.speed = 4; window.__pw.game.changed(); });
  await waitForRaid(page, 'ended', 90000);
  const endD = await raidInfo(page);
  L('D result:', endD.result);
  L('D result panel:\n' + await page.locator('.result').innerText());
  await shot(page, 'tactician/r2-16-star-shift-rush-result.png');
  await clickButton(page, 'Back to the Map'); await waitForScreen(page, 'map');

  // ---------------------------------------------------------------- E. Maze opening as written
  await clickButton(page, '9. Maze');
  await page.locator('.modal.army').waitFor({ timeout: 5000 });
  const mazeOpening = await page.locator('.opening').innerText();
  L('E maze opening:', mazeOpening.replace(/\n/g, ' | '));
  await clickButton(page, 'Use suggested army');
  L('E maze capacity:', (await page.locator('.capacity').innerText()).replace(/\n/g, ' | '));
  await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
  for (const b of [2, 3, 4]) {
    await clickNode(page, b); await page.waitForTimeout(200);
    const legend = await page.locator('.scout-legend').innerText().catch(() => '(none)');
    L(`E maze border ${b} legend:`, legend.replace(/\n/g, ' | '));
    await shot(page, `tactician/r2-17-maze-scout-border-${b}.png`);
  }
  await clickButton(page, 'Start now'); await waitForRaid(page, 'attack');
  await pickPayload(page, 'Ping Flood');
  const pingTicks = [];
  for (let i = 0; i < 6; i++) {
    pingTicks.push((await raidInfo(page)).tick);
    await clickNode(page, i % 2 === 0 ? 2 : 4, { settle: 60 });
    await page.waitForTimeout(2000);
  }
  await pickPayload(page, 'Amplifier');
  const ampTicks = [];
  for (let i = 0; i < 4; i++) { ampTicks.push((await raidInfo(page)).tick); await clickNode(page, 2, { settle: 60 }); }
  L('E ping ticks:', pingTicks, 'amp ticks:', ampTicks);
  await page.evaluate(() => { window.__pw.game.raid.speed = 4; window.__pw.game.changed(); });
  await waitForRaid(page, 'ended', 90000);
  const endE = await raidInfo(page);
  L('E result:', endE.result);
  L('E result panel:\n' + await page.locator('.result').innerText());
  await shot(page, 'tactician/r2-18-maze-opening-result.png');
  L('ERRORS p1:', errorSummary(errors));
} catch (e) {
  L('SCRIPT p1 ERROR:', e?.stack ?? String(e));
  await shot(page, 'tactician/r2-error-2.png').catch(() => {});
  L('ERRORS p1:', errorSummary(errors));
} finally {
  await p1.close();
}

// ---------------------------------------------------------------- F. Core 5 Fortress / Fail Open + G. C11
const p2 = await openGame({ seed: SEED5 });
const page2 = p2.page;
try {
  await clickButton(page2, 'The Map'); await waitForScreen(page2, 'map');
  for (const [label, slug] of [['13. Fortress', 'fortress'], ['14. Fail Open', 'failopen']]) {
    await clickButton(page2, label);
    await page2.locator('.modal.army').waitFor({ timeout: 5000 });
    await clickButton(page2, 'Start raid'); await waitForRaid(page2, 'scout');
    await page2.waitForTimeout(400);
    const st = await readState(page2);
    const fws = await page2.evaluate(() => window.__pw.game.raid.setup.layout.nodes.filter((n) => n.kind === 'firewall').map((n) => ({ id: n.id, fw: n.firewall })));
    L(`F ${label} firewalls (state):`, JSON.stringify(fws), 'traceroute used:', (await raidInfo(page2))?.trace.used);
    await shot(page2, `tactician/r2-19-${slug}-scout.png`);
    // Leave the scout without playing
    await page2.locator('.controls button').filter({ hasText: /Back/ }).first().click();
    await page2.waitForTimeout(300);
    if ((await readState(page2)).screen !== 'map') { await page2.goBack().catch(() => {}); }
  }

  // G. Own-network test attack => defender voice + Fix my network
  await clickButton(page2, 'Back to your network'); await waitForScreen(page2, 'home');
  await clickButton(page2, 'Edit network'); await waitForScreen(page2, 'editor');
  await clickButton(page2, 'Test-attack your network');
  await page2.locator('.modal.army').waitFor({ timeout: 5000 });
  await shot(page2, 'tactician/r2-20-testattack-army.png');
  await clickButton(page2, 'Start raid'); await waitForRaid(page2, 'scout');
  await autoPlayRaid(page2, { maxMs: 60000 });
  await waitForRaid(page2, 'ended', 30000);
  L('G own-network result:\n' + await page2.locator('.result').innerText());
  const fixBtn = await page2.getByRole('button', { name: 'Fix my network' }).count();
  L('G fix-my-network button count:', fixBtn);
  await shot(page2, 'tactician/r2-21-own-testattack-result.png');
  L('ERRORS p2:', errorSummary(p2.errors));
} catch (e) {
  L('SCRIPT p2 ERROR:', e?.stack ?? String(e));
  await shot(page2, 'tactician/r2-error-3.png').catch(() => {});
  L('ERRORS p2:', errorSummary(p2.errors));
} finally {
  await p2.close();
  console.log('\n=== LOG_JSON ===');
  console.log(JSON.stringify(log, null, 1));
}
