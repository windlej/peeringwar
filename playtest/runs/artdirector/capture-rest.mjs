import {
  openGame, readState, clickButton, waitForScreen, waitForRaid,
  startCampaignRaid, shot, errorSummary, clickNode,
} from '../../lib.mjs';

const log = (...a) => console.log(...a);

// ---------- Landing sections (scroll container) ----------
{
  const { page, errors, close } = await openGame({ viewport: { width: 1440, height: 900 } });
  await page.waitForTimeout(900);
  const info = await page.evaluate(() => {
    const l = document.querySelector('.landing');
    return { scrollH: l?.scrollHeight, clientH: l?.clientHeight, top: l?.scrollTop };
  });
  log('LANDING scroll', JSON.stringify(info));
  const targets = [900, 1750, 2600, 3450, 4300, 5150];
  for (let i = 0; i < targets.length; i++) {
    await page.evaluate((y) => { const l = document.querySelector('.landing'); if (l) l.scrollTop = y; }, targets[i]);
    await page.waitForTimeout(650);
    await shot(page, `artdirector/landing-scroll-${i + 2}.png`);
  }
  // final
  await page.evaluate(() => { const l = document.querySelector('.landing'); if (l) l.scrollTop = l.scrollHeight; });
  await page.waitForTimeout(800);
  await shot(page, 'artdirector/landing-scroll-8.png');
  log('ERR landing', errorSummary(errors));
  await close();
}

// ---------- Desktop game ----------
const { page, errors, close } = await openGame({
  seed: { core: 3, credits: 4820, best: { porch: 3, doors: 2, watch: 3, closed: 3, knock: 2, hidden: 1 }, revealed: 7, raidsPlayed: 9 },
});
await waitForScreen(page, 'home');
await clickButton(page, 'The Map');
await waitForScreen(page, 'map');
await page.waitForTimeout(600);
await shot(page, 'artdirector/map.png');
await shot(page, 'artdirector/map-full.png', { fullPage: true });

// 3-star raid on Porch Light
await startCampaignRaid(page, '1. Porch Light', { army: { ping: 6, syn: 5, amp: 2 } });
await waitForRaid(page, 'scout');
await page.waitForTimeout(700);
await shot(page, 'artdirector/raid-scout.png');

// attack
await page.getByRole('button', { name: /Start now/ }).first().click();
await waitForRaid(page, 'attack');
await page.evaluate(() => { const r = window.__pw.game.raid; if (r) { r.speed = 2; r.paused = false; } });
const s = await readState(page);
const borders = s.raid.targets.filter(n => n.kind === 'border').map(n => n.id);
log('borders', JSON.stringify(borders), 'targets', JSON.stringify(s.raid.targets));
await page.evaluate(() => { window.__pw.game.raid.payload = 'ping'; window.__pw.game.changed(); });
for (const id of borders) await clickNode(page, id, { settle: 120 });
await page.waitForTimeout(1800);
await shot(page, 'artdirector/raid-attack.png');

await page.evaluate(() => { const r = window.__pw.game.raid; if (r) { r.speed = 4; r.paused = false; } });
for (let i = 0; i < 80; i++) {
  const st = await readState(page);
  if (!st.raid || st.raid.phase === 'ended') break;
  await page.waitForTimeout(400);
}
await page.waitForTimeout(900);
await shot(page, 'artdirector/result.png');
let st = await readState(page);
log('RESULT', JSON.stringify(st.raid?.result), 'toasts', JSON.stringify(st.toasts));

// to Battle log
await page.evaluate(() => window.__pw.game.exitRaid());
await page.waitForTimeout(800);
await clickButton(page, 'Battle log');
await page.waitForTimeout(700);
await shot(page, 'artdirector/battlelog.png');
log('screen', (await readState(page)).screen);

// Star raid for combat shot
await clickButton(page, 'Back to your network');
await waitForScreen(page, 'home');
await clickButton(page, 'The Map');
await waitForScreen(page, 'map');
await startCampaignRaid(page, '7. Star', { army: { ping: 6, syn: 4, amp: 2 } });
await waitForRaid(page, 'scout');
await page.getByRole('button', { name: /Start now/ }).first().click();
await waitForRaid(page, 'attack');
await page.evaluate(() => { const r = window.__pw.game.raid; if (r) { r.speed = 1; r.paused = false; } });
const s2 = await readState(page);
for (const id of s2.raid.targets.filter(n => n.kind === 'border').map(n => n.id)) {
  await page.evaluate(() => { window.__pw.game.raid.payload = 'ping'; window.__pw.game.changed(); });
  await clickNode(page, id, { settle: 100 });
}
await page.waitForTimeout(2600);
await shot(page, 'artdirector/raid-attack-star.png');
log('ERR game', errorSummary(errors));
await close();

// ---------- Mobile ----------
{
  const { page, errors, close } = await openGame({
    viewport: { width: 390, height: 844 },
    seed: { core: 3, credits: 4820, best: { porch: 3, doors: 2, watch: 3 }, revealed: 4, raidsPlayed: 4 },
  });
  await waitForScreen(page, 'home');
  await page.waitForTimeout(700);
  await shot(page, 'artdirector/m-home.png');
  log('MOBILE home scroll', JSON.stringify(await page.evaluate(() => {
    const b = document.body, l = document.querySelector('.home');
    return { docW: document.documentElement.scrollWidth, docH: document.documentElement.scrollHeight, inner: innerWidth, home: l?.getBoundingClientRect().toJSON() };
  })));
  await page.evaluate(() => window.scrollTo(0, 700));
  await page.waitForTimeout(400);
  await shot(page, 'artdirector/m-home-lower.png');

  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await page.waitForTimeout(600);
  await shot(page, 'artdirector/m-map.png');
  log('MOBILE map scrollW', await page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`));

  await clickButton(page, 'Back to your network');
  await waitForScreen(page, 'home');
  await clickButton(page, 'Edit network');
  await waitForScreen(page, 'editor');
  await page.waitForTimeout(700);
  await shot(page, 'artdirector/m-editor.png');
  log('MOBILE editor scrollW', await page.evaluate(() => `${document.documentElement.scrollWidth}/${innerWidth}`));

  await clickButton(page, 'Done');
  await waitForScreen(page, 'home');
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await startCampaignRaid(page, '1. Porch Light', { army: { ping: 4 } });
  await waitForRaid(page, 'scout');
  await page.waitForTimeout(500);
  await shot(page, 'artdirector/m-raid-scout.png');
  await page.getByRole('button', { name: /Start now/ }).first().click();
  await waitForRaid(page, 'attack');
  await page.waitForTimeout(600);
  await shot(page, 'artdirector/m-raid-attack.png');
  log('ERR mobile', errorSummary(errors));
  await close();
}
console.log('DONE');
