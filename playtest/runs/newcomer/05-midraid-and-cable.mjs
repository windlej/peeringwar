import { openGame, readState, clickButton, waitForScreen, waitForRaid, shot, press, errorSummary } from '../../lib.mjs';

const { page, errors, close } = await openGame({ seed: { credits: 210 } });
const text = () => page.evaluate(() => document.body.innerText);

// --- A: what does "Back to the Map" do mid-attack? ---
await clickButton(page, 'The Map');
await waitForScreen(page, 'map');
await clickButton(page, '1. Porch Light');
await clickButton(page, 'Start raid');
await waitForRaid(page, 'scout');
await page.getByRole('button', { name: /Start now/ }).first().click();
await waitForRaid(page, 'attack');
await page.waitForTimeout(800);
const btns = await page.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.innerText.trim().replace(/\s+/g, ' ')));
console.log('RAID BUTTONS', JSON.stringify(btns));
await clickButton(page, 'Back to the Map');
await page.waitForTimeout(600);
await shot(page, 'newcomer/17-back-to-map-midraid.png');
let st = await readState(page);
console.log('AFTER BACK-TO-MAP', JSON.stringify({ screen: st.screen, resultOpen: st.resultOpen, raidPhase: st.raid?.phase, best: st.best, credits: st.credits }));
console.log('PAGE TEXT', JSON.stringify((await text()).slice(0, 700)));

// --- B: is link-cost editing available at Core 1? Right-click a cable in the editor. ---
if (st.screen !== 'home') {
  if (await page.getByRole('button', { name: /Back to your network/i }).count()) await page.getByRole('button', { name: /Back to your network/i }).click();
  await waitForScreen(page, 'home');
}
await clickButton(page, 'Edit network');
await page.waitForTimeout(500);
// link 101 joins router 10 (14,21 size2) to NOC 1 (20,20 size4); aim at midpoint ~ (18,22.5)
const pt = await page.evaluate(() => window.__pw.stage.tileScreen(18, 22.5));
const box = await page.locator('.stage canvas').first().boundingBox();
await page.mouse.click(box.x + pt.x, box.y + pt.y, { button: 'right' });
await page.waitForTimeout(400);
st = await readState(page);
console.log('CABLE MENU', JSON.stringify(st.menu));
console.log('AFTER CABLE RIGHTCLICK TEXT', JSON.stringify((await text()).slice(0, 2000)));
await shot(page, 'newcomer/18-cable-menu.png');
console.log('=== ERRORS ===\n' + errorSummary(errors));
await close();
