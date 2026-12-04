import { openGame, waitForScreen, waitForRaid, clickButton, startCampaignRaid, shot, errorSummary, clickNode, readState } from '../../lib.mjs';
const { page, errors, close } = await openGame({
  viewport: { width: 390, height: 844 },
  seed: { core: 3, credits: 4820, best: { porch: 3, doors: 2, watch: 3 }, revealed: 4, raidsPlayed: 4 },
});
await waitForScreen(page, 'home');
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Edit network');
  b?.click();
});
await waitForScreen(page, 'editor');
await page.waitForTimeout(900);
await shot(page, 'artdirector/m-editor.png');
console.log('EDITOR', JSON.stringify(await page.evaluate(() => ({
  sw: document.documentElement.scrollWidth, iw: innerWidth,
  panels: [...document.querySelectorAll('.panel')].map(p => ({ c: p.className, r: p.getBoundingClientRect().toJSON() })),
  canvas: document.querySelector('.stage canvas')?.getBoundingClientRect().toJSON(),
  topbar: document.querySelector('.topbar')?.getBoundingClientRect().toJSON(),
}))));
await page.evaluate(() => window.__pw.game.go('home'));
await waitForScreen(page, 'home');
await clickButton(page, 'The Map');
await waitForScreen(page, 'map');
await startCampaignRaid(page, '1. Porch Light', { army: { ping: 4 } });
await waitForRaid(page, 'scout');
await page.waitForTimeout(600);
await shot(page, 'artdirector/m-raid-scout.png');
await page.getByRole('button', { name: /Start now/ }).first().click();
await waitForRaid(page, 'attack');
await page.waitForTimeout(900);
await shot(page, 'artdirector/m-raid-attack.png');
console.log('RAID', JSON.stringify(await page.evaluate(() => ({
  sw: document.documentElement.scrollWidth, iw: innerWidth,
  top: document.querySelector('.hud-top')?.getBoundingClientRect().toJSON(),
  bottom: document.querySelector('.hud-bottom')?.getBoundingClientRect().toJSON(),
}))));
console.log(errorSummary(errors));
await close();
