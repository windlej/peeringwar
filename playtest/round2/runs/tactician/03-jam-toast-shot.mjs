// Round 2 · Tactician · capture the B5 jam toast in the frame (shift-click rush on Star)
import { openGame, clickButton, clickNode, waitForRaid, waitForScreen, errorSummary, shot } from '../../../lib.mjs';

const log = [];
const L = (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); log.push(s); console.log(s); };
const SEED3 = { core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } };

async function shiftClickNode(page, id) {
  const point = await page.evaluate((n) => window.__pw.stage.nodeScreen(n), id);
  const box = await page.locator('.stage canvas').first().boundingBox();
  await page.keyboard.down('Shift');
  await page.mouse.click(box.x + point.x, box.y + point.y);
  await page.keyboard.up('Shift');
}

const { page, errors, close } = await openGame({ seed: SEED3 });
try {
  await clickButton(page, 'The Map'); await waitForScreen(page, 'map');
  await clickButton(page, '7. Star');
  await page.locator('.modal.army').waitFor({ timeout: 5000 });
  // ping-only
  for (const name of ['SYN Flood', 'Amplifier']) {
    const row = page.locator('.army-row').filter({ hasText: name }).first();
    for (let i = 0; i < 10 && (await row.locator('span[aria-live]').innerText()) !== '0'; i++) await row.getByRole('button', { name: /Fewer/ }).click();
  }
  await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now'); await waitForRaid(page, 'attack');
  await page.locator('.payloads button').filter({ hasText: 'Ping Flood' }).first().click();
  await page.waitForTimeout(150);
  await shiftClickNode(page, 2);
  await page.waitForTimeout(450);
  const toasts = await page.evaluate(() => window.__pw.game.toasts.map((t) => t.text));
  const tick = await page.evaluate(() => window.__pw.game.raid.sim.tick);
  L('jam toast at tick', tick, JSON.stringify(toasts));
  await shot(page, 'tactician/r2-22-star-jam-toast.png');
  await page.waitForTimeout(2500);
  const later = await page.evaluate(() => window.__pw.game.toasts.map((t) => t.text));
  L('toasts 3 s later:', JSON.stringify(later));
  L('ERRORS:', errorSummary(errors));
} catch (e) {
  L('SCRIPT ERROR:', e?.stack ?? String(e));
  L('ERRORS:', errorSummary(errors));
} finally {
  console.log('\n=== LOG_JSON ===');
  console.log(JSON.stringify(log, null, 1));
  await close();
}
