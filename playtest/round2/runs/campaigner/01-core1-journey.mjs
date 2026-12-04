// Round 2 — Campaigner: Core 1 → Core 2 journey, re-verifying C2/C6/C7/D4/D5/C14-adjacent
// copy plus the economy and editor persistence. Real UI clicks; seeded returning Core 1 profile.
import {
  openGame, readState, clickButton, clickNode, startCampaignRaid, shot,
  press, reload, waitForRaid,
} from '../../../lib.mjs';

const log = (...a) => console.log(...a);

const tick = (page) => page.evaluate(() => window.__pw.game.raid?.sim.tick ?? 0);

async function waitTicks(page, n) {
  const t0 = await tick(page);
  await page.waitForFunction(([a, b]) => (window.__pw.game.raid?.sim.tick ?? 0) >= a + b, [t0, n], { timeout: 20000 }).catch(() => {});
}

async function deploy(page, ids) {
  for (const id of ids) await clickNode(page, id, { settle: 40 });
}

/** `plan` is one entry per deployment moment; each entry lists borders to hit together. */
async function runPlan(page, plan, gapTicks) {
  await page.evaluate(() => { const r = window.__pw.game.raid; if (r) { r.speed = 1; r.paused = false; } });
  for (let i = 0; i < plan.length; i++) {
    await deploy(page, plan[i]);
    if (i < plan.length - 1) await waitTicks(page, gapTicks);
  }
  await page.evaluate(() => { const r = window.__pw.game.raid; if (r) { r.speed = 4; r.paused = false; } });
  await page.waitForFunction(() => window.__pw.game.raid?.phase === 'ended', null, { timeout: 80000 });
  await page.waitForTimeout(350);
  return readState(page);
}

async function resultInfo(page) {
  return page.evaluate(() => {
    const dlg = document.querySelector('[role="dialog"][aria-labelledby="result-h"]');
    return {
      open: !!dlg,
      title: dlg?.querySelector('h2')?.textContent?.trim() ?? null,
      payout: dlg?.querySelector('.payout')?.innerText.replace(/\s+/g, ' ').trim() ?? null,
      pacingTip: dlg?.querySelector('.pacing-tip')?.textContent?.trim() ?? null,
      nightNote: [...(dlg?.querySelectorAll('p.muted.small') ?? [])].map((p) => p.textContent.trim()).find((t) => /overnight/i.test(t)) ?? null,
      buttons: [...(dlg?.querySelectorAll('button') ?? [])].map((b) => b.textContent.trim()),
      text: dlg?.innerText.replace(/\s+/g, ' ').trim() ?? null,
    };
  });
}

async function homeInfo(page) {
  return page.evaluate(() => {
    const btn = document.querySelector('.progress button');
    const note = document.querySelector('.lock-note');
    const chip = document.querySelector('.chip.revenue');
    return {
      upgradeLabel: btn?.textContent?.trim() ?? null,
      upgradeDisabled: btn?.disabled ?? null,
      lockNote: note?.textContent?.trim() ?? null,
      pips: `${document.querySelectorAll('.progress .pips i.on').length}/${document.querySelectorAll('.progress .pips i').length}`,
      count: document.querySelector('.progress .count')?.textContent?.trim() ?? null,
      revenueChip: chip?.textContent?.trim() ?? null,
      storageLine: document.querySelector('.home-go .next.storage')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
      nextLine: document.querySelector('.home-go .next:not(.storage)')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
      status: document.querySelector('.home-status')?.innerText.replace(/\s+/g, ' ').trim() ?? null,
    };
  });
}

async function mapInfo(page) {
  return page.evaluate(() => ({
    chapters: [...document.querySelectorAll('.chapter')].map((ch) => ({
      current: ch.classList.contains('current'),
      locked: ch.classList.contains('locked'),
      meta: ch.querySelector('.chapter-meta')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
      cards: [...ch.querySelectorAll('.net-card')].map((c) => ({
        label: c.getAttribute('aria-label'),
        repeat: c.querySelector('.repeat')?.textContent?.trim() ?? null,
        disabled: c.disabled,
      })),
    })),
  }));
}

