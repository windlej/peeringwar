import { openGame, readState, clickButton, clickNode, waitForScreen, waitForRaid, shot, errorSummary } from '../../lib.mjs';

const { page, errors, close } = await openGame({ seed: { credits: 150 } });
const text = () => page.evaluate(() => document.body.innerText);

await clickButton(page, 'The Map');
await waitForScreen(page, 'map');
await clickButton(page, '1. Porch Light');
await clickButton(page, 'Start raid');
await waitForRaid(page, 'scout');

// Start early via the on-screen control
await page.getByRole('button', { name: /Start now/ }).first().click();
await waitForRaid(page, 'attack');
const st0 = await readState(page);
const borderId = st0.raid.targets.find((n) => n.kind === 'border').id;

// Rush: four clicks at the single border in quick succession
for (let i = 0; i < 4; i++) { await clickNode(page, borderId, { settle: 90 }); }
await page.waitForTimeout(300);
await shot(page, 'newcomer/11-rush-entry.png');
let st = await readState(page);
console.log('AFTER RUSH', JSON.stringify({ tick: st.raid.tick, armyLeft: st.raid.armyLeft, toasts: st.toasts, stars: st.raid.stars, outagePct: st.raid.outagePct }));
console.log('HUD TEXT', JSON.stringify((await text()).slice(0, 900)));
await page.waitForTimeout(2500);
st = await readState(page);
console.log('AFTER 2.5s', JSON.stringify({ tick: st.raid.tick, armyLeft: st.raid.armyLeft, toasts: st.toasts, stars: st.raid.stars, outagePct: st.raid.outagePct, phase: st.raid.phase }));
await shot(page, 'newcomer/12-rush-mid.png');

// Finish (army is spent; this just waits for the end)
const MAX = 95000;
const started = Date.now();
while (Date.now() - started < MAX) {
  st = await readState(page);
  if (!st.raid || st.raid.phase === 'ended' || st.resultOpen) break;
  await page.waitForTimeout(1000);
}
await page.waitForTimeout(500);
await shot(page, 'newcomer/13-result.png');
console.log('RESULT DIALOG', JSON.stringify(await page.evaluate(() => {
  const d = document.querySelector('[role="dialog"]');
  return d ? { labelledby: d.getAttribute('aria-labelledby'), text: d.innerText, buttons: [...d.querySelectorAll('button')].map((b) => b.innerText.trim()) } : null;
}), null, 1));
st = await readState(page);
console.log('RESULT STATE', JSON.stringify({ best: st.best, credits: st.credits, result: st.raid?.result, reward: st.raid?.reward, toasts: st.toasts, resultOpen: st.resultOpen }));

// Return to Map and Home
await clickButton(page, 'Back to the Map');
await waitForScreen(page, 'map');
st = await readState(page);
console.log('MAP AFTER', JSON.stringify({ best: st.best, credits: st.credits }));
await page.getByRole('button', { name: /Back to your network/i }).click();
await waitForScreen(page, 'home');

// Editor: see whether link-cost editing is present at Core 1
await clickButton(page, 'Edit network');
await page.waitForTimeout(500);
await shot(page, 'newcomer/14-editor.png');
console.log('=== EDITOR ===\n' + (await text()).slice(0, 2500));
console.log('EDITOR BUTTONS', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.innerText.trim().replace(/\s+/g, ' ').slice(0, 50)).filter(Boolean))));
console.log('=== ERRORS ===\n' + errorSummary(errors));
await close();
