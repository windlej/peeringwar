// verify-combat 05: D6 battle log affordance. Seeded Core 1; one Porch Light raid via autoPlayRaid (__pw sets payload/speed).
import { openGame, readState, clickButton, waitForScreen, startCampaignRaid, autoPlayRaid, shot, errorSummary } from '../../lib.mjs';
const say = (t, v) => console.log(`\n### ${t}\n${typeof v === 'string' ? v : JSON.stringify(v, null, 2)}`);
const D = 'verify-combat/';
const { page, errors, close } = await openGame({ seed: true });
try {
  await startCampaignRaid(page, '1. Porch Light'); await autoPlayRaid(page, { maxMs: 60000 }); await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Back to the Map' }).last().click(); await waitForScreen(page, 'map');
  await page.getByRole('button', { name: 'Back to your network', exact: true }).click(); await waitForScreen(page, 'home');
  await clickButton(page, 'Battle log'); await page.waitForTimeout(500);
  await shot(page, `${D}battlelog.png`);
  const sum = page.locator('.battle-sum').first();
  say('battle-sum', { count: await page.locator('.battle-sum').count(), text: await sum.innerText(), cursor: await sum.evaluate((e) => getComputedStyle(e).cursor), aria: await sum.getAttribute('aria-expanded') });
  const bgBefore = await sum.evaluate((e) => getComputedStyle(e).backgroundColor);
  await sum.hover(); await page.waitForTimeout(300);
  say('hover bg', { before: bgBefore, after: await sum.evaluate((e) => getComputedStyle(e).backgroundColor) });
  await shot(page, `${D}battlelog-hover.png`);
  await sum.click(); await page.waitForTimeout(350);
  say('expanded', { aria: await sum.getAttribute('aria-expanded'), chev: await sum.locator('.chev').evaluate((e) => getComputedStyle(e).transform) });
  await shot(page, `${D}battlelog-open.png`);
} catch (e) { say('ERROR', String(e)); await shot(page, `${D}05-error.png`); }
say('errors', errorSummary(errors));
await close();
