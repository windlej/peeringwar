import {
  openGame, readState, clickButton, clickText, press, waitForScreen, waitForRaid,
  startCampaignRaid, setArmy, shot, errorSummary, clickNode, reload,
} from '../../lib.mjs';

const out = [];
const log = (...a) => { console.log(...a); out.push(a.join(' ')); };

// ---------- Landing (true first visit) ----------
{
  const { page, errors, close } = await openGame({ viewport: { width: 1440, height: 900 } });
  await page.waitForTimeout(1200);
  await shot(page, 'artdirector/landing-hero.png');
  await shot(page, 'artdirector/landing-full.png', { fullPage: true });
  const h = await page.evaluate(() => ({
    docH: document.documentElement.scrollHeight,
    h1: document.querySelector('h1')?.getBoundingClientRect(),
    heroArt: document.querySelector('.hero-art')?.getBoundingClientRect(),
    ctas: [...document.querySelectorAll('.actions button')].map(b => ({ t: b.textContent, r: b.getBoundingClientRect() })),
  }));
  log('LANDING', JSON.stringify(h));
  log('ERR landing', errorSummary(errors));
  await close();
}

// ---------- In-game, returning Core 3 player ----------
const { page, errors, close } = await openGame({
  seed: {
    core: 3, credits: 4820,
    best: { porch: 3, doors: 2, watch: 3, closed: 3, knock: 2, hidden: 1 },
    revealed: 7, raidsPlayed: 9,
  },
});
await waitForScreen(page, 'home');
await page.waitForTimeout(500);
await shot(page, 'artdirector/home.png');
let st = await readState(page);
log('HOME', JSON.stringify({ core: st.core, credits: st.credits, layout: st.layout, revenue: st.revenue, issues: st.issues.length }));

// Simulate a night so Overnight has content
const sim = page.getByText('Simulate a night').first();
if (await sim.isVisible().catch(() => false)) {
  await sim.click();
  await page.waitForTimeout(1200);
  await shot(page, 'artdirector/home-overnight.png');
}

// Help modal
await page.getByRole('button', { name: 'Help and controls' }).click();
await page.waitForTimeout(300);
await shot(page, 'artdirector/help.png');
const helpGeo = await page.evaluate(() => {
  const d = document.querySelector('[role="dialog"]');
  const r = d?.getBoundingClientRect();
  return r ? { x: r.x, y: r.y, w: r.width, h: r.height, scrollH: d.scrollHeight, clientH: d.clientHeight } : null;
});
log('HELP', JSON.stringify(helpGeo));
await press(page, 'Escape');
await page.waitForTimeout(200);

// Editor
await clickButton(page, 'Edit network');
await waitForScreen(page, 'editor');
await page.waitForTimeout(700);
await shot(page, 'artdirector/editor.png');
// select a building to show inspector + ghost
await page.locator('.palette button').filter({ hasText: 'Firewall' }).first().click().catch(() => {});
await page.waitForTimeout(250);
await page.mouse.move(720, 450);
await page.waitForTimeout(300);
await shot(page, 'artdirector/editor-ghost.png');
log('EDITOR', JSON.stringify(await page.evaluate(() => ({
  panels: [...document.querySelectorAll('.panel')].map(p => ({ c: p.className, w: p.getBoundingClientRect().width, h: p.getBoundingClientRect().height })),
  canvas: document.querySelector('.stage canvas')?.getBoundingClientRect(),
}))));

// Map
await clickButton(page, 'Back to your network');
await waitForScreen(page, 'home');
await clickButton(page, 'The Map');
await waitForScreen(page, 'map');
await page.waitForTimeout(700);
await shot(page, 'artdirector/map.png');
await shot(page, 'artdirector/map-full.png', { fullPage: true });
log('MAP', JSON.stringify(await page.evaluate(() => ({
  chapters: [...document.querySelectorAll('.chapter')].map(c => ({ c: c.className, h: c.getBoundingClientRect().height })),
  cards: [...document.querySelectorAll('.net-card')].slice(0, 4).map(c => ({ a: c.getAttribute('aria-label'), r: c.getBoundingClientRect().toJSON() })),
}))));

// Raid scout: pick a network
await startCampaignRaid(page, '7. Star', { army: { ping: 4, syn: 2 } });
await waitForRaid(page, 'scout');
await page.waitForTimeout(900);
await shot(page, 'artdirector/raid-scout.png');

// Attack
await page.getByRole('button', { name: /Start now/ }).first().click();
await waitForRaid(page, 'attack');
await page.waitForTimeout(500);
// deploy a couple of squads at the first border(s)
const s2 = await readState(page);
const borders = s2.raid.targets.filter(n => n.kind === 'border').map(n => n.id);
log('RAID targets', JSON.stringify(s2.raid.targets), 'borders', JSON.stringify(borders));
for (const id of borders.slice(0, 2)) {
  await page.evaluate(() => { window.__pw.game.raid.payload = 'ping'; window.__pw.game.changed(); });
  await clickNode(page, id, { settle: 100 });
}
await page.waitForTimeout(1400);
await shot(page, 'artdirector/raid-attack.png');

// Let it run to result quicker
await page.evaluate(() => { const r = window.__pw.game.raid; if (r) { r.speed = 4; r.paused = false; } });
for (let i = 0; i < 90; i++) {
  const s = await readState(page);
  if (!s.raid || s.raid.phase === 'ended') break;
  if (i === 0) {
    await page.evaluate(() => { window.__pw.game.raid.payload = 'ping'; window.__pw.game.changed(); });
    for (const id of borders) await clickNode(page, id, { settle: 40 }).catch(() => {});
  }
  await page.waitForTimeout(400);
}
await page.waitForTimeout(700);
await shot(page, 'artdirector/result.png');
st = await readState(page);
log('RESULT', JSON.stringify(st.raid?.result), JSON.stringify(st.toasts));

// Exit to home then Battle log
await page.getByRole('button', { name: /Back|Home|Your network|Return/i }).first().click().catch(async () => {
  await page.evaluate(() => window.__pw.game.exitRaid());
});
await page.waitForTimeout(700);
if ((await readState(page)).screen !== 'home') {
  await clickButton(page, 'Back to your network').catch(() => {});
}
await clickButton(page, 'Battle log');
await page.waitForTimeout(600);
await shot(page, 'artdirector/battlelog.png');
log('SCREEN after log', (await readState(page)).screen);
log('ERR game', errorSummary(errors));
await close();
console.log('DONE');
