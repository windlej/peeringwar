// Newcomer round 2 — landing, home, help, map, army builder, scout, rush raid, paced raid.
// Verifies: D3 (landing CTAs/fade), C5 (help economy section), B5 (jam feedback),
// B4 (star slots), C4 (toast naming/dedupe), plus twist legibility in the first raid.
import {
  openGame, readState, clickButton, press, waitForScreen, waitForRaid, clickNode,
  shot, errorSummary, saveReport,
} from '../../../lib.mjs';

const log = [];
const say = (...a) => { console.log(...a); log.push(a.join(' ')); };
const resultOpen = (page) => page.waitForFunction(
  () => !!document.querySelector('[role="dialog"][aria-labelledby="result-h"]'),
  null, { timeout: 90000 },
);

const { page, errors, close } = await openGame({});
try {
  // ---------------------------------------------------------------- landing (D3)
  const landing = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('button')].map((b) => ({ text: b.textContent.trim().replace(/\s+/g, ' '), cls: b.className, where: b.closest('section')?.getAttribute('aria-labelledby') ?? b.closest('footer') ? 'footer-or-hero' : '' }));
    const hero = document.querySelector('.hero');
    const plays = buttons.filter((b) => /^play/i.test(b.text));
    return {
      plays,
      heroPrimary: [...document.querySelectorAll('.hero button.btn.primary')].map((b) => b.textContent.trim()),
      heroSecondary: [...document.querySelectorAll('.hero button.btn.secondary')].map((b) => b.textContent.trim()),
      register: document.querySelector('.landing')?.dataset.register,
      ground: getComputedStyle(document.querySelector('.landing')).getPropertyValue('--ground').trim(),
    };
  });
  say('LANDING plays:', JSON.stringify(landing.plays));
  say('LANDING hero primary:', JSON.stringify(landing.heroPrimary), 'secondary:', JSON.stringify(landing.heroSecondary));
  say('LANDING register/ground:', landing.register, landing.ground);
  await shot(page, 'newcomer/r2-01-landing-top.png');

  // Scroll to the Play section and log section to sample the fade (D3 claimed shorter).
  await page.evaluate(() => document.querySelector('#play-h')?.closest('section')?.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(500);
  const playReg = await page.evaluate(() => ({
    register: document.querySelector('.landing')?.dataset.register,
    ground: getComputedStyle(document.querySelector('.landing')).getPropertyValue('--ground').trim(),
    top: document.querySelector('#play-h')?.closest('section')?.getBoundingClientRect().top,
  }));
  say('PLAY section register/ground:', JSON.stringify(playReg));
  await shot(page, 'newcomer/r2-02-landing-play-section.png');

  await page.evaluate(() => document.querySelector('#log')?.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(500);
  const logReg = await page.evaluate(() => ({
    register: document.querySelector('.landing')?.dataset.register,
    ground: getComputedStyle(document.querySelector('.landing')).getPropertyValue('--ground').trim(),
  }));
  say('LOG section register/ground:', JSON.stringify(logReg));
  await shot(page, 'newcomer/r2-03-landing-log-section.png');

  // Play through the hero's filled CTA.
  await page.evaluate(() => document.querySelector('.hero .actions button.btn.primary')?.click());
  await waitForScreen(page, 'home');
  await shot(page, 'newcomer/r2-04-home.png');

  // ---------------------------------------------------------------- help (C5)
  await clickButton(page, 'Help and controls');
  await page.getByRole('dialog', { name: /Keep your lights on/ }).waitFor({ timeout: 5000 });
  const help = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"][aria-labelledby="help-h"]');
    return { text: d?.innerText ?? '', headings: [...(d?.querySelectorAll('h3,h4') ?? [])].map((h) => h.textContent.trim()) };
  });
  say('HELP headings:', JSON.stringify(help.headings));
  for (const topic of ['Credits', 'Revenue', 'storage', 'Overnight', 'Replays', 'Weak cables']) {
    say(`HELP contains ${topic}:`, help.text.includes(topic));
  }
  await shot(page, 'newcomer/r2-05-help.png');
  await clickButton(page, 'Got it');

  // ---------------------------------------------------------------- map -> army (twist legibility)
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await shot(page, 'newcomer/r2-06-map.png');

  await clickButton(page, '1. Porch Light');
  await page.locator('.modal.army').waitFor({ timeout: 5000 });
  const army = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    return {
      text: d?.innerText ?? '',
      rows: [...(d?.querySelectorAll('.army-row') ?? [])].map((r) => r.innerText.replace(/\s+/g, ' ').trim()),
    };
  });
  say('ARMY dialog rows:', JSON.stringify(army.rows));
  say('ARMY has Known opening:', army.text.includes('Known opening'));
  await shot(page, 'newcomer/r2-07-army-builder.png');

  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  const scout0 = await readState(page);
  say('SCOUT borders:', JSON.stringify(scout0.raid.targets.filter((n) => n.kind === 'border')));
  await shot(page, 'newcomer/r2-08-scout.png');
  await clickNode(page, 2, { settle: 300 });
  const legend = await page.evaluate(() => document.querySelector('.scout-legend')?.innerText.replace(/\s+/g, ' ').trim() ?? '(none)');
  say('SCOUT legend:', legend);
  await shot(page, 'newcomer/r2-09-scout-preview.png');

  // ---------------------------------------------------------------- rush run (B5 / B4 / C4)
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  await press(page, 'f'); // 2x
  await press(page, 'f'); // 4x
  const rushSpeed = (await readState(page)).raid.speed;
  for (let i = 0; i < 4; i++) await clickNode(page, 2, { settle: 60 });
  await page.waitForTimeout(900);
  const rushMid = await readState(page);
  say('RUSH speed:', rushSpeed, 'toasts@0.9s:', JSON.stringify(rushMid.toasts));
  await shot(page, 'newcomer/r2-10-rush-mid.png');
  await page.waitForTimeout(1200);
  const rushLater = await readState(page);
  say('RUSH toasts@2.1s:', JSON.stringify(rushLater.toasts));

  await resultOpen(page);
  const rush = await readState(page);
  const rushDom = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"][aria-labelledby="result-h"]');
    return {
      text: d?.innerText ?? '',
      starSlots: [...(d?.querySelectorAll('.stars i') ?? [])].map((i) => ({ title: i.title, on: i.className.includes('on') })),
      hudSev: [...document.querySelectorAll('.sev span')].map((s) => ({ text: s.textContent.trim(), on: s.className.includes('on') })),
    };
  });
  say('RUSH result:', JSON.stringify(rush.raid.result), 'best:', JSON.stringify(rush.best), 'credits:', rush.credits);
  say('RUSH star slots:', JSON.stringify(rushDom.starSlots));
  say('RUSH HUD chips:', JSON.stringify(rushDom.hudSev));
  say('RUSH postmortem has jam/overlap:', /overlap|jam|entry cable/i.test(rushDom.text));
  say('RUSH postmortem:', rushDom.text.replace(/\s+/g, ' ').slice(0, 900));
  await shot(page, 'newcomer/r2-11-rush-result.png');
  const resultExit = await page.evaluate(() => [...document.querySelectorAll('[role="dialog"][aria-labelledby="result-h"] button')].map((b) => b.textContent.trim()));
  say('RUSH result buttons:', JSON.stringify(resultExit));
  await clickButton(page, /Back to the Map|Back to the map/i);

  // ---------------------------------------------------------------- paced run (B5 paced / C4 dedupe)
  await waitForScreen(page, 'map');
  await clickButton(page, '1. Porch Light');
  await page.locator('.modal.army').waitFor({ timeout: 5000 });
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  await press(page, 'f'); // 2x, same as round 1
  const pacedToasts = [];
  for (let i = 0; i < 4; i++) {
    await clickNode(page, 2, { settle: 100 });
    await page.waitForTimeout(1100);
    pacedToasts.push((await readState(page)).toasts.slice());
  }
  say('PACED toast snapshots:', JSON.stringify(pacedToasts));
  await shot(page, 'newcomer/r2-12-paced-mid.png');
  await resultOpen(page);
  const paced = await readState(page);
  const pacedDom = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"][aria-labelledby="result-h"]');
    return {
      text: d?.innerText ?? '',
      starSlots: [...(d?.querySelectorAll('.stars i') ?? [])].map((i) => ({ title: i.title, on: i.className.includes('on') })),
    };
  });
  say('PACED result:', JSON.stringify(paced.raid.result), 'best:', JSON.stringify(paced.best), 'credits:', paced.credits);
  say('PACED star slots:', JSON.stringify(pacedDom.starSlots));
  say('PACED postmortem:', pacedDom.text.replace(/\s+/g, ' ').slice(0, 900));
  say('PACED toast mentions jam:', JSON.stringify(pacedToasts), /jam/i.test(JSON.stringify(pacedToasts)));
  await shot(page, 'newcomer/r2-13-paced-result.png');

  await clickButton(page, /Back to the Map|Back to the map/i);
  await waitForScreen(page, 'map');
  await shot(page, 'newcomer/r2-14-map-after.png');
} catch (e) {
  say('ERROR:', e?.message ?? String(e));
  await shot(page, 'newcomer/r2-99-error.png').catch(() => {});
} finally {
  say('CONSOLE:', errorSummary(errors));
  await saveReport('newcomer-journey.log', log.join('\n'));
  await close();
}
