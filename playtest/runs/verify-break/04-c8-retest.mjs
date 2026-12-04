// VERIFY-BREAK 04 — C8 retest: out-of-lot refusal toast and selling the only NOC (menu + Delete key).
import { openGame, readState, clickButton, waitForScreen, shot, errorSummary, selectBuild, clickTile, clickNode, rightClickNode } from '../../lib.mjs';

const { page, errors, close } = await openGame({ seed: { core: 5, credits: 10000, raidsPlayed: 3, best: { porch: 3 } } });
const toasts = () => page.evaluate(() => window.__pw.game.toasts.map((t) => t.text));
const log = (t, o) => console.log(`\n=== ${t} ===\n` + JSON.stringify(o));
try {
  await clickButton(page, 'Edit network'); await waitForScreen(page, 'editor');
  await selectBuild(page, 'router');
  const tool0 = await page.evaluate(() => JSON.stringify(window.__pw.game.ed.tool));
  await clickTile(page, 48.6, 30); await page.waitForTimeout(250);
  log('C8 out of lot', { tool0, toolAfter: await page.evaluate(() => JSON.stringify(window.__pw.game.ed.tool)), toasts: await toasts(), nodes: (await readState(page)).layout.nodes.length, hover: await page.evaluate(() => window.__pw.game.ed.hoverTile) });
  await shot(page, 'verify-break/c8-out-of-lot.png');

  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  await page.evaluate(() => document.activeElement?.blur());
  await rightClickNode(page, 1); await page.waitForTimeout(300);
  const menu = await page.evaluate(() => ({ ed: window.__pw.game.ed.menu, dom: document.querySelector('[role="menu"]')?.innerText.replace(/\s+/g, ' ') ?? null, tool: JSON.stringify(window.__pw.game.ed.tool) }));
  log('C8 NOC context menu', menu);
  await shot(page, 'verify-break/c8-noc-menu.png');
  const del = page.locator('[role="menu"] [role="menuitem"]').filter({ hasText: /Delete|Sell/ }).first();
  if (await del.count()) await del.click();
  else { await clickNode(page, 1); await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Delete'); }
  await page.waitForTimeout(300);
  const pending = await page.evaluate(() => ({ pendingSell: window.__pw.game.pendingSell, noc: window.__pw.game.ed.layout.nodes.some((n) => n.kind === 'noc'), ui: [...document.querySelectorAll('[role="alertdialog"], [role="dialog"], .sell-confirm, [class*="confirm"]')].map((e) => e.innerText.replace(/\s+/g, ' ').slice(0, 160)) }));
  log('C8 sell-NOC confirm shown', pending);
  await shot(page, 'verify-break/c8-noc-confirm.png');
  const yes = page.getByRole('button', { name: /Sell anyway|Delete anyway|Yes|Confirm/ }).first();
  if (await yes.count()) {
    await yes.click(); await page.waitForTimeout(300);
    const s = await readState(page);
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
    log('C8 confirmed + undo', { nocAfterConfirm: s.layout.nodes.some((n) => n.kind === 'noc'), toasts: s.toasts, nocAfterUndo: (await readState(page)).layout.nodes.some((n) => n.kind === 'noc') });
  }
} catch (e) { log('ERROR', String(e.stack ?? e).slice(0, 500)); await shot(page, 'verify-break/c8-error.png'); }
console.log('\n' + errorSummary(errors));
await close();
