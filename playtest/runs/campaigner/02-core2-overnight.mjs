import { openGame, readState, clickButton, clickText, shot, waitForRaid } from '../../lib.mjs';

const log = (...a) => console.log(...a);

const run = async () => {
  // ============ A. Overnight: 3 raids played, 10 h since the last visit ============
  const a = await openGame({
    seed: { raidsPlayed: 3, lastOvernightAt: Date.now() - 10 * 3600 * 1000, credits: 400 },
  });
  const page = a.page;
  await page.waitForTimeout(800);
  const home = await page.evaluate(() => ({
    overnightTitle: document.querySelector('.overnight h2')?.textContent?.trim(),
    rows: [...document.querySelectorAll('.overnight .raid-row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()),
    overnightFull: document.querySelector('.overnight')?.innerText.replace(/\s+/g, ' ').trim(),
    revenueChip: document.querySelector('.chip.revenue')?.textContent?.trim(),
    credits: Math.floor(window.__pw.game.profile.credits),
    overnightCount: window.__pw.game.profile.overnight.length,
    simulateVisible: [...document.querySelectorAll('.overnight button')].some((b) => /Simulate a night/.test(b.textContent)),
    status: document.querySelector('.home-status')?.innerText.replace(/\s+/g, ' ').trim(),
  }));
  log('OVERNIGHT_HOME', JSON.stringify(home));
  await shot(page, 'campaigner/20-overnight-home.png');

  // Watch the first raid from Home.
  await page.locator('.overnight .raid-row button').first().click();
  await waitForRaid(page, 'any');
  await page.evaluate(() => { const r = window.__pw.game.raid; if (r) { r.speed = 4; r.paused = false; } });
  await page.waitForTimeout(4000);
  const mid = await readState(page);
  log('OVERNIGHT_REPLAY_MID', JSON.stringify({ phase: mid.raid?.phase, tick: mid.raid?.tick, stars: mid.raid?.stars, ctx: mid.raid?.ctx, totalTicks: await page.evaluate(() => window.__pw.game.raid?.replay?.totalTicks) }));
  await shot(page, 'campaigner/21-overnight-replay.png');

  // Jump to the end of the replay (state shortcut) to read the postmortem/result.
  await page.evaluate(() => { const r = window.__pw.game.raid; window.__pw.game.seekReplay(r.replay.totalTicks); });
  await page.waitForTimeout(400);
  const res = await page.evaluate(() => ({
    open: !!document.querySelector('[role="dialog"][aria-labelledby="result-h"]'),
    title: document.querySelector('[role="dialog"][aria-labelledby="result-h"] h2')?.textContent?.trim(),
    text: document.querySelector('[role="dialog"][aria-labelledby="result-h"]')?.innerText.replace(/\s+/g, ' ').trim(),
    buttons: [...document.querySelectorAll('[role="dialog"][aria-labelledby="result-h"] button')].map((b) => b.textContent.trim()),
  }));
  log('OVERNIGHT_RESULT', JSON.stringify(res));
  await shot(page, 'campaigner/22-overnight-result.png');

  // Try "Fix my network".
  const fix = page.getByRole('button', { name: 'Fix my network' });
  if (await fix.isVisible().catch(() => false)) {
    await fix.click();
    await page.waitForTimeout(500);
    log('FIX_MY_NETWORK', JSON.stringify(await page.evaluate(() => ({
      screen: window.__pw.game.screen,
      issues: window.__pw.game.ed.issues,
      checks: [...document.querySelectorAll('.panel.right h3')].find((h) => h.textContent.trim() === 'Checks')?.parentElement?.innerText.replace(/\s+/g, ' ').trim(),
      selected: window.__pw.game.ed.selected,
    }))));
    await shot(page, 'campaigner/23-fix-my-network.png');
  } else {
    log('FIX_MY_NETWORK', 'button not visible');
  }

  // Back Home, then use the Prototype "Simulate a night" link.
  await page.getByRole('button', { name: 'Done' }).click().catch(() => {});
  await page.waitForTimeout(400);
  if (await page.evaluate(() => window.__pw.game.screen !== 'home')) {
    await clickButton(page, /Back to your network/).catch(() => {});
    await page.waitForTimeout(400);
  }
  const beforeSim = await readState(page);
  const sim = page.getByRole('button', { name: /Simulate a night/ });
  const simVisible = await sim.isVisible().catch(() => false);
  if (simVisible) {
    await sim.click();
    await page.waitForTimeout(700);
    const afterSim = await readState(page);
    log('SIMULATE_A_NIGHT', JSON.stringify({
      beforeRaids: beforeSim.layout ? beforeSim.raid : null,
      beforeCount: await page.evaluate(() => 0), // placeholder
      countBefore: beforeSim.revenue,
      revenueBefore: beforeSim.revenue,
      revenueAfter: afterSim.revenue,
      creditsBefore: beforeSim.credits,
      creditsAfter: afterSim.credits,
      overnightLen: await page.evaluate(() => window.__pw.game.profile.overnight.length),
      rows: await page.evaluate(() => [...document.querySelectorAll('.overnight .raid-row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim())),
      toasts: afterSim.toasts,
    }));
    await shot(page, 'campaigner/24-simulate-night.png');
  } else {
    log('SIMULATE_A_NIGHT', 'not visible');
  }
  console.log('ERRORS_A', JSON.stringify(a.errors));
  await a.close();

  // ============ B. Core 2 profile: upgrade gate + next chapter costs ============
  const b = await openGame({ seed: { core: 2, credits: 1200, best: { porch: 3, doors: 3, watch: 3 } } });
  const p2 = b.page;
  await p2.waitForTimeout(600);
  const home2 = await p2.evaluate(() => {
    const btn = document.querySelector('.progress button');
    return {
      core: window.__pw.game.profile.core,
      credits: Math.floor(window.__pw.game.profile.credits),
      totalStars: window.__pw.game.profile.best,
      nextEyebrow: document.querySelector('.progress .eyebrow')?.textContent?.trim(),
      pips: document.querySelectorAll('.progress .pips i.on').length + '/' + document.querySelectorAll('.progress .pips i').length,
      count: document.querySelector('.progress .count')?.textContent?.trim(),
      upgradeLabel: btn?.textContent?.trim(),
      upgradeDisabled: btn?.disabled,
      lockNote: document.querySelector('.lock-note')?.textContent?.trim(),
      topbar: document.querySelector('.topbar')?.innerText.replace(/\s+/g, ' ').trim(),
      nextMap: document.querySelector('.home-go .next')?.textContent?.trim(),
    };
  });
  log('CORE2_HOME', JSON.stringify(home2));
  await shot(p2, 'campaigner/30-core2-home.png');

  // Map: Core 2 cards and Core 3 lock text.
  await clickButton(p2, 'The Map');
  await p2.waitForTimeout(500);
  const map2 = await p2.evaluate(() => ({
    chapters: [...document.querySelectorAll('.chapter')].map((ch) => ({
      locked: ch.classList.contains('locked'),
      meta: ch.querySelector('.chapter-meta')?.textContent?.trim(),
      cards: [...ch.querySelectorAll('.net-card')].map((c) => ({ label: c.getAttribute('aria-label'), disabled: c.disabled })),
    })),
  }));
  log('CORE2_MAP', JSON.stringify(map2));
  await shot(p2, 'campaigner/31-core2-map.png');

  // Army builder for the first Core 2 network: capacity + SYN.
  await clickButton(p2, '4. Closed Door');
  await p2.waitForTimeout(500);
  const army = await p2.evaluate(() => {
    const dlg = document.querySelector('[role="dialog"][aria-labelledby="army-h"]');
    return { text: dlg?.innerText.replace(/\s+/g, ' ').trim() ?? null, capacity: document.querySelector('.capacity')?.textContent?.trim() };
  });
  log('CORE2_ARMY', JSON.stringify(army));
  await shot(p2, 'campaigner/32-core2-army.png');
  await clickButton(p2, 'Cancel');

  // Editor: L2 price and caps visible before committing.
  await clickButton(p2, /Back to your network/);
  await p2.waitForTimeout(300);
  await clickButton(p2, 'Edit network');
  await p2.waitForTimeout(600);
  const ed2 = await p2.evaluate(() => ({
    palette: [...document.querySelectorAll('.palette button')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()),
    checks: [...document.querySelectorAll('.panel.right h3')].find((h) => h.textContent.trim() === 'Checks')?.parentElement?.innerText.replace(/\s+/g, ' ').trim(),
  }));
  log('CORE2_EDITOR', JSON.stringify(ed2));
  await shot(p2, 'campaigner/33-core2-editor.png');

  // Select the router and read its L2 button/price.
  const routerId = await p2.evaluate(() => window.__pw.game.ed.layout.nodes.find((n) => n.kind === 'router')?.id);
  if (routerId) {
    const pt = await p2.evaluate((id) => window.__pw.stage.nodeScreen(id), routerId);
    const box = await p2.locator('.stage canvas').first().boundingBox();
    await p2.mouse.click(box.x + pt.x, box.y + pt.y);
    await p2.waitForTimeout(400);
    const insp = await p2.evaluate(() => ({
      inspector: [...document.querySelectorAll('.panel.right section')].map((s) => s.innerText.replace(/\s+/g, ' ').trim()).find((t) => t.startsWith('Router')),
      credits: Math.floor(window.__pw.game.profile.credits),
    }));
    log('CORE2_INSPECTOR', JSON.stringify(insp));
    await shot(p2, 'campaigner/34-core2-l2-price.png');
  }

  console.log('ERRORS_B', JSON.stringify(b.errors));
  await b.close();
};

run().catch((e) => { console.error('FATAL', e); process.exit(1); });
