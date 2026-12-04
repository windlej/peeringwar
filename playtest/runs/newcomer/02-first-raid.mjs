import { openGame, readState, clickButton, clickNode, waitForScreen, waitForRaid, shot, autoPlayRaid, errorSummary } from '../../lib.mjs';

const { page, errors, close } = await openGame({ seed: { credits: 150 } });
const text = () => page.evaluate(() => document.body.innerText);
const screen = async (tag) => console.log(`\n=== ${tag} ===\n` + (await text()));
const btns = async (tag) => console.log(`BUTTONS ${tag} ` + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.innerText.trim().replace(/\s+/g, ' ').slice(0, 60)).filter(Boolean))));

await clickButton(page, 'The Map');
await waitForScreen(page, 'map');
await shot(page, 'newcomer/05-map.png');
await screen('MAP');
await btns('MAP');
console.log('STATE', JSON.stringify((await readState(page)).screen));

// Open Porch Light
await clickButton(page, '1. Porch Light');
await page.waitForTimeout(350);
await shot(page, 'newcomer/06-army-builder.png');
await screen('ARMY BUILDER');
await btns('ARMY BUILDER');
console.log('DIALOG', JSON.stringify(await page.evaluate(() => {
  const d = document.querySelector('[role="dialog"]');
  return d ? { label: d.getAttribute('aria-label'), text: d.innerText, html: d.innerHTML.slice(0, 1500) } : null;
})));

// Start raid with default army
await clickButton(page, 'Start raid');
await waitForRaid(page, 'scout');
await page.waitForTimeout(300);
await shot(page, 'newcomer/07-scout.png');
await screen('SCOUT');
await btns('SCOUT STAGE');
let st = await readState(page);
console.log('SCOUT STATE', JSON.stringify({ phase: st.raid.phase, tick: st.raid.tick, armyLeft: st.raid.armyLeft, payload: st.raid.payload, ctx: st.raid.ctx, targets: st.raid.targets }));

// Inspect a border router preview
const borders = st.raid.targets.filter((n) => n.kind === 'border');
const b1 = borders[0];
await clickNode(page, b1.id);
await page.waitForTimeout(400);
await shot(page, 'newcomer/08-scout-border-preview.png');
await screen('SCOUT AFTER BORDER CLICK');
console.log('PREVIEW DOM', JSON.stringify(await page.evaluate(() => {
  const cands = [...document.querySelectorAll('div,aside,section')].filter((el) => /payload|would|route|squad|traffic/i.test(el.innerText || '') && el.children.length < 12 && (el.innerText || '').length < 600);
  return cands.slice(-6).map((el) => ({ cls: el.className, text: el.innerText }));
}), null, 1));

// Start attack early, then deploy manually at both borders
const startNow = page.getByRole('button', { name: /Start now/i }).first();
if (await startNow.count()) await startNow.click();
else await page.keyboard.press('Enter');
await waitForRaid(page, 'attack');
await page.waitForTimeout(250);
await clickNode(page, b1.id);
await page.waitForTimeout(250);
console.log('AFTER CLICK BORDER', JSON.stringify((await readState(page)).raid.armyLeft));
const b2 = borders[1];
await clickNode(page, b2.id, { shift: true });
await page.waitForTimeout(250);
console.log('AFTER SHIFT CLICK BORDER', JSON.stringify((await readState(page)).raid.armyLeft));
await shot(page, 'newcomer/09-attack-manual-deploy.png');

// Finish with autoplay
await autoPlayRaid(page);
await page.waitForTimeout(500);
await shot(page, 'newcomer/10-result.png');
await screen('RESULT');
console.log('RESULT DIALOG', JSON.stringify(await page.evaluate(() => {
  const d = document.querySelector('[role="dialog"]');
  return d ? { labelledby: d.getAttribute('aria-labelledby'), text: d.innerText, buttons: [...d.querySelectorAll('button')].map(b => b.innerText.trim()) } : null;
}), null, 1));
st = await readState(page);
console.log('RESULT STATE', JSON.stringify({ result: st.raid?.result, reward: st.raid?.reward, credits: st.credits, best: st.best, toasts: st.toasts }));

console.log('=== ERRORS ===\n' + errorSummary(errors));
await close();
