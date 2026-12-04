import { openGame, readState, clickButton, clickNode, waitForScreen, waitForRaid, shot, press, errorSummary } from '../../lib.mjs';

const { page, errors, close } = await openGame({ seed: { credits: 210 } });
await clickButton(page, 'The Map');
await waitForScreen(page, 'map');
await clickButton(page, '1. Porch Light');
await clickButton(page, 'Start raid');
await waitForRaid(page, 'scout');
await page.getByRole('button', { name: /Start now/ }).first().click();
await waitForRaid(page, 'attack');

// Use the on-screen speed control (F) to shorten the 90s sim.
await press(page, 'f');
await page.waitForTimeout(200);
let st = await readState(page);
console.log('SPEED', st.raid.speed);
const borderId = st.raid.targets.find((n) => n.kind === 'border').id;

// Paced: one squad at a time, ~1.2s apart in wall clock (~5s sim at 4x)
for (let i = 0; i < 4; i++) {
  await clickNode(page, borderId, { settle: 100 });
  st = await readState(page);
  console.log(`DEPLOY ${i + 1}`, JSON.stringify({ tick: st.raid.tick, armyLeft: st.raid.armyLeft, toasts: st.toasts, outagePct: st.raid.outagePct, stars: st.raid.stars }));
  await shot(page, `newcomer/15-paced-${i + 1}.png`);
  await page.waitForTimeout(1200);
}

const started = Date.now();
while (Date.now() - started < 90000) {
  st = await readState(page);
  if (!st.raid || st.raid.phase === 'ended' || st.resultOpen) break;
  await page.waitForTimeout(700);
}
await page.waitForTimeout(400);
await shot(page, 'newcomer/16-paced-result.png');
console.log('PACED RESULT', JSON.stringify({ best: st.best, credits: st.credits, result: st.raid?.result, reward: st.raid?.reward, toasts: st.toasts }));
console.log('DIALOG', await page.evaluate(() => document.querySelector('[role="dialog"]')?.innerText ?? 'none'));
console.log('=== ERRORS ===\n' + errorSummary(errors));
await close();
