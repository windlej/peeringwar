// BREAKER round 2 — evidence top-ups: backup contents, Help-over-Army screenshots.
import { openGame, readState, clickButton, waitForScreen, shot, errorSummary } from '../../../lib.mjs';

const SEED = {
  core: 5, credits: 10000, raidsPlayed: 3,
  best: {
    porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3, star: 3,
    ring: 3, maze: 3, bump: 3, ecmp: 3, fronts: 3, fortress: 3, failopen: 3,
  },
};
const log = (tag, obj) => console.log(`\n=== ${tag} ===\n` + JSON.stringify(obj));
const b = await openGame({ seed: SEED });
const browser = b.browser;
try {
  // Backup must contain the exact unreadable text.
  const p = b.page;
  await p.evaluate(() => localStorage.setItem('pw.profile.v1', '{bad'));
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  const backup = await p.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith('pw.profile.v1.corrupt-'));
    return { key: k ?? null, value: k ? localStorage.getItem(k) : null, main: localStorage.getItem('pw.profile.v1') };
  });
  log('C9 BACKUP CONTENTS', backup);
  await b.context.close();

  const g = await openGame({ seed: SEED, browser });
  const q = g.page;
  await clickButton(q, 'The Map');
  await waitForScreen(q, 'map');
  await clickButton(q, '1. Porch Light');
  await q.waitForTimeout(250);
  await q.keyboard.press('?');
  await q.waitForTimeout(300);
  log('HELP+ARMY OPEN', {
    helpOpen: (await readState(q)).helpOpen,
    dialogs: await q.locator('[role="dialog"]').count(),
    active: await q.evaluate(() => (document.activeElement?.innerText ?? '').trim().slice(0, 40)),
  });
  await shot(q, 'breaker/help-over-army-both-open.png');
  await q.keyboard.press('Escape');
  await q.waitForTimeout(300);
  await shot(q, 'breaker/help-over-army-after-esc.png');
  log('AFTER ESC (HELP ONLY)', {
    helpOpen: (await readState(q)).helpOpen,
    dialogs: await q.locator('[role="dialog"]').count(),
    active: await q.evaluate(() => (document.activeElement?.innerText ?? '').trim().slice(0, 40)),
  });
  log('ERRORS', errorSummary(g.errors));
  await g.close();
} finally { await browser.close(); }
