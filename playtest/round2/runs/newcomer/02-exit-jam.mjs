// Newcomer round 2 — B5 rush/jam, B4 star slot, B3 raid exit + reload abandonment.
// Deliberately deploys a 4-squad burst at 1x so the round-1 jam repro is recreated.
import {
  openGame, readState, clickButton, press, waitForScreen, waitForRaid, clickNode,
  shot, errorSummary, reload, saveReport,
} from '../../../lib.mjs';

const log = [];
const say = (...a) => { console.log(...a); log.push(a.join(' ')); };
const resultOpen = (page) => page.waitForFunction(
  () => !!document.querySelector('[role="dialog"][aria-labelledby="result-h"]'),
  null, { timeout: 120000 },
);
const dialogText = (page, sel = '[role="dialog"]') => page.evaluate((s) => {
  const d = document.querySelector(s);
  return d?.innerText.replace(/\s+/g, ' ').trim() ?? '(none)';
}, sel);

const { page, errors, close } = await openGame({});
try {
  await page.evaluate(() => document.querySelector('.hero .actions button.btn.primary')?.click());
  await waitForScreen(page, 'home');

  async function openPorch() {
    if ((await readState(page)).screen !== 'map') {
      await clickButton(page, 'The Map');
      await waitForScreen(page, 'map');
    }
    await clickButton(page, '1. Porch Light');
    await page.locator('.modal.army').waitFor({ timeout: 5000 });
    await clickButton(page, 'Start raid');
    await waitForRaid(page, 'scout');
    await clickButton(page, 'Start now');
    await waitForRaid(page, 'attack');
  }

  // ---------------------------------------------------------------- B5 rush at 1x
  await openPorch();
  say('RUSH speed at deploy:', (await readState(page)).raid.speed);
  for (let i = 0; i < 4; i++) await clickNode(page, 2, { settle: 0 });
  const rushShots = [];
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(500);
    const s = await readState(page);
    rushShots.push(s.toasts.slice());
    if (i === 0) await shot(page, 'newcomer/r2-15-rush-1x.png');
  }
  say('RUSH toast timeline:', JSON.stringify(rushShots));
  await press(page, 'f');
  await press(page, 'f'); // 4x to finish quickly
  await page.waitForTimeout(2500);
  say('RUSH toasts after speed-up:', JSON.stringify((await readState(page)).toasts));
  await shot(page, 'newcomer/r2-16-rush-mid.png');
  await resultOpen(page);
  const rush = await readState(page);
  const rushDom = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"][aria-labelledby="result-h"]');
    return {
      text: d?.innerText ?? '',
      starSlots: [...(d?.querySelectorAll('.stars i') ?? [])].map((i) => ({ title: i.title, on: i.className.includes('on') })),
      hudSev: [...document.querySelectorAll('.sev span')].map((s) => ({ text: s.textContent.trim(), on: s.className.includes('on') })),
      buttons: [...(d?.querySelectorAll('button') ?? [])].map((b) => b.textContent.trim()),
    };
  });
  say('RUSH result:', JSON.stringify(rush.raid.result));
  say('RUSH star slots:', JSON.stringify(rushDom.starSlots));
  say('RUSH HUD chips:', JSON.stringify(rushDom.hudSev));
  say('RUSH postmortem names overlap/entry:', /overlap|jammed|entry cable/i.test(rushDom.text));
  say('RUSH postmortem:', rushDom.text.replace(/\s+/g, ' ').slice(0, 900));
  await shot(page, 'newcomer/r2-17-rush-result.png');
  await clickButton(page, /Back to the Map|Back to the map/i);
  await waitForScreen(page, 'map');

  // ---------------------------------------------------------------- B3: Back to the Map mid-attack
  await openPorch();
  await page.waitForTimeout(1200);
  await clickButton(page, 'Back to the Map');
  const confirmOpen = await page.evaluate(() => !!document.querySelector('[role="alertdialog"]'));
  const confirmText = await dialogText(page, '[role="alertdialog"]');
  say('B3 confirm open:', confirmOpen, 'text:', confirmText);
  await shot(page, 'newcomer/r2-18-abandon-confirm.png');
  // Cancel first: raid must still be live.
  await clickButton(page, 'Keep raiding');
  const afterCancel = await readState(page);
  say('B3 after Keep raiding: screen', afterCancel.screen, 'phase', afterCancel.raid?.phase, 'confirmOpen',
    await page.evaluate(() => !!document.querySelector('[role="alertdialog"]')));
  await page.waitForTimeout(600);
  // Now confirm abandon.
  await clickButton(page, 'Back to the Map');
  await page.getByRole('alertdialog').waitFor({ timeout: 5000 });
  await clickButton(page, 'Abandon raid');
  await resultOpen(page);
  const aband = await readState(page);
  const abandDom = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"][aria-labelledby="result-h"]');
    return { text: d?.innerText.replace(/\s+/g, ' ').trim() ?? '', buttons: [...(d?.querySelectorAll('button') ?? [])].map((b) => b.textContent.trim()) };
  });
  say('B3 abandoned result:', JSON.stringify(aband.raid.result), 'buttons:', JSON.stringify(abandDom.buttons));
  say('B3 result text:', abandDom.text.slice(0, 500));
  await shot(page, 'newcomer/r2-19-abandon-result.png');
  await clickButton(page, /Back to the Map|Back to the map/i);
  await waitForScreen(page, 'map');

  // ---------------------------------------------------------------- B3: reload mid-raid
  await openPorch();
  await page.waitForTimeout(1200);
  await clickNode(page, 2, { settle: 100 });
  await page.waitForTimeout(500);
  const beforeReload = await readState(page);
  say('B3 pre-reload raid phase:', beforeReload.raid?.phase, 'tick:', beforeReload.raid?.tick);
  await reload(page);
  const afterReload = await readState(page);
  say('B3 after reload screen:', afterReload.screen, 'toasts:', JSON.stringify(afterReload.toasts), 'best:', JSON.stringify(afterReload.best));
  await shot(page, 'newcomer/r2-20-reload-abandoned.png');
  await page.waitForTimeout(1500);
  await reload(page);
  const afterReload2 = await readState(page);
  say('B3 second reload toasts:', JSON.stringify(afterReload2.toasts));
  await shot(page, 'newcomer/r2-21-reload-again.png');
} catch (e) {
  say('ERROR:', e?.message ?? String(e));
  await shot(page, 'newcomer/r2-99-error.png').catch(() => {});
} finally {
  say('CONSOLE:', errorSummary(errors));
  await saveReport('newcomer-exit-jam.log', log.join('\n'));
  await close();
}
