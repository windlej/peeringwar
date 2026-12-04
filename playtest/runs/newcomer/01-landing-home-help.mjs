import { openGame, readState, clickButton, press, shot, errorSummary } from '../../lib.mjs';

const { page, errors, close } = await openGame({ seed: null });
const bodyText = () => page.evaluate(() => document.body.innerText);

// Landing
await shot(page, 'newcomer/01-landing.png');
console.log('=== LANDING TEXT ===\n' + await bodyText());
console.log('=== LANDING BUTTONS ===');
console.log(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('button,a,[role="button"]')].map((b) => ({ tag: b.tagName, text: b.innerText.trim().slice(0, 80), cls: b.className, aria: b.getAttribute('aria-label') })).filter((b) => b.text || b.aria)), null, 1));
console.log('STATE', JSON.stringify(await readState(page)));

// Click obvious Play CTA
await clickButton(page, /Play/i);
await page.waitForTimeout(700);
await shot(page, 'newcomer/02-home.png');
console.log('=== HOME TEXT ===\n' + await bodyText());
console.log('=== HOME BUTTONS ===');
console.log(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('button')].map((b) => ({ text: b.innerText.trim().slice(0, 80), aria: b.getAttribute('aria-label'), title: b.getAttribute('title') }))), null, 1));
console.log('STATE', JSON.stringify(await readState(page)));

// Open help via ? button
const helpBtn = page.locator('button[aria-label*="Help" i], button[title*="Help" i]').first();
console.log('HELP BUTTON FOUND', await helpBtn.count());
if (await helpBtn.count()) {
  await shot(page, 'newcomer/03-home-help-btn.png');
  await helpBtn.click();
  await page.waitForTimeout(400);
  await shot(page, 'newcomer/04-help-dialog.png');
  console.log('=== HELP TEXT ===\n' + await bodyText());
  console.log('HELP A11Y', JSON.stringify(await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    return d ? { label: d.getAttribute('aria-label'), labelledby: d.getAttribute('aria-labelledby'), text: d.innerText.slice(0, 3000), closeBtns: [...d.querySelectorAll('button')].map(b => b.innerText.trim()) } : null;
  }), null, 1));
}
console.log('=== ERRORS ===\n' + errorSummary(errors));
await close();
