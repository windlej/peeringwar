// verify-combat 03: C11 (editor Test-attack voice + Fix my network), D6 (battle log affordance), B7 Maze retry with tick log.
// Shortcuts: seeded Core 3 profile; autoPlayRaid for the test attack (sets payload/speed via __pw); __pw read-only tick reads.
import { openGame, readState, clickButton, waitForScreen, waitForRaid, clickNode, autoPlayRaid, shot, errorSummary } from '../../lib.mjs';
const say = (t, v) => console.log(`\n### ${t}\n${typeof v === 'string' ? v : JSON.stringify(v, null, 2)}`);
const D = 'verify-combat/';
const { page, errors, close } = await openGame({ seed: { core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } } });
try {
  await waitForScreen(page, 'home');
  await clickButton(page, 'Edit network'); await waitForScreen(page, 'editor');
  await clickButton(page, 'Test-attack your network');
  await page.waitForTimeout(400);
  const sr = page.getByRole('button', { name: 'Start raid' });
  if (await sr.isVisible().catch(() => false)) await sr.click();
  await waitForRaid(page, 'scout');
  say('C11 ctx', (await readState(page)).raid.ctx);
  const st = await autoPlayRaid(page, { maxMs: 90000 });
  await page.waitForTimeout(800);
  say('C11 result', st.raid?.result);
  say('C11 panel', await page.locator('[role=dialog]').last().innerText());
  await shot(page, `${D}c11-testattack-result.png`);
  const fix = page.getByRole('button', { name: 'Fix my network' });
  if (await fix.isVisible().catch(() => false)) { await fix.click(); await page.waitForTimeout(700); const s = await readState(page); say('C11 after Fix', { screen: s.screen, selected: s.selected, toasts: s.toasts }); await shot(page, `${D}c11-after-fix.png`); }
  else say('C11 fix', 'Fix my network not visible');
  // Maze retry with logged deploy ticks
  if ((await readState(page)).screen !== 'map') { await page.evaluate(() => window.__pw.game.exitRaid?.()); }
  const scr = (await readState(page)).screen;
  if (scr !== 'map') { if (scr === 'editor') await clickButton(page, 'Done', { exact: true }); await clickButton(page, 'The Map'); await waitForScreen(page, 'map'); }
  await clickButton(page, '9. Maze'); await clickButton(page, 'Use suggested army'); await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
  await clickNode(page, 3, { settle: 200 }); say('maze legend b3', await page.locator('.scout-legend').innerText());
  await clickButton(page, 'Start now'); await waitForRaid(page, 'attack');
  const tick = () => page.evaluate(() => window.__pw.game.raid.sim.tick);
  const log = [];
  await page.locator('.payloads button').filter({ hasText: 'Amplifier' }).click();
  for (let i = 0; i < 4; i++) { await clickNode(page, 3, { settle: 10 }); log.push(['amp', await tick()]); }
  await page.locator('.payloads button').filter({ hasText: 'Ping' }).click();
  const t0 = await tick();
  for (let i = 0; i < 6; i++) { await page.waitForFunction((t) => window.__pw.game.raid.sim.tick >= t, t0 + i * 10); await clickNode(page, 4, { settle: 10 }); log.push(['ping', await tick()]); }
  say('maze deploy ticks', log);
  await page.evaluate(() => { window.__pw.game.raid.speed = 4; });
  await page.waitForFunction(() => window.__pw.game.raid?.phase === 'ended', null, { timeout: 90000 }); await page.waitForTimeout(700);
  say('maze retry result', (await readState(page)).raid.result);
  say('maze retry panel', (await page.locator('[role=dialog]').last().innerText()).slice(0, 500));
  await shot(page, `${D}maze-retry-result.png`);
  await page.getByRole('button', { name: 'Back to the Map' }).last().click(); await waitForScreen(page, 'map');
  // Battle log
  await page.getByRole('button', { name: 'Peering War' }).first().click(); await page.waitForTimeout(400);
  say('screen', (await readState(page)).screen);
  await clickButton(page, 'Battle log'); await page.waitForTimeout(500);
  await shot(page, `${D}battlelog.png`);
  const sum = page.locator('.battle-sum').first();
  say('battle-sum', { count: await page.locator('.battle-sum').count(), html: (await sum.evaluate((e) => e.outerHTML)).slice(0, 600), cursor: await sum.evaluate((e) => getComputedStyle(e).cursor) });
  const bgBefore = await sum.evaluate((e) => getComputedStyle(e).backgroundColor);
  await sum.hover(); await page.waitForTimeout(250);
  say('hover bg', { before: bgBefore, after: await sum.evaluate((e) => getComputedStyle(e).backgroundColor) });
  await shot(page, `${D}battlelog-hover.png`);
  await sum.click(); await page.waitForTimeout(350);
  say('expanded', { aria: await sum.getAttribute('aria-expanded'), chevTransform: await sum.locator('.chev').evaluate((e) => getComputedStyle(e).transform) });
  await shot(page, `${D}battlelog-open.png`);
} catch (e) { say('ERROR', String(e)); await shot(page, `${D}03-error.png`); }
say('errors', errorSummary(errors));
await close();
