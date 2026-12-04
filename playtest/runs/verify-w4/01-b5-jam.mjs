// verify-w4 01 — B5: Porch Light jam toast. Real UI clicks at 1x; __pw read-only (tick, toasts) plus 4x
// speed-up after deploys to reach the result postmortem.
import { openGame, readState, clickButton, clickNode, waitForScreen, waitForRaid, shot, errorSummary } from '../../lib.mjs';
const log = (k, v) => console.log(k, JSON.stringify(v));
const toastsDom = (page) => page.evaluate(() => [...document.querySelectorAll('.toasts .toast')].map((t) => `${t.className.replace('toast ', '')}: ${t.textContent}`));
async function startPorch(page) {
  if ((await readState(page)).screen !== 'map') { await clickButton(page, 'The Map'); await waitForScreen(page, 'map'); }
  await clickButton(page, '1. Porch Light');
  await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
  await page.getByRole('button', { name: /Start now/ }).first().click(); await waitForRaid(page, 'attack');
}
async function sample(page, ms) {
  const seen = new Map(); const t0 = Date.now();
  while (Date.now() - t0 < ms) { for (const t of await toastsDom(page)) if (!seen.has(t)) seen.set(t, Date.now() - t0); await page.waitForTimeout(100); }
  return [...seen].map(([t, at]) => `${at}ms ${t}`);
}
const tick = (page) => page.evaluate(() => window.__pw.game.raid?.sim.tick);
async function finish(page, name) {
  await page.evaluate(() => { const r = window.__pw.game.raid; r.speed = 4; r.paused = false; });
  await page.waitForFunction(() => window.__pw.game.raid?.phase === 'ended', null, { timeout: 90000 });
  await page.waitForTimeout(900);
  const d = await page.locator('[role="dialog"][aria-labelledby="result-h"]').innerText();
  log(`${name}_RESULT`, d.replace(/\s+/g, ' '));
  await shot(page, `verify-w4/${name}-result.png`);
  await page.getByRole('button', { name: 'Back to the Map' }).last().click();
  await waitForScreen(page, 'map');
}
const { page, errors, close } = await openGame({ seed: { credits: 150 } });
try {
  // A. one squad
  await startPorch(page);
  let border = (await readState(page)).raid.targets.find((n) => n.kind === 'border').id;
  await clickNode(page, border);
  log('ONE_SQUAD_TICK', await tick(page));
  log('ONE_SQUAD_TOASTS', await sample(page, 4000));
  await shot(page, 'verify-w4/b5-01-one-squad.png');
  // B. the rest one a second (the opening)
  const paced = [];
  for (let i = 0; i < 3; i++) { await page.waitForTimeout(1000); await clickNode(page, border, { settle: 20 }); paced.push(await tick(page)); }
  log('PACED_DEPLOY_TICKS', paced);
  log('PACED_TOASTS', await sample(page, 4000));
  await shot(page, 'verify-w4/b5-02-paced.png');
  await finish(page, 'b5-paced');
  // C. rush: four quick clicks
  await startPorch(page);
  border = (await readState(page)).raid.targets.find((n) => n.kind === 'border').id;
  const rush = [];
  for (let i = 0; i < 4; i++) { await clickNode(page, border, { settle: 40 }); rush.push(await tick(page)); }
  log('RUSH_DEPLOY_TICKS', rush);
  log('RUSH_TOASTS', await sample(page, 4000));
  await shot(page, 'verify-w4/b5-03-rush.png');
  await finish(page, 'b5-rush');
} catch (e) { log('ERROR', String(e)); await shot(page, 'verify-w4/b5-error.png'); }
console.log(errorSummary(errors));
await close();
