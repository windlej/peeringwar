// Newcomer round 2 — settled star-row evidence for B4 + quick post-raid Map/Home exploratory pass.
import {
  openGame, readState, clickButton, press, waitForScreen, waitForRaid, clickNode,
  shot, errorSummary, saveReport,
} from '../../../lib.mjs';

const log = [];
const say = (...a) => { console.log(...a); log.push(a.join(' ')); };

const { page, errors, close } = await openGame({});
try {
  await page.evaluate(() => document.querySelector('.hero .actions button.btn.primary')?.click());
  await waitForScreen(page, 'home');
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await clickButton(page, '1. Porch Light');
  await page.locator('.modal.army').waitFor({ timeout: 5000 });
  const armyText = await page.locator('.modal.army').innerText();
  say('ARMY text:', armyText.replace(/\s+/g, ' ').trim());
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  for (let i = 0; i < 4; i++) await clickNode(page, 2, { settle: 0 });
  await press(page, 'f');
  await press(page, 'f');
  await page.waitForFunction(() => !!document.querySelector('[role="dialog"][aria-labelledby="result-h"]'), null, { timeout: 120000 });
  await page.waitForTimeout(1500); // let the star-pop animation finish
  const dom = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"][aria-labelledby="result-h"]');
    const stars = d?.querySelector('.result-head .stars');
    return {
      starAria: stars?.getAttribute('aria-label'),
      slots: [...(d?.querySelectorAll('.result-head .stars i') ?? [])].map((i) => ({ title: i.title, on: i.className.includes('on'), color: getComputedStyle(i).color, stroke: getComputedStyle(i).webkitTextStrokeColor })),
      text: d?.innerText.replace(/\s+/g, ' ').trim() ?? '',
    };
  });
  say('SETTLED star aria:', dom.starAria);
  say('SETTLED slots:', JSON.stringify(dom.slots));
  await page.locator('.result-head').screenshot({ path: 'playtest/round2/shots/newcomer/r2-22-star-head.png' });
  await shot(page, 'newcomer/r2-23-rush-result-settled.png');
  await clickButton(page, /Back to the Map|Back to the map/i);
  await waitForScreen(page, 'map');
  await shot(page, 'newcomer/r2-24-map-one-star.png');
  const mapText = await page.evaluate(() => document.querySelector('main')?.innerText.replace(/\s+/g, ' ').trim() ?? '');
  say('MAP text:', mapText.slice(0, 700));
  await clickButton(page, 'Back to your network');
  await waitForScreen(page, 'home');
  const homeTop = await page.evaluate(() => [...document.querySelectorAll('.topbar, .topbar *')].map((e) => e.childElementCount === 0 ? e.textContent.trim() : '').filter(Boolean).join(' | '));
  say('HOME topbar text:', homeTop);
  await shot(page, 'newcomer/r2-25-home-one-star.png');
} catch (e) {
  say('ERROR:', e?.message ?? String(e));
  await shot(page, 'newcomer/r2-99-error.png').catch(() => {});
} finally {
  say('CONSOLE:', errorSummary(errors));
  await saveReport('newcomer-stars-map.log', log.join('\n'));
  await close();
}
