// verify-flow 02: B8 C2 C3 C6 C14 D4 D5 (+ B5 saturation timing probe).
// Shortcuts: seeded profiles via openGame({seed}); reading sim link state via __pw for the probe.
import { openGame, readState, clickButton, clickNode, waitForScreen, waitForRaid, shot, errorSummary } from '../../lib.mjs';

const log = (k, v) => console.log(k, JSON.stringify(v));
const txt = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/\s+/g, ' ').trim()), sel);
const allErrors = [];

// ---------- A. Overnight after 10 h away (B8, C3) ----------
{
  const H = 3600 * 1000;
  const g = await openGame({ seed: { raidsPlayed: 3, lastOvernightAt: Date.now() - 10 * H, credits: 400, best: { porch: 1 } } });
  const page = g.page;
  await page.waitForTimeout(800);
  log('OVERNIGHT_PANEL', await txt(page, '.overnight'));
  log('OVERNIGHT_ROWS', await txt(page, '.overnight .raid-row'));
  log('OVERNIGHT_DATA', await page.evaluate(() => window.__pw.game.profile.overnight.map((r) => ({ at: Math.round((Date.now() - r.at) / 60000) + 'min ago', attacker: r.attacker, tactic: r.tactic, stars: r.stars, outage: r.outageBp / 100, border: r.border ?? r.replay?.border ?? null, seed: r.seed ?? r.replay?.seed ?? null }))));
  log('HOME_STATUS', await txt(page, '.home-status'));
  await shot(page, 'verify-flow/10-overnight-home.png');
  const fixBtn = await page.evaluate(() => document.querySelector('.overnight .fix')?.textContent.trim() ?? null);
  log('FIX_BUTTON_LABEL', fixBtn);
  if (fixBtn) {
    await page.locator('.overnight .fix').click();
    await page.waitForTimeout(600);
    const st = await readState(page);
    log('FIX_BUTTON_RESULT', { screen: st.screen, raidCtx: st.raid?.ctx, selected: st.selected });
    if (st.raid) {
      await page.evaluate(() => window.__pw.game.seekReplay(window.__pw.game.raid.replay.totalTicks)); // shortcut: jump to end
      await page.waitForTimeout(600);
      log('OVERNIGHT_RESULT', await txt(page, '[role="dialog"][aria-labelledby="result-h"]'));
      await shot(page, 'verify-flow/11-overnight-result.png');
    }
  }
  allErrors.push(...g.errors);
  await g.close();
}

// ---------- B. Core 1 with 2 stars (C2, D4, C6 repeat label, storage full) ----------
{
  const g = await openGame({ seed: { credits: 120, best: { porch: 3 }, revenue: { pending: 9999, at: Date.now() - 6 * 3600 * 1000 } } });
  const page = g.page;
  await page.waitForTimeout(700);
  log('C1_PROGRESS', await txt(page, '.progress'));
  log('C1_STORAGE_NEXT', await txt(page, '.home-go p.next'));
  log('C1_REVENUE', (await readState(page)).revenue);
  await shot(page, 'verify-flow/12-core1-home-2stars.png');
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  log('C1_MAP_LEDE', await txt(page, '.map-head .lede'));
  log('C1_MAP_CH1', await page.evaluate(() => { const c = document.querySelector('.chapter'); return { meta: c?.querySelector('.chapter-meta')?.innerText, head: c?.querySelector('.chapter-head')?.innerText.replace(/\s+/g, ' '), cards: [...c.querySelectorAll('.net-card')].map((x) => x.innerText.replace(/\s+/g, ' ')) }; }));
  await shot(page, 'verify-flow/13-core1-map.png');
  allErrors.push(...g.errors);
  await g.close();
}

// ---------- C. Core 1 gate met, short of credits; then gate+credits at 1280x720 (D4, C2, C14) ----------
{
  const g = await openGame({ seed: { credits: 100, best: { porch: 3, doors: 2 } } });
  const page = g.page;
  await page.waitForTimeout(700);
  log('GATE_MET_HOME', await txt(page, '.progress'));
  await clickButton(page, 'The Map'); await waitForScreen(page, 'map');
  log('GATE_MET_MAP_CH1', await page.evaluate(() => document.querySelector('.chapter .chapter-head')?.innerText.replace(/\s+/g, ' ')));
  await shot(page, 'verify-flow/14-gate-met-map.png');
  allErrors.push(...g.errors);
  await g.close();
}
for (const [label, seed] of [['ready', { credits: 400, best: { porch: 3, doors: 2 } }], ['notready', { credits: 50, best: { porch: 1 } }]]) {
  const g = await openGame({ seed, viewport: { width: 1280, height: 720 } });
  const page = g.page;
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => {
    const b = [...document.querySelectorAll('.progress button')].find((x) => /Upgrade/.test(x.textContent));
    const r = b?.getBoundingClientRect();
    return { text: b?.textContent, disabled: b?.disabled, top: r?.top, bottom: r?.bottom, vh: innerHeight, docScroll: document.scrollingElement.scrollHeight };
  });
  log(`C14_${label}`, m);
  await shot(page, `verify-flow/15-1280x720-${label}.png`);
  allErrors.push(...g.errors);
  await g.close();
}

// ---------- D. Auto-Cable first use on the starter (D5) ----------
{
  const g = await openGame({ seed: { credits: 150 } });
  const page = g.page;
  await page.waitForTimeout(600);
  await clickButton(page, 'Edit network');
  await waitForScreen(page, 'editor');
  const before = (await readState(page)).layout.links.length;
  await clickButton(page, 'Auto-Cable');
  await page.waitForTimeout(250);
  const st = await readState(page);
  log('D5_AUTOCABLE', { linksBefore: before, linksAfter: st.layout.links.length, toasts: await txt(page, '.toasts .toast') });
  await shot(page, 'verify-flow/16-autocable.png');
  allErrors.push(...g.errors);
  await g.close();
}

// ---------- E. B5 probe: how long does ONE squad saturate the entry cable at 1x? ----------
{
  const g = await openGame({ seed: { credits: 150 } });
  const page = g.page;
  await clickButton(page, 'The Map'); await waitForScreen(page, 'map');
  await clickButton(page, '1. Porch Light'); await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
  await page.getByRole('button', { name: /Start now/ }).first().click(); await waitForRaid(page, 'attack');
  const st = await readState(page);
  const border = st.raid.targets.find((n) => n.kind === 'border').id;
  await clickNode(page, border);
  const trace = [];
  for (let i = 0; i < 60; i++) {
    trace.push(await page.evaluate(() => { const s = window.__pw.game.raid.sim; return `${s.tick}:${s.links.map((l, j) => l.saturated ? j : '').filter((x) => x !== '').join(',')}|${[...document.querySelectorAll('.toasts .toast')].length}`; }));
    await page.waitForTimeout(100);
  }
  log('B5_SAT_TRACE (tick:saturatedLinkIdx|toastCount)', trace);
  allErrors.push(...g.errors);
  await g.close();
}

console.log('ERRORS\n' + errorSummary(allErrors));
