import {
  openGame, readState, clickButton, clickNode, rightClickNode, waitForRaid,
  startCampaignRaid, shot, press, reload,
} from '../../lib.mjs';

const log = (...a) => console.log(...a);

async function homeTexts(page) {
  return page.evaluate(() => {
    const btn = [...document.querySelectorAll('.progress button')][0];
    const note = document.querySelector('.lock-note');
    const rev = document.querySelector('.chip.revenue');
    return {
      upgradeLabel: btn?.textContent?.trim() ?? null,
      upgradeDisabled: btn ? btn.disabled : null,
      lockNote: note?.textContent?.trim() ?? null,
      pipsOn: document.querySelectorAll('.progress .pips i.on').length,
      pipsAll: document.querySelectorAll('.progress .pips i').length,
      pipLabel: document.querySelector('.progress .pips')?.getAttribute('aria-label') ?? null,
      revenueChip: rev?.textContent?.trim() ?? null,
      revenueDisabled: rev ? rev.disabled : null,
      topbar: document.querySelector('.topbar')?.innerText.replace(/\s+/g, ' ').trim() ?? null,
    };
  });
}

async function clickStartNow(page) {
  const st = await readState(page);
  if (st.raid?.phase === 'scout') {
    const b = page.getByRole('button', { name: /Start now/ }).first();
    if (await b.isVisible().catch(() => false)) await b.click();
    else await page.evaluate(() => { window.__pw.game.beginAttack(); window.__pw.game.changed(); });
    await waitForRaid(page, 'attack');
  }
}

async function setSpeed(page, s) {
  await page.evaluate((v) => { const r = window.__pw.game.raid; if (r) { r.speed = v; r.paused = false; } }, s);
}

/** Deploy `count` pings, one per border in rotation, spaced ~gapTicks sim ticks. */
async function pacedRaid(page, borders, count, gapTicks) {
  await clickStartNow(page);
  await setSpeed(page, 1);
  for (let i = 0; i < count; i++) {
    const id = borders[i % borders.length];
    await clickNode(page, id, { settle: 40 });
    const tick = await page.evaluate(() => window.__pw.game.raid?.sim.tick ?? 0);
    await page.waitForFunction(([t0, g]) => (window.__pw.game.raid?.sim.tick ?? 0) >= t0 + g,
      [tick, gapTicks], { timeout: 15000 }).catch(() => {});
  }
  await setSpeed(page, 4);
  await page.waitForFunction(() => window.__pw.game.raid?.phase === 'ended', null, { timeout: 70000 });
  await page.waitForTimeout(300);
  return readState(page);
}

async function resultInfo(page) {
  return page.evaluate(() => {
    const dlg = document.querySelector('[role="dialog"][aria-labelledby="result-h"]');
    return { open: !!dlg, title: dlg?.querySelector('h2')?.textContent?.trim() ?? null, text: dlg?.innerText.replace(/\s+/g, ' ').trim() ?? null };
  });
}

