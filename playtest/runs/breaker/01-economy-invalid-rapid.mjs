// BREAKER 01 — economy integrity, invalid editor states, rapid input.
// Seed: Core 5, 10k credits, 3 stars on every network except Backbone.
import {
  openGame, readState, clickButton, clickNode, clickTile, rightClickNode,
  waitForScreen, waitForRaid, shot, errorSummary, selectBuild, placeBuilding, press,
} from '../../lib.mjs';

const log = (tag, obj) => console.log(`\n=== ${tag} ===\n` + JSON.stringify(obj));
const cr = async (page) => (await readState(page)).credits;
const snap = async (page) => {
  const s = await readState(page);
  return {
    screen: s.screen, credits: s.credits, toasts: s.toasts,
    selected: s.selected, menu: s.menu,
    nodes: s.layout.nodes.map((n) => `${n.id}:${n.kind}@${n.x},${n.y}L${n.level}`),
    links: s.layout.links.map((l) => l.id),
    issues: s.issues.map((i) => `${i.severity}:${i.code}`),
  };
};
const toastNow = async (page) => (await readState(page)).toasts;

const { page, errors, close } = await openGame({
  seed: {
    core: 5, credits: 10000, raidsPlayed: 3,
    best: {
      porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3, star: 3,
      ring: 3, maze: 3, bump: 3, ecmp: 3, fronts: 3, fortress: 3, failopen: 3,
    },
  },
});

