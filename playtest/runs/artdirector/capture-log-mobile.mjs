import {
  openGame, readState, clickButton, waitForScreen, waitForRaid,
  startCampaignRaid, shot, errorSummary, clickNode,
} from '../../lib.mjs';
const log = (...a) => console.log(...a);

// Desktop: one raid then battle log; map scrolled; help overlay check
{
  const { page, errors, close } = await openGame({
    seed: { core: 3, credits: 4820, best: { porch: 3, doors: 2, watch: 3, closed: 3 }, revealed: 6, raidsPlayed: 6 },
  });
  await waitForScreen(page, 'home');
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await page.evaluate(() => { const m = document.querySelector('.map'); if (m) m.scrollTop = 950; });
  await page.waitForTimeout(500);
  await shot(page, 'artdirector/map-scroll-locked.png');
  log('MAP scroll', JSON.stringify(await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.net-card')];
    return { mapScrollH: document.querySelector('.map')?.scrollHeight, locked: cards.filter(c => c.disabled).length, firstLocked: cards.find(c => c.disabled)?.getAttribute('aria-label') };
  })));

  // play a raid so the battle log has a record
  await page.evaluate(() => { const m = document.querySelector('.map'); if (m) m.scrollTop = 0; });
  await startCampaignRaid(page, '1. Porch Light', { army: { ping: 8, syn: 4 } });
  await waitForRaid(page, 'scout');
  await page.getByRole('button', { name: /Start now/ }).first().click();
  await waitForRaid(page, 'attack');
  await page.evaluate(() => { const r = window.__pw.game.raid; if (r) { r.speed = 4; r.paused = false; } });
  const s = await readState(page);
  for (const id of s.raid.targets.filter(n => n.kind === 'border').map(n => n.id)) {
    await page.evaluate(() => { window.__pw.game.raid.payload = 'ping'; window.__pw.game.changed(); });
    await clickNode(page, id, { settle: 80 });
  }
  for (let i = 0; i < 70; i++) {
    const st = await readState(page);
    if (!st.raid || st.raid.phase === 'ended') break;
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(800);
  // exit -> map -> home -> log
  await page.evaluate(() => window.__pw.game.exitRaid());
  await page.waitForTimeout(800);
  log('after exit', (await readState(page)).screen);
  if ((await readState(page)).screen === 'map') await clickButton(page, 'Back to your network');
  await waitForScreen(page, 'home');
  await clickButton(page, 'Battle log');
  await page.waitForTimeout(900);
  await shot(page, 'artdirector/battlelog.png');
  const blogInfo = await page.evaluate(() => {
    const r = document.querySelector('.battles li');
    return { rows: document.querySelectorAll('.battles li').length, rowH: r?.getBoundingClientRect().height, h1: document.querySelector('.map-head h1')?.getBoundingClientRect().toJSON() };
  });
  log('BATTLELOG', JSON.stringify(blogInfo));
  // open row
  const row = page.locator('.battles li button').first();
  if (await row.count()) { await row.click().catch(() => {}); await page.waitForTimeout(500); await shot(page, 'artdirector/battlelog-open.png'); }
  log('ERR desktop', errorSummary(errors));
  await close();
}

// Mobile pass
{
  const { page, errors, close } = await openGame({
    viewport: { width: 390, height: 844 },
    seed: { core: 3, credits: 4820, best: { porch: 3, doors: 2, watch: 3 }, revealed: 4, raidsPlayed: 4 },
    deviceScaleFactor: 1,
  });
  await waitForScreen(page, 'home');
  await page.waitForTimeout(900);
  await shot(page, 'artdirector/m-home.png');
  log('MOBILE home', JSON.stringify(await page.evaluate(() => {
    const q = (s) => document.querySelector(s)?.getBoundingClientRect().toJSON();
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, core: q('.home-core'), art: q('.home-core canvas'), go: q('.home-go') };
  })));
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await page.waitForTimeout(700);
  await shot(page, 'artdirector/m-map.png');
  await page.evaluate(() => { const m = document.querySelector('.map'); if (m) m.scrollTop = 620; });
  await page.waitForTimeout(400);
  await shot(page, 'artdirector/m-map-scroll.png');
  await clickButton(page, 'Back to your network');
  await waitForScreen(page, 'home');
  await clickButton(page, 'Edit network');
  await waitForScreen(page, 'editor');
  await page.waitForTimeout(800);
  await shot(page, 'artdirector/m-editor.png');
  log('MOBILE editor', JSON.stringify(await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth, iw: innerWidth,
    panels: [...document.querySelectorAll('.panel')].map(p => ({ c: p.className, r: p.getBoundingClientRect().toJSON() })),
    canvas: document.querySelector('.stage canvas')?.getBoundingClientRect().toJSON(),
  }))));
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
  await page.waitForTimeout(900);
  await shot(page, 'artdirector/m-raid-attack.png');
  log('MOBILE raid', JSON.stringify(await page.evaluate(() => {
    const q = (s) => document.querySelector(s)?.getBoundingClientRect().toJSON();
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, hud: q('.hud-top'), bottom: q('.hud-bottom') };
  })));
  log('ERR mobile', errorSummary(errors));
  await close();
}
console.log('DONE');