const run = async () => {
  const { page, errors, close } = await openGame({ seed: true });

  // ---------- initial Home ----------
  await shot(page, 'campaigner/01-home-start.png');
  const home0 = await homeTexts(page);
  log('HOME_START', JSON.stringify(home0));
  const s0 = await readState(page);
  log('STATE_START', JSON.stringify({ screen: s0.screen, core: s0.core, credits: s0.credits, best: s0.best, revenue: s0.revenue }));

  // Try the blocked upgrade.
  const up = page.locator('.progress button').first();
  let upgradeClick = 'clicked';
  try { await up.click({ timeout: 1200 }); } catch (e) { upgradeClick = 'not clickable: ' + String(e.message).split('\n')[0]; }
  const sAfterBlocked = await readState(page);
  log('BLOCKED_UPGRADE_ATTEMPT', JSON.stringify({ upgradeClick, core: sAfterBlocked.core, credits: sAfterBlocked.credits, reveal: await page.evaluate(() => !!document.querySelector('.reveal')) }));

  // ---------- three Core 1 raids ----------
  const nets = [
    { label: '1. Porch Light', borders: [2], count: 4, gap: 10 },
    { label: '2. Two Doors', borders: [2, 3], count: 4, gap: 30 },
    { label: '3. Night Watch', borders: [2, 3], count: 4, gap: 20 },
  ];
  const raidLog = [];
  for (const net of nets) {
    await startCampaignRaid(page, net.label, { army: { ping: 4 } });
    await shot(page, `campaigner/02-scout-${net.label.slice(0, 1)}.png`);
    const targetIds = await page.evaluate(() => window.__pw.game.raid.setup.layout.nodes.filter((n) => n.kind === 'border').map((n) => n.id));
    const borders = net.borders.filter((id) => targetIds.includes(id));
    const useBorders = borders.length ? borders : targetIds;
    log('RAID_START', net.label, 'borders', JSON.stringify(useBorders), 'targets', JSON.stringify(targetIds));
    let st = await pacedRaid(page, useBorders, net.count, net.gap);
    let res = await resultInfo(page);
    let creditsAfter = st.credits;
    let bestAfter = st.best;
    log('RAID_RESULT_1', net.label, JSON.stringify({ stars: st.raid?.result?.stars, reward: st.raid?.reward, credits: creditsAfter, best: bestAfter, res }));
    await shot(page, `campaigner/03-result-${net.label.slice(0, 1)}.png`);
    raidLog.push({ net: net.label, first: { stars: st.raid?.result?.stars, reward: st.raid?.reward, credits: creditsAfter }, result: res });

    // Replay once if not 3 stars, to see repeat-clear pay.
    if ((st.raid?.result?.stars ?? 0) < 3) {
      await clickButton(page, /Attack again/);
      await waitForRaid(page, 'scout');
      st = await pacedRaid(page, useBorders, net.count, net.gap);
      log('RAID_RESULT_2', net.label, JSON.stringify({ stars: st.raid?.result?.stars, reward: st.raid?.reward, credits: st.credits }));
      raidLog.push({ net: net.label, replay: { stars: st.raid?.result?.stars, reward: st.raid?.reward, credits: st.credits } });
      await shot(page, `campaigner/04-replay-${net.label.slice(0, 1)}.png`);
    }
    await clickButton(page, /Back to the Map/);
    await page.waitForFunction(() => window.__pw?.game?.screen === 'map');
  }

  // Repeat-clear rate on an already 3-starred network (Porch Light).
  await startCampaignRaid(page, '1. Porch Light', { army: { ping: 4 } });
  let stRep = await pacedRaid(page, [2], 4, 10);
  log('REPEAT_CLEAR', JSON.stringify({ stars: stRep.raid?.result?.stars, reward: stRep.raid?.reward, credits: stRep.credits }));
  await shot(page, 'campaigner/05-repeat-clear.png');
  await clickButton(page, /Back to the Map/);
  await page.waitForFunction(() => window.__pw?.game?.screen === 'map');
  await shot(page, 'campaigner/06-map-after-core1.png');
  log('MAP_STATE', JSON.stringify(await page.evaluate(() => ({ best: window.__pw.game.profile.best, credits: Math.floor(window.__pw.game.profile.credits), chapterStars: [...document.querySelectorAll('.chapter.current .chapter-meta')].map((e) => e.textContent.trim()) }))));

  // ---------- Home again: upgrade ready, economy ----------
  await clickButton(page, /Back to your network/);
  await page.waitForFunction(() => window.__pw?.game?.screen === 'home');
  const home1 = await homeTexts(page);
  log('HOME_AFTER_RAIDS', JSON.stringify(home1));
  await shot(page, 'campaigner/07-home-ready.png');

  // Revenue: force 8h of accrual (state shortcut), check cap, collect.
  const beforeRev = await readState(page);
  await page.evaluate(() => { window.__pw.game.accrueRevenue(8 * 3600 * 1000); window.__pw.game.changed(); });
  await page.waitForTimeout(400);
  const homeRev = await homeTexts(page);
  const stRev = await readState(page);
  await shot(page, 'campaigner/08-revenue-capped.png');
  log('REVENUE_FORCED_8H', JSON.stringify({ before: beforeRev.revenue, after: stRev.revenue, chip: homeRev.revenueChip }));

  await page.locator('.chip.revenue').click();
  await page.waitForTimeout(500);
  const stCollected = await readState(page);
  const homeCollected = await homeTexts(page);
  log('REVENUE_COLLECTED', JSON.stringify({ credits: stCollected.credits, revenue: stCollected.revenue, chip: homeCollected.revenueChip, toasts: stCollected.toasts }));
  await shot(page, 'campaigner/09-revenue-collected.png');

  // Force another 8h with the tank empty to show the cap again.
  await page.evaluate(() => { window.__pw.game.accrueRevenue(8 * 3600 * 1000); window.__pw.game.changed(); });
  await page.waitForTimeout(300);
  const stCap2 = await readState(page);
  log('REVENUE_CAP_AGAIN', JSON.stringify({ revenue: stCap2.revenue }));

  // Upgrade now that stars + credits are enough.
  const homeReady = await homeTexts(page);
  log('HOME_UPGRADE_READY', JSON.stringify(homeReady));
  await page.locator('.progress button').first().click();
  await page.waitForTimeout(600);
  const revealInfo = await page.evaluate(() => ({
    reveal: !!document.querySelector('.reveal'),
    text: document.querySelector('.reveal')?.innerText.replace(/\s+/g, ' ').trim() ?? null,
    core: window.__pw.game.profile.core,
    credits: Math.floor(window.__pw.game.profile.credits),
  }));
  log('UPGRADE_REVEAL', JSON.stringify(revealInfo));
  await shot(page, 'campaigner/10-core2-reveal.png');

  // ---------- Editor ----------
  await page.getByRole('button', { name: 'Build with it' }).click();
  await page.waitForFunction(() => window.__pw?.game?.screen === 'editor');
  await page.waitForTimeout(500);
  await shot(page, 'campaigner/11-editor-core2.png');
  const ed0 = await readState(page);
  log('EDITOR_START', JSON.stringify({ core: ed0.core, credits: ed0.credits, nodes: ed0.layout.nodes.length, links: ed0.layout.links.length, issues: ed0.issues }));

  // Auto-Cable
  await clickButton(page, 'Auto-Cable');
  await page.waitForTimeout(500);
  const edAuto = await readState(page);
  log('AUTOCABLE', JSON.stringify({ nodes: edAuto.layout.nodes.length, links: edAuto.layout.links.length, toasts: edAuto.toasts }));
  await shot(page, 'campaigner/12-autocable.png');

  // Place a router.
  const browser = page;
  await browser.locator('.palette button').filter({ hasText: /^Router/ }).first().click();
  const { clickTile } = await import('../../lib.mjs');
  await clickTile(page, 27, 10);
  await page.waitForTimeout(300);
  const edPlaced = await readState(page);
  log('PLACED_ROUTER', JSON.stringify({ credits: edPlaced.credits, nodes: edPlaced.layout.nodes.map((n) => ({ id: n.id, kind: n.kind, level: n.level })), toasts: edPlaced.toasts }));
  const newRouter = edPlaced.layout.nodes.find((n) => n.kind === 'router' && !ed0.layout.nodes.some((o) => o.id === n.id));

  // Upgrade it to L2 via the inspector.
  if (newRouter) {
    await clickNode(page, newRouter.id);
    await page.waitForTimeout(200);
    const l2 = page.locator('.panel.right section').filter({ hasText: `Router ${newRouter.id}` }).getByRole('button', { name: /L2/ });
    const l2Text = await l2.innerText().catch(() => '(no L2 button)');
    await l2.click().catch(() => {});
    await page.waitForTimeout(300);
    const edL2 = await readState(page);
    const lvl = edL2.layout.nodes.find((n) => n.id === newRouter.id)?.level;
    log('UPGRADE_BUILDING_L2', JSON.stringify({ l2Text, level: lvl, credits: edL2.credits, toasts: edL2.toasts }));
    await shot(page, 'campaigner/13-router-l2.png');

    // Sell it, then undo with Ctrl+Z.
    await rightClickNode(page, newRouter.id);
    await page.waitForTimeout(250);
    const menuText = await page.evaluate(() => document.querySelector('.ctxmenu')?.innerText.replace(/\s+/g, ' ').trim() ?? null);
    const sellBtn = page.locator('.ctxmenu [role="menuitem"].danger').first();
    await sellBtn.click();
    await page.waitForTimeout(300);
    const edSold = await readState(page);
    log('SOLD', JSON.stringify({ menuText, exists: edSold.layout.nodes.some((n) => n.id === newRouter.id), credits: edSold.credits, toasts: edSold.toasts }));
    await press(page, 'Control+z');
    await page.waitForTimeout(300);
    const edUndo = await readState(page);
    const restored = edUndo.layout.nodes.find((n) => n.id === newRouter.id);
    log('UNDO', JSON.stringify({ restored: !!restored, level: restored?.level, credits: edUndo.credits, toasts: edUndo.toasts }));
    await shot(page, 'campaigner/14-undo.png');

    // Reload: persistence.
    await reload(page);
    const stReload = await readState(page);
    const after = stReload.layout.nodes.find((n) => n.id === newRouter.id);
    log('PERSIST_AFTER_RELOAD', JSON.stringify({ screen: stReload.screen, core: stReload.core, credits: stReload.credits, node: after ? { id: after.id, level: after.level } : null, nodes: stReload.layout.nodes.length, issues: stReload.issues, toasts: stReload.toasts }));
    await shot(page, 'campaigner/15-reload-editor.png');

    const checks = await page.evaluate(() => {
      const hs = [...document.querySelectorAll('.panel.right h3')];
      const h = hs.find((x) => x.textContent.trim() === 'Checks');
      return h?.parentElement?.innerText.replace(/\s+/g, ' ').trim() ?? null;
    });
    log('CHECKS_PANEL', JSON.stringify({ checks }));
  }

  console.log('ERRORS', JSON.stringify(errors));
  await close();
};

run().catch((e) => { console.error('FATAL', e); process.exit(1); });
