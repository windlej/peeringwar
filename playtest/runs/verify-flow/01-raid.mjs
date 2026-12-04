// verify-flow 01: B3 B4 B5 C4 C10 on Porch Light, real UI clicks.
// Shortcuts: seeded Core 1 profile (credits 150); raid.speed set via __pw only where noted.
import { openGame, readState, clickButton, clickNode, waitForScreen, waitForRaid, shot, reload, errorSummary } from '../../lib.mjs';

const log = (k, v) => console.log(k, JSON.stringify(v));
const toastsDom = (page) => page.evaluate(() => [...document.querySelectorAll('.toasts .toast')].map((t) => `${t.className.replace('toast ', '')}: ${t.textContent}`));

async function startPorch(page) {
  if ((await readState(page)).screen !== 'map') { await clickButton(page, 'The Map'); await waitForScreen(page, 'map'); }
  await clickButton(page, '1. Porch Light');
  await page.getByRole('dialog', { name: 'Army' }).waitFor({ timeout: 5000 }).catch(() => {});
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  await page.getByRole('button', { name: /Start now/ }).first().click();
  await waitForRaid(page, 'attack');
}
// Sample toasts every 100 ms for `ms`, recording every distinct toast seen with tone.
async function sample(page, ms) {
  const seen = new Map();
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    for (const t of await toastsDom(page)) if (!seen.has(t)) seen.set(t, Date.now() - t0);
    await page.waitForTimeout(100);
  }
  return [...seen].map(([t, at]) => `${at}ms ${t}`);
}

const { page, errors, close } = await openGame({ seed: { credits: 150 } });

// ---------- A. paced: one squad, watch 4 s of toasts (B5 brief saturation, C4) ----------
await startPorch(page);
let st = await readState(page);
const border = st.raid.targets.find((n) => n.kind === 'border').id;
log('ARMY', st.raid.armyLeft);
await clickNode(page, border);
const paced = await sample(page, 4000);
log('PACED_ONE_SQUAD_TOASTS', paced);
await shot(page, 'verify-flow/01-paced-one-squad.png');

// ---------- B. rush: 3 more squads quickly (B5 sustained jam) ----------
for (let i = 0; i < 3; i++) await clickNode(page, border, { settle: 60 });
const rush = await sample(page, 5000);
log('RUSH_TOASTS', rush);
await shot(page, 'verify-flow/02-rush-jam.png');
st = await readState(page);
log('AFTER_RUSH', { tick: st.raid.tick, armyLeft: st.raid.armyLeft, stars: st.raid.stars, outage: st.raid.outagePct, toastsState: st.toasts });
log('HUD_STARS', await page.evaluate(() => [...document.querySelectorAll('.stars')].map((s) => ({ aria: s.getAttribute('aria-label'), slots: [...s.querySelectorAll('i')].map((i) => `${i.title}:${i.className || 'off'}`) }))));

// Let it run out (speed up to 4x via __pw — disclosed)
await page.evaluate(() => { const r = window.__pw.game.raid; r.speed = 4; r.paused = false; });
const more = [];
for (let i = 0; i < 120; i++) {
  st = await readState(page);
  if (!st.raid || st.raid.phase === 'ended' || st.resultOpen) break;
  for (const t of await toastsDom(page)) if (!more.includes(t)) more.push(t);
  await page.waitForTimeout(500);
}
log('LATER_TOASTS', more);
await page.waitForTimeout(1200);
await shot(page, 'verify-flow/03-result.png');
st = await readState(page);
log('RESULT_STATE', { result: st.raid?.result, reward: st.raid?.reward, resultOpen: st.resultOpen });
log('RESULT_DOM', await page.evaluate(() => {
  const d = document.querySelector('[role="dialog"][aria-labelledby="result-h"]');
  const vis = (el) => !!el && el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
  return {
    text: d?.innerText.replace(/\s+/g, ' ').trim(),
    stars: [...(d?.querySelectorAll('.stars') ?? [])].map((s) => ({ aria: s.getAttribute('aria-label'), cls: s.className, slots: [...s.querySelectorAll('i')].map((i) => `${i.title}:${i.className || 'off'}`) })),
    resultButtons: [...(d?.querySelectorAll('button') ?? [])].map((b) => b.textContent.trim()),
    focused: document.activeElement?.textContent?.trim().slice(0, 40),
    allVisibleButtons: [...document.querySelectorAll('button')].filter((b) => vis(b)).map((b) => `${b.textContent.trim().slice(0, 30)}${b.disabled ? ' [disabled]' : ''}`),
    payoutEl: (() => { const e = d?.querySelector('.payout, .reward'); return e ? { cls: e.className, text: e.textContent.trim(), fontSize: getComputedStyle(e).fontSize } : null; })(),
    trayVisible: [...document.querySelectorAll('.payloads, .tray, .payload-tray')].map((e) => ({ cls: e.className, vis: vis(e) })),
  };
}));
await page.keyboard.press('Space'); await page.waitForTimeout(200);
log('AFTER_SPACE_ON_RESULT', { resultOpen: (await readState(page)).resultOpen, screen: (await readState(page)).screen });
// Leave via the result's exit
await page.locator('[role="dialog"][aria-labelledby="result-h"]').getByRole('button', { name: /Back to the Map/ }).click();
await waitForScreen(page, 'map');

// ---------- C. B3: Back to the Map mid-attack ----------
await startPorch(page);
await clickNode(page, border);
await page.waitForTimeout(600);
await clickButton(page, 'Back to the Map');
await page.waitForTimeout(300);
const conf = await page.evaluate(() => { const d = document.querySelector('[role="alertdialog"]'); return d ? { text: d.innerText.replace(/\s+/g, ' '), focused: document.activeElement?.textContent?.trim() } : null; });
log('B3_CONFIRM', { conf, screen: (await readState(page)).screen, phase: (await readState(page)).raid?.phase });
await shot(page, 'verify-flow/04-abandon-confirm.png');
await clickButton(page, 'Keep raiding');
st = await readState(page);
log('B3_KEEP', { screen: st.screen, phase: st.raid?.phase, paused: st.raid?.paused });
await clickButton(page, 'Back to the Map');
await clickButton(page, 'Abandon raid');
await page.waitForTimeout(800);
st = await readState(page);
log('B3_ABANDON', { screen: st.screen, phase: st.raid?.phase, result: st.raid?.result, resultOpen: st.resultOpen, title: await page.evaluate(() => document.querySelector('#result-h')?.textContent) });
await shot(page, 'verify-flow/05-abandon-result.png');
await page.locator('[role="dialog"][aria-labelledby="result-h"]').getByRole('button', { name: /Back to the Map/ }).click();
await waitForScreen(page, 'map');

// ---------- D. B3: reload mid-attack ----------
await startPorch(page);
await clickNode(page, border);
await page.waitForTimeout(500);
await reload(page);
await page.waitForTimeout(600);
st = await readState(page);
log('B3_RELOAD', { screen: st.screen, raid: !!st.raid, toasts: await toastsDom(page), marker: await page.evaluate(() => localStorage.getItem('pw.raidInProgress')) });
await shot(page, 'verify-flow/06-reload-abandoned.png');
await reload(page);
log('B3_RELOAD_AGAIN', { toasts: await toastsDom(page) });

console.log('ERRORS\n' + errorSummary(errors));
await close();