const run = async () => {
  const { page, errors, close } = await openGame({ seed: true });
  await page.waitForTimeout(500);

  const home0 = await homeInfo(page);
  log('HOME_START', JSON.stringify(home0));
  await shot(page, 'campaigner/01-home-start-r2.png');

  // C2: the price must be visible while the star gate is still blocked.
  await page.locator('.progress button').first().click({ timeout: 1200 }).catch(() => {});
  const blocked = await readState(page);
  log('BLOCKED_UPGRADE_CLICK', JSON.stringify({ core: blocked.core, credits: blocked.credits, reveal: !!(await page.evaluate(() => document.querySelector('.reveal'))) }));

  const nets = [
    { label: '1. Porch Light', plan: [[2], [2], [2], [2]], gap: 10, key: 'porch' },
    { label: '2. Two Doors', plan: [[2, 3], [2, 3]], gap: 20, key: 'doors' },
    { label: '3. Night Watch', plan: [[2, 3], [2, 3]], gap: 30, key: 'watch' },
  ];
  const raidLog = [];

  for (const net of nets) {
    await startCampaignRaid(page, net.label, { army: { ping: 4 } });
    const ids = await page.evaluate(() => window.__pw.game.raid.setup.layout.nodes.filter((n) => n.kind === 'border').map((n) => n.id));
    const plan = net.plan.map((p) => p.filter((id) => ids.includes(id)));
    const usePlan = plan.every((p) => p.length) ? plan : [ids, ids];
    await clickButton(page, /Start now/);
    await waitForRaid(page, 'attack');
    log('RAID_START', net.label, JSON.stringify({ borders: ids, plan: usePlan }));
    const st = await runPlan(page, usePlan, net.gap);
    const res = await resultInfo(page);
    log('RAID_RESULT', net.label, JSON.stringify({
      stars: st.raid?.result?.stars, outage: st.raid?.result?.outagePct,
      endReason: st.raid?.result?.endReason, ticks: st.raid?.result?.ticks,
      reward: st.raid?.reward, credits: st.credits, best: st.best, res,
    }));
    raidLog.push({ net: net.label, stars: st.raid?.result?.stars, reward: st.raid?.reward, res });
    await shot(page, `campaigner/03-result-${net.key}-r2.png`);
    await clickButton(page, /Back to the Map/);
    await page.waitForFunction(() => window.__pw?.game?.screen === 'map');
    if (net.key === 'porch') {
      log('MAP_AFTER_3STARS', JSON.stringify(await mapInfo(page)));
      await shot(page, 'campaigner/06a-map-3stars-r2.png');
    }
  }

  await page.evaluate(() => window.__pw.game.go('home'));
  await page.waitForFunction(() => window.__pw?.game?.screen === 'home');
  const home1 = await homeInfo(page);
  log('HOME_AFTER_CORE1', JSON.stringify(home1));
  await shot(page, 'campaigner/07-home-ready-r2.png');

  // D4: chapter meta once the star gate is met (all three networks cleared).
  await clickButton(page, 'The Map');
  await page.waitForFunction(() => window.__pw?.game?.screen === 'map');
  log('MAP_GATE_MET', JSON.stringify(await mapInfo(page)));
  await shot(page, 'campaigner/06b-map-gate-met-r2.png');

  // C6/D4: repeat label on the Map card.
  const repeatLabel = await page.evaluate(() => [...document.querySelectorAll('.net-card')].map((c) => c.querySelector('.repeat')?.textContent?.trim()).filter(Boolean));
  log('MAP_REPEAT_LABELS', JSON.stringify(repeatLabel));

  // C6: real repeat clear on a 3★ network, read the result reward line.
  await startCampaignRaid(page, '1. Porch Light', { army: { ping: 4 } });
  await clickButton(page, /Start now/);
  await waitForRaid(page, 'attack');
  const rep = await runPlan(page, [[2], [2], [2], [2]], 10);
  const repRes = await resultInfo(page);
  log('REPEAT_CLEAR', JSON.stringify({ stars: rep.raid?.result?.stars, reward: rep.raid?.reward, credits: rep.credits, res: repRes }));
  await shot(page, 'campaigner/05-repeat-clear-r2.png');
  await clickButton(page, /Back to the Map/);
  await page.waitForFunction(() => window.__pw?.game?.screen === 'map');

  // Home: repeat label on the "next" line and upgrade label (C2/C6).
  await page.evaluate(() => window.__pw.game.go('home'));
  await page.waitForFunction(() => window.__pw?.game?.screen === 'home');
  const home2 = await homeInfo(page);
  log('HOME_REPEAT_AND_UPGRADE', JSON.stringify(home2));
  await shot(page, 'campaigner/07b-home-repeat-r2.png');

  // C6: revenue cap + overflow copy, collect.
  await page.evaluate(() => { window.__pw.game.accrueRevenue(8 * 3600 * 1000); window.__pw.game.changed(); });
  await page.waitForTimeout(450);
  const capped = await readState(page);
  const homeCap = await homeInfo(page);
  log('REVENUE_CAPPED', JSON.stringify({ revenue: capped.revenue, chip: homeCap.revenueChip, storageLine: homeCap.storageLine }));
  await shot(page, 'campaigner/08-revenue-capped-r2.png');
  await page.locator('.chip.revenue').click();
  await page.waitForTimeout(450);
  const collected = await readState(page);
  log('REVENUE_COLLECTED', JSON.stringify({ credits: collected.credits, revenue: collected.revenue, toasts: collected.toasts }));
  await shot(page, 'campaigner/09-revenue-collected-r2.png');

  // Upgrade to Core 2 (gate should already be open: stars + credits).
  await page.locator('.progress button').first().click();
  await page.waitForTimeout(600);
  const reveal = await page.evaluate(() => ({
    reveal: !!document.querySelector('.reveal'),
    text: document.querySelector('.reveal')?.innerText.replace(/\s+/g, ' ').trim() ?? null,
    core: window.__pw.game.profile.core,
    credits: Math.floor(window.__pw.game.profile.credits),
  }));
  log('UPGRADE_REVEAL', JSON.stringify(reveal));
  await shot(page, 'campaigner/10-core2-reveal-r2.png');

  await page.getByRole('button', { name: 'Build with it' }).click();
  await page.waitForFunction(() => window.__pw?.game?.screen === 'editor');
  await page.waitForTimeout(500);
  const ed0 = await readState(page);
  log('EDITOR_START', JSON.stringify({ core: ed0.core, credits: ed0.credits, nodes: ed0.layout.nodes.length, links: ed0.layout.links.length }));

  // D5: Auto-Cable on the already-wired starter must explain itself.
  await clickButton(page, 'Auto-Cable');
  await page.waitForTimeout(450);
  const auto1 = await readState(page);
  log('AUTOCABLE_FIRST', JSON.stringify({ links: auto1.layout.links.length, toasts: auto1.toasts }));
  await shot(page, 'campaigner/12a-autocable-first-r2.png');

  // Place an unlinked stub, then Auto-Cable should actually fill the gap.
  await page.locator('.palette button').filter({ hasText: /^Router/ }).first().click();
  const { clickTile } = await import('../../../lib.mjs');
  await clickTile(page, 27, 10);
  await page.waitForTimeout(350);
  const edPlaced = await readState(page);
  const newRouter = edPlaced.layout.nodes.find((n) => n.kind === 'router' && !ed0.layout.nodes.some((o) => o.id === n.id));
  log('PLACED_ROUTER', JSON.stringify({ newRouter, nodes: edPlaced.layout.nodes.length, links: edPlaced.layout.links.length, toasts: edPlaced.toasts }));
  await shot(page, 'campaigner/12b-router-placed-r2.png');
  await clickButton(page, 'Auto-Cable');
  await page.waitForTimeout(450);
  const auto2 = await readState(page);
  log('AUTOCABLE_AFTER_PLACE', JSON.stringify({ links: auto2.layout.links.length, linkedToNew: auto2.layout.links.some((l) => l.a === newRouter?.id || l.b === newRouter?.id), toasts: auto2.toasts }));
  await shot(page, 'campaigner/12c-autocable-wired-r2.png');

  // Upgrade / sell / undo / reload persistence.
  if (newRouter) {
    await clickNode(page, newRouter.id);
    await page.waitForTimeout(250);
    const l2 = page.locator('.panel.right section').filter({ hasText: `Router ${newRouter.id}` }).getByRole('button', { name: /L2/ });
    const l2Text = await l2.innerText().catch(() => '(no L2 button)');
    await l2.click().catch(() => {});
    await page.waitForTimeout(350);
    const edL2 = await readState(page);
    log('UPGRADE_L2', JSON.stringify({ l2Text, level: edL2.layout.nodes.find((n) => n.id === newRouter.id)?.level, credits: edL2.credits }));
    await shot(page, 'campaigner/13-router-l2-r2.png');

    const { rightClickNode } = await import('../../../lib.mjs');
    await rightClickNode(page, newRouter.id);
    await page.waitForTimeout(250);
    await page.locator('.ctxmenu [role="menuitem"].danger').first().click();
    await page.waitForTimeout(350);
    const sold = await readState(page);
    log('SOLD', JSON.stringify({ exists: sold.layout.nodes.some((n) => n.id === newRouter.id), credits: sold.credits, toasts: sold.toasts }));
    await press(page, 'Control+z');
    await page.waitForTimeout(350);
    const undone = await readState(page);
    const restored = undone.layout.nodes.find((n) => n.id === newRouter.id);
    log('UNDO', JSON.stringify({ restored: !!restored, level: restored?.level, credits: undone.credits, toasts: undone.toasts }));
    await shot(page, 'campaigner/14-undo-r2.png');

    await reload(page);
    const afterReload = await readState(page);
    const node = afterReload.layout.nodes.find((n) => n.id === newRouter.id);
    log('PERSIST_RELOAD', JSON.stringify({
      screen: afterReload.screen, core: afterReload.core, credits: afterReload.credits,
      node: node ? { id: node.id, level: node.level } : null, nodes: afterReload.layout.nodes.length,
      links: afterReload.layout.links.length, issues: afterReload.issues, toasts: afterReload.toasts,
    }));
    await shot(page, 'campaigner/15-reload-r2.png');
  }

  log('ERRORS', JSON.stringify(errors));
  await close();
};

run().catch((e) => { console.error('FATAL', e); process.exit(1); });
