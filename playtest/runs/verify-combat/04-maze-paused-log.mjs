// verify-combat 04: B7 Maze with deploys issued while paused at tick ~0; D6 battle log. Seeded Core 3. __pw read-only tick reads.
import { openGame, readState, clickButton, press, waitForScreen, waitForRaid, clickNode, shot, errorSummary } from '../../lib.mjs';
const say = (t, v) => console.log(`\n### ${t}\n${typeof v === 'string' ? v : JSON.stringify(v, null, 2)}`);
const D = 'verify-combat/';
const { page, errors, close } = await openGame({ seed: { core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } } });
try {
  await clickButton(page, 'The Map'); await waitForScreen(page, 'map');
  say('map non-card buttons', await page.evaluate(() => [...document.querySelectorAll('button:not(.net-card)')].map((b) => b.innerText.trim() || b.getAttribute('aria-label'))));
  await clickButton(page, '9. Maze'); await clickButton(page, 'Use suggested army'); await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now'); await waitForRaid(page, 'attack');
  await press(page, ' ');
  const tick = () => page.evaluate(() => window.__pw.game.raid.sim.tick);
  const t0 = await tick();
  await page.locator('.payloads button').filter({ hasText: 'Amplifier' }).click();
  for (let i = 0; i < 4; i++) await clickNode(page, 3, { settle: 10 });
  await page.locator('.payloads button').filter({ hasText: 'Ping' }).click();
  await clickNode(page, 4, { settle: 10 });
  const left = await page.evaluate(() => ({ ...window.__pw.game.raid.sim.armyLeft, units: window.__pw.game.raid.sim.units.length, tick: window.__pw.game.raid.sim.tick, queued: window.__pw.game.raid.inputs?.length ?? null }));
  say('after paused deploys', { t0, ...left });
  await press(page, ' ');
  const log = [];
  for (let i = 1; i < 6; i++) { await page.waitForFunction((t) => window.__pw.game.raid.sim.tick >= t, t0 + i * 10); await clickNode(page, 4, { settle: 10 }); log.push(await tick()); }
  say('ping ticks', log);
  await page.evaluate(() => { window.__pw.game.raid.speed = 4; });
  await page.waitForFunction(() => window.__pw.game.raid?.phase === 'ended', null, { timeout: 90000 }); await page.waitForTimeout(700);
  say('maze paused result', (await readState(page)).raid.result);
  say('panel', (await page.locator('[role=dialog]').last().innerText()).slice(0, 420));
  await shot(page, `${D}maze-paused-result.png`);
  await page.getByRole('button', { name: 'Back to the Map' }).last().click(); await waitForScreen(page, 'map');
  await page.getByRole('button', { name: /Back to your network|Your network|Back/ }).first().click(); await page.waitForTimeout(400);
  say('screen', (await readState(page)).screen);
  await clickButton(page, 'Battle log'); await page.waitForTimeout(500);
  await shot(page, `${D}battlelog.png`);
  const sum = page.locator('.battle-sum').first();
  say('battle-sum', { count: await page.locator('.battle-sum').count(), text: await sum.innerText(), cursor: await sum.evaluate((e) => getComputedStyle(e).cursor) });
  const bgBefore = await sum.evaluate((e) => getComputedStyle(e).backgroundColor);
  await sum.hover(); await page.waitForTimeout(300);
  say('hover bg', { before: bgBefore, after: await sum.evaluate((e) => getComputedStyle(e).backgroundColor) });
  await shot(page, `${D}battlelog-hover.png`);
  await sum.click(); await page.waitForTimeout(350);
  say('expanded', { aria: await sum.getAttribute('aria-expanded'), chev: await sum.locator('.chev').evaluate((e) => getComputedStyle(e).transform) });
  await shot(page, `${D}battlelog-open.png`);
} catch (e) { say('ERROR', String(e)); await shot(page, `${D}04-error.png`); }
say('errors', errorSummary(errors));
await close();