try {
  log('START', await snap(page));
  await clickButton(page, 'Edit network');
  await waitForScreen(page, 'editor');
  log('EDITOR START', await snap(page));

  // ---------------------------------------------------------- 1. economy
  const startCr = await cr(page);
  await placeBuilding(page, 'router', 24, 4);
  let s = await readState(page);
  const newId = s.layout.nodes[s.layout.nodes.length - 1].id;
  log('BUY ROUTER', { newId, credits: s.credits, delta: s.credits - startCr, toasts: s.toasts, selected: s.selected });

  // Sell through the real context menu, then undo.
  await rightClickNode(page, newId);
  await page.waitForTimeout(150);
  const menuText = await page.evaluate(() => document.querySelector('[role="menu"]')?.innerText ?? null);
  log('ROUTER MENU', { menuText, menu: (await readState(page)).menu });
  await page.getByRole('menuitem').filter({ hasText: /Sell/ }).first().click();
  await page.waitForTimeout(150);
  s = await readState(page);
  const afterSell = s.credits;
  log('SELL ROUTER', { credits: afterSell, delta: afterSell - (startCr - 30), toasts: s.toasts });

  let undoRows = [];
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(120);
    const st = await readState(page);
    undoRows.push({ i: i + 1, credits: st.credits, nodes: st.layout.nodes.length, last: st.layout.nodes.at(-1)?.id, toasts: st.toasts.slice(-1) });
  }
  log('SELL + UNDO x8', undoRows);

  // Put the router back if an undo of the purchase removed it, then test upgrade/sell/undo.
  // Find a router; starter router 11 is a good L1 test subject.
  await page.keyboard.press('Control+Shift+z');
  await page.waitForTimeout(120);
  log('AFTER REDO', await snap(page));

  // Ensure we are on a clean known state: undo/redo toggling above may have removed the new
  // router; work with starter router 11 regardless.
  await rightClickNode(page, 11);
  await page.waitForTimeout(120);
  const beforeUp = await cr(page);
  const upClicked = await page.getByRole('menuitem').filter({ hasText: /Upgrade to L2/ }).first().isVisible().catch(() => false);
  if (upClicked) await page.getByRole('menuitem').filter({ hasText: /Upgrade to L2/ }).first().click();
  await page.waitForTimeout(150);
  s = await readState(page);
  const lvl = s.layout.nodes.find((n) => n.id === 11)?.level;
  log('UPGRADE ROUTER 11 L2', { before: beforeUp, credits: s.credits, level: lvl, toasts: s.toasts });

  await rightClickNode(page, 11);
  await page.waitForTimeout(120);
  const sellText = await page.evaluate(() => document.querySelector('[role="menu"]')?.innerText ?? null);
  await page.getByRole('menuitem').filter({ hasText: /Sell/ }).first().click();
  await page.waitForTimeout(150);
  s = await readState(page);
  log('SELL L2 ROUTER', { credits: s.credits, hasNode: s.layout.nodes.some((n) => n.id === 11), menuText: sellText, toasts: s.toasts });

  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  s = await readState(page);
  log('UNDO SELL L2', { credits: s.credits, nodeLevel: s.layout.nodes.find((n) => n.id === 11)?.level, toasts: s.toasts });
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  s = await readState(page);
  log('UNDO UPGRADE', { credits: s.credits, nodeLevel: s.layout.nodes.find((n) => n.id === 11)?.level, toasts: s.toasts });
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  s = await readState(page);
  log('UNDO BUY ROUTER', { credits: s.credits, nodes: s.layout.nodes.length, toasts: s.toasts });
  await shot(page, 'breaker/01-economy-after-undos.png');

  // Undo-after-spending: low-credit subtest with an explicit state shortcut.
  await page.evaluate(() => { window.__pw.game.profile.credits = 50; window.__pw.game.changed(); });
  await rightClickNode(page, 10); // starter router, sell refund 15
  await page.waitForTimeout(120);
  await page.getByRole('menuitem').filter({ hasText: /Sell/ }).first().click();
  await page.waitForTimeout(150);
  const afterLowSell = await cr(page);
  await placeBuilding(page, 'firewall', 24, 8); // 60 credits, spends past the 15 refund
  await page.waitForTimeout(120);
  const beforeBlocked = await cr(page);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  s = await readState(page);
  log('UNDO AFTER SPENDING REFUND', {
    afterLowSell, creditsAfterSpend: beforeBlocked, creditsNow: s.credits,
    firewallStillThere: s.layout.nodes.some((n) => n.kind === 'firewall'),
    router10StillGone: !s.layout.nodes.some((n) => n.id === 10),
    toasts: s.toasts, issues: s.issues.map((i) => i.code),
  });
  await shot(page, 'breaker/02-undo-spent-refund.png');

  // ---------------------------------------------------------- 2. invalid states
  // Restore to a clean layout by reloading (state shortcut; storage kept).
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await clickButton(page, 'Edit network');
  await waitForScreen(page, 'editor');
  log('EDITOR RESET', await snap(page));

  // Delete every cable through the real UI: click each cable, press Delete.
  const pre = await readState(page);
  const byId = new Map(pre.layout.nodes.map((n) => [n.id, n]));
  const deleteRows = [];
  for (const l of pre.layout.links) {
    const a = byId.get(l.a); const b = byId.get(l.b);
    if (!a || !b) continue;
    const midX = (a.x + 1 + b.x + 1) / 2;
    const midY = (a.y + 1 + b.y + 1) / 2;
    await clickTile(page, midX, midY);
    const sel = (await readState(page)).selected;
    if (sel?.type === 'link' && sel.id === l.id) {
      await page.keyboard.press('Delete');
      await page.waitForTimeout(100);
    }
    deleteRows.push({ link: l.id, selected: sel, remaining: (await readState(page)).layout.links.length });
  }
  s = await readState(page);
  log('DELETE ALL CABLES', {
    rows: deleteRows, linksLeft: s.layout.links.length,
    issues: s.issues.map((i) => `${i.code}:${i.message}`),
    attackDisabled: await page.getByRole('button', { name: 'Test-attack your network' }).isDisabled(),
    toasts: s.toasts,
  });
  await shot(page, 'breaker/03-all-cables-deleted.png');

  // Ctrl+Z should restore them one at a time.
  for (let i = 0; i < pre.layout.links.length; i++) { await page.keyboard.press('Control+z'); await page.waitForTimeout(80); }
  s = await readState(page);
  log('UNDO ALL CABLE DELETES', { links: s.layout.links.length, issues: s.issues.map((i) => i.code), credits: s.credits });

  // Delete the NOC via right-click -> Delete.
  await rightClickNode(page, 1);
  await page.waitForTimeout(150);
  const nocMenu = await page.evaluate(() => document.querySelector('[role="menu"]')?.innerText ?? null);
  const nocBtn = page.getByRole('menuitem').filter({ hasText: /^Delete/ }).first();
  const nocCanDelete = await nocBtn.isVisible().catch(() => false);
  if (nocCanDelete) await nocBtn.click();
  await page.waitForTimeout(150);
  s = await readState(page);
  log('DELETE NOC', {
    nocMenu, deleted: !s.layout.nodes.some((n) => n.kind === 'noc'),
    credits: s.credits, issues: s.issues.map((i) => `${i.severity}:${i.code}:${i.message}`),
    attackDisabled: await page.getByRole('button', { name: 'Test-attack your network' }).isDisabled(),
    toasts: s.toasts,
  });
  await shot(page, 'breaker/04-noc-deleted.png');

  // Can the player recover the NOC from the palette? (Core 5, cap 1, count 0.)
  const nocPalette = page.locator('.palette button').filter({ hasText: /^NOC/ }).first();
  const nocPaletteDisabled = await nocPalette.isDisabled().catch(() => null);
  await selectBuild(page, 'noc');
  await page.evaluate(() => window.__pw.stage.fit());
  await page.waitForTimeout(150);
  await clickTile(page, 22, 22); // NOC is 4x4, centred where the old one stood
  await page.waitForTimeout(150);
  s = await readState(page);
  log('REBUILD NOC', { paletteDisabled: nocPaletteDisabled, nocCount: s.layout.nodes.filter((n) => n.kind === 'noc').length, credits: s.credits, issues: s.issues.map((i) => i.code), toasts: s.toasts });

  // Overlapping placement: router on top of the NOC. Expect refusal + explanation.
  const beforeOverlap = await snap(page);
  await placeBuilding(page, 'router', 20, 20);
  await page.waitForTimeout(150);
  s = await readState(page);
  log('OVERLAP PLACEMENT', { before: beforeOverlap.nodes, after: s.layout.nodes.map((n) => `${n.id}:${n.kind}`), credits: s.credits, toasts: s.toasts });

  // Out-of-bounds placement: router footprint would run past the 48-tile map edge.
  const nBefore = s.layout.nodes.length;
  await placeBuilding(page, 'router', 47, 47);
  await page.waitForTimeout(150);
  s = await readState(page);
  log('OUT-OF-BOUNDS PLACEMENT', { nodesBefore: nBefore, nodesAfter: s.layout.nodes.length, credits: s.credits, toasts: s.toasts });

  // Too-long cable: border 2 -> border 3 straight across the map.
  await press(page, 'Escape');
  await page.keyboard.press('l');
  await page.waitForTimeout(100);
  await clickNode(page, 2);
  await clickNode(page, 3);
  await page.waitForTimeout(200);
  s = await readState(page);
  log('TOO-LONG CABLE', { linkCount: s.layout.links.length, toasts: s.toasts, selected: s.selected });
  await press(page, 'Escape');

  // ---------------------------------------------------------- 3. rapid input
  await page.keyboard.press('Control+z'); // clear any accidental edit noise
  await page.waitForTimeout(100);

  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await clickButton(page, '1. Porch Light');
  await page.waitForTimeout(250);
  const startBtn = page.getByRole('button', { name: 'Start raid' }).first();
  let dblErr = null;
  try { await startBtn.dblclick({ delay: 30 }); } catch (e) { dblErr = String(e.message).slice(0, 200); }
  await page.waitForTimeout(400);
  s = await readState(page);
  log('DOUBLE-CLICK START RAID', {
    dblErr, screen: s.screen, phase: s.raid?.phase, tick: s.raid?.tick,
    armyLeft: s.raid?.armyLeft, dialogs: await page.locator('[role="dialog"]').count(), toasts: s.toasts,
  });
  await shot(page, 'breaker/05-double-start-raid.png');

  // Rapid Space / F while scouting then attacking.
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Space'); await page.keyboard.press('f'); }
  await page.waitForTimeout(80);
  s = await readState(page);
  log('SPAM SPACE/F IN SCOUT', { phase: s.raid?.phase, paused: s.raid?.paused, speed: s.raid?.speed });

  const startNow = page.getByRole('button', { name: /Start now/ }).first();
  let startNowErr = null;
  if (await startNow.count()) { try { await startNow.dblclick({ delay: 20 }); } catch (e) { startNowErr = String(e.message).slice(0, 200); } }
  await waitForRaid(page, 'attack').catch(() => {});
  log('DOUBLE-CLICK START NOW', { startNowErr, phase: (await readState(page)).raid?.phase, toasts: (await readState(page)).toasts });

  // Rapid border clicks: never let deploy go negative or throw.
  const attackState = await readState(page);
  const borders = attackState.raid.targets.filter((n) => n.kind === 'border').map((n) => n.id);
  const armyBefore = { ...attackState.raid.armyLeft };
  for (let i = 0; i < 60; i++) {
    await clickNode(page, borders[i % borders.length], { settle: 12 });
  }
  await page.waitForTimeout(1200);
  s = await readState(page);
  log('SPAM BORDERS', {
    borders, armyBefore, armyAfter: s.raid?.armyLeft,
    anyNegative: Object.values(s.raid?.armyLeft ?? {}).some((n) => n < 0),
    phase: s.raid?.phase, toasts: s.toasts,
  });
  await shot(page, 'breaker/06-border-spam.png');

  // End raid, then double-click Attack again.
  const endBtn = page.getByRole('button', { name: 'End raid' });
  if (await endBtn.count()) { await endBtn.click(); await waitForRaid(page, 'ended', 6000).catch(() => {}); }
  s = await readState(page);
  log('AFTER END RAID', { phase: s.raid?.phase, result: s.raid?.result, resultDialogs: await page.locator('[role="dialog"]#result-h, [role="dialog"]').count() });
  const again = page.getByRole('button', { name: 'Attack again' }).first();
  let againErr = null;
  if (await again.count()) { try { await again.dblclick({ delay: 20 }); } catch (e) { againErr = String(e.message).slice(0, 200); } }
  await page.waitForTimeout(500);
  s = await readState(page);
  log('DOUBLE-CLICK ATTACK AGAIN', {
    againErr, phase: s.raid?.phase, tick: s.raid?.tick, resultDialogs: await page.locator('[role="dialog"]').count(),
    dialogsText: await page.evaluate(() => [...document.querySelectorAll('[role="dialog"]')].map((d) => d.innerText.slice(0, 80))),
    toasts: s.toasts,
  });
  await shot(page, 'breaker/07-attack-again.png');

  log('FINAL', await snap(page));
  log('ERRORS', errorSummary(errors));
} catch (e) {
  console.log('\n!!! SCRIPT THREW !!!\n' + (e?.stack ?? e));
  console.log('ERRORS', errorSummary(errors));
  await shot(page, 'breaker/99-script-crash.png').catch(() => {});
} finally {
  await close();
}
