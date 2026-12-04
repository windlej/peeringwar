// verify-w4 03 — B7: Maze (x2) and Star played through the real UI in real time, following the
// ArmyBuilder's "Known opening" text as written (wall-clock waits, no pausing). Adapted from
// verify-combat/01. __pw is read-only (tick at each click) plus a 4x speed-up after the last deploy.
import { openGame, clickButton, waitForScreen, waitForRaid, clickNode, shot, errorSummary } from '../../lib.mjs';
const say = (t, v) => console.log(`\n### ${t}\n${typeof v === 'string' ? v : JSON.stringify(v)}`);
const D = 'verify-w4/';
const { page, errors, close } = await openGame({ seed: { core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } } });
const tick = () => page.evaluate(() => window.__pw.game.raid?.sim.tick);
const pick = async (label) => { await page.locator('.payloads button').filter({ hasText: label }).first().click(); await page.waitForTimeout(60); };
const clicks = [];
const send = async (border) => { await clickNode(page, border, { settle: 20 }); clicks.push(`${border}@${await tick()}`); };

async function run(key, label, play) {
  if ((await page.evaluate(() => window.__pw.game.screen)) !== 'map') { await clickButton(page, 'The Map'); await waitForScreen(page, 'map'); }
  await clickButton(page, label);
  await page.getByRole('button', { name: 'Start raid' }).waitFor();
  const sug = page.getByRole('button', { name: 'Use suggested army' });
  if (await sug.isVisible().catch(() => false)) await sug.click(); // already selected on a retry
  say(`${key} army`, (await page.locator('.army').innerText()).replace(/\s+/g, ' ').slice(0, 300));
  const opening = await page.locator('.army .opening p').innerText();
  say(`${key} opening`, opening);
  await shot(page, `${D}b7-${key}-army.png`);
  await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
  await page.waitForTimeout(1500); // a human glances at the map first
  await clickButton(page, 'Start now'); await waitForRaid(page, 'attack');
  await page.waitForTimeout(1200); // reaction time before the first click
  clicks.length = 0;
  await play();
  say(`${key} deploys (border@tick)`, clicks.join(' '));
  await page.evaluate(() => { window.__pw.game.raid.speed = 4; });
  await page.waitForFunction(() => window.__pw.game.raid?.phase === 'ended', null, { timeout: 120000 });
  await page.waitForTimeout(900);
  const res = await page.evaluate(() => { const r = window.__pw.game.raid.result; return { stars: r.stars.count, outagePct: r.outageBp / 100, perPayload: r.perPayload }; });
  say(`${key} RESULT`, res);
  say(`${key} result panel`, (await page.locator('[role="dialog"][aria-labelledby="result-h"]').innerText()).replace(/\s+/g, ' '));
  await shot(page, `${D}b7-${key}-result.png`);
  await page.getByRole('button', { name: 'Back to the Map' }).last().click();
  await waitForScreen(page, 'map');
  return res.stars;
}

// Maze: "Pings first: send the 6 Pings alternating the west Border Router 2 and the north Border
// Router 4, one every 2 seconds. Once the last one is out, send the 4 Amplifiers into the west Border Router 2 at once."
const maze = async () => {
  await pick('Ping');
  for (let i = 0; i < 6; i++) { if (i) await page.waitForTimeout(2000); await send(i % 2 ? 4 : 2); }
  await page.waitForTimeout(700);
  await pick('Amplifier');
  for (let i = 0; i < 4; i++) await send(2);
};
// Star: "Send the 3 SYN Floods and 2 Amplifiers into the west Border Router 2 at once. Once the
// Amplifiers are out, wait 5 seconds, then send the 6 Pings into the north Border Router 4, one a second."
const star = async () => {
  await pick('SYN'); for (let i = 0; i < 3; i++) await send(2);
  await pick('Amplifier'); for (let i = 0; i < 2; i++) await send(2);
  await page.waitForTimeout(5000);
  await pick('Ping');
  for (let i = 0; i < 6; i++) { if (i) await page.waitForTimeout(1000); await send(4); }
};
try {
  const out = { maze1: await run('maze-1', '9. Maze', maze), maze2: await run('maze-2', '9. Maze', maze), star: await run('star', '7. Star', star) };
  say('SUMMARY stars', out);
} catch (e) { say('ERROR', String(e)); await shot(page, `${D}b7-error.png`); }
say('errors', errorSummary(errors));
await close();
