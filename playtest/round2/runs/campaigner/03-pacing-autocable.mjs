// Round 2 — Campaigner fresh pass: C7 pacing tip on a failed Two Doors run, and D5 Auto-Cable
// actually filling a gap after a nearby building is added.
import {
  openGame, readState, clickButton, clickNode, startCampaignRaid, shot,
  waitForRaid, clickTile,
} from '../../../lib.mjs';

const log = (...a) => console.log(...a);

const resultInfo = (page) => page.evaluate(() => {
  const dlg = document.querySelector('[role="dialog"][aria-labelledby="result-h"]');
  return {
    open: !!dlg,
    title: dlg?.querySelector('h2')?.textContent?.trim() ?? null,
    stars: document.querySelectorAll('[role="dialog"][aria-labelledby="result-h"] .stars i.on')?.length ?? null,
    pacingTip: dlg?.querySelector('.pacing-tip')?.textContent?.trim() ?? null,
    payout: dlg?.querySelector('.payout')?.innerText.replace(/\s+/g, ' ').trim() ?? null,
    text: dlg?.innerText.replace(/\s+/g, ' ').trim() ?? null,
    buttons: [...(dlg?.querySelectorAll('button') ?? [])].map((b) => b.textContent.trim()),
  };
});

const run = async () => {
  const { page, errors, close } = await openGame({
    seed: { credits: 500, best: { porch: 3, doors: 3, watch: 3 } },
  });
  await page.waitForTimeout(500);

  // C7: a rush on Two Doors (all four squads on one door at once) should earn <3★ and show the tip.
  await startCampaignRaid(page, '2. Two Doors', { army: { ping: 4 } });
  await clickButton(page, /Start now/);
  await waitForRaid(page, 'attack');
  await page.evaluate(() => { const r = window.__pw.game.raid; if (r) { r.speed = 1; r.paused = false; } });
  for (let i = 0; i < 4; i++) await clickNode(page, 2, { settle: 50 });
  await page.evaluate(() => { const r = window.__pw.game.raid; if (r) { r.speed = 4; r.paused = false; } });
  await page.waitForFunction(() => window.__pw.game.raid?.phase === 'ended', null, { timeout: 80000 });
  await page.waitForTimeout(400);
  const st = await readState(page);
  const res = await resultInfo(page);
  log('RUSH_TWO_DOORS', JSON.stringify({ stars: st.raid?.result?.stars, outage: st.raid?.result?.outagePct, endReason: st.raid?.result?.endReason, res }));
  await shot(page, 'campaigner/50-pacing-tip-r2.png');

  await clickButton(page, /Back to the Map/);
  await page.waitForFunction(() => window.__pw?.game?.screen === 'map');
  await clickButton(page, 'Back to your network');
  await page.waitForFunction(() => window.__pw?.game?.screen === 'home');
  await clickButton(page, 'Edit network');
  await page.waitForFunction(() => window.__pw?.game?.screen === 'editor');
  await page.waitForTimeout(450);

  const before = await readState(page);
  log('EDITOR_BEFORE', JSON.stringify({ credits: before.credits, nodes: before.layout.nodes.length, links: before.layout.links.length }));

  // A Customer Hub close enough for copper, unlinked on placement.
  await page.locator('.palette button').filter({ hasText: /^Customer Hub/ }).first().click();
  await clickTile(page, 26, 19); // centre of the 2×2 hub → footprint at (25,18)
  await page.waitForTimeout(400);
  const placed = await readState(page);
  const newHub = placed.layout.nodes.find((n) => n.kind === 'hub' && !before.layout.nodes.some((o) => o.id === n.id));
  log('HUB_PLACED', JSON.stringify({ newHub, nodes: placed.layout.nodes.length, links: placed.layout.links.length, credits: placed.credits, toasts: placed.toasts }));

  await clickButton(page, 'Auto-Cable');
  await page.waitForTimeout(500);
  const after = await readState(page);
  log('AUTOCABLE_NEAR', JSON.stringify({
    links: after.layout.links.length,
    linkedToNew: newHub ? after.layout.links.some((l) => l.a === newHub.id || l.b === newHub.id) : false,
    toasts: after.toasts,
  }));
  await shot(page, 'campaigner/51-autocable-gap-r2.png');

  log('ERRORS', JSON.stringify(errors));
  await close();
};

run().catch((e) => { console.error('FATAL', e); process.exit(1); });
