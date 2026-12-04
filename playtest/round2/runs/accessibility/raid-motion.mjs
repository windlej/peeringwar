// Round-2 accessibility follow-up: a complete keyboard-only Porch Light raid to a result,
// and a clean canvas-only reduced-motion pixel diff (DOM overlays hidden).
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import {
  openGame, readState, shot, waitForScreen, waitForRaid, startCampaignRaid, errorSummary,
} from '../../../lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};

const active = (page) => page.evaluate(() => {
  const a = document.activeElement;
  return { tag: a?.tagName, text: (a?.getAttribute?.('aria-label') || a?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90), inDialog: !!a?.closest?.('[role="dialog"],[role="alertdialog"]') };
});

async function tabUntil(page, re, max = 30) {
  const steps = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(45);
    const a = await active(page);
    steps.push(a);
    if (re.test(a.text)) return { found: a, presses: i + 1, steps };
  }
  return { found: null, presses: max, steps };
}

// ---------- A: full keyboard-only Porch Light run ----------
{
  const g = await openGame({ seed: true, viewport: { width: 1440, height: 900 } });
  try {
    await waitForScreen(g.page, 'home');
    out.keyboardHomeFocus = await active(g.page);
    const map = await tabUntil(g.page, /^The Map$/);
    await g.page.keyboard.press('Enter');
    await waitForScreen(g.page, 'map');
    out.keyboardMapFocus = await active(g.page);
    const card = await tabUntil(g.page, /1\. Porch Light/);
    await g.page.keyboard.press('Enter');
    await sleep(200);
    out.keyboardArmyFocus = await active(g.page);
    const start = await tabUntil(g.page, /^Start raid$/);
    out.keyboardArmyToStart = start.presses;
    await g.page.keyboard.press('Enter');
    await waitForRaid(g.page, 'scout');
    out.keyboardScoutFocus = await active(g.page);
    await g.page.keyboard.press('Enter'); // global raid Enter: start early
    await waitForRaid(g.page, 'attack');
    out.keyboardAttackFocus = await active(g.page);
    await g.page.keyboard.press('f');
    await g.page.keyboard.press('f'); // 4x
    await sleep(150);
    out.keyboardSpeed = (await readState(g.page)).raid.speed;
    const border = await tabUntil(g.page, /Border Router/);
    out.keyboardBorder = border.found;

    const stars = [];
    for (let i = 0; i < 6; i++) {
      const s = await readState(g.page);
      if (!s.raid || s.raid.phase === 'ended') break;
      if (s.raid.armyLeft.ping <= 0) break;
      await g.page.keyboard.press('Enter');
      await sleep(650);
      const a = await readState(g.page);
      stars.push({ n: i + 1, left: a.raid?.armyLeft.ping, stars: a.raid?.stars, phase: a.raid?.phase, focus: (await active(g.page)).text });
    }
    out.keyboardDeploys = stars;
    let ended = null;
    for (let i = 0; i < 45; i++) {
      ended = await readState(g.page);
      if (ended.raid?.phase === 'ended') break;
      await sleep(1000);
    }
    out.keyboardResult = {
      phase: ended.raid?.phase,
      stars: ended.raid?.result?.stars,
      outage: ended.raid?.result?.outagePct,
      endReason: ended.raid?.result?.endReason,
      focus: await active(g.page),
      resultOpen: ended.resultOpen,
    };
    const yaml = await g.page.locator('body').ariaSnapshot();
    await writeFile(path.join(HERE, 'aria-result-keyboard-final.yml'), yaml + '\n');
    out.keyboardResult.ariaTitle = /heading "(Total blackout|Major outage|Outage caused|The lights stayed on)"/.test(yaml);
    await shot(g.page, 'accessibility/r2-result-keyboard-3star.png');

    // From the result heading to "Back to the Map" with Tab/Enter only.
    const back = await tabUntil(g.page, /^Back to the Map$/);
    out.keyboardResult.toBack = back.presses;
    out.keyboardResult.tabPath = back.steps.map((s) => s.text);
    await g.page.keyboard.press('Enter');
    await sleep(500);
    out.keyboardFinal = { screen: (await readState(g.page)).screen, focus: await active(g.page) };
    out.keyboardErrors = errorSummary(g.errors);
  } finally { await g.close(); }
}

// ---------- B: clean reduced-motion canvas diff ----------
out.motionClean = {};
for (const mode of ['reduce', 'no-preference']) {
  const g = await openGame({ seed: true, reducedMotion: mode });
  try {
    await startCampaignRaid(g.page, '1. Porch Light');
    await g.page.getByRole('button', { name: /Start now/ }).click();
    await waitForRaid(g.page, 'attack');
    await g.page.getByRole('button', { name: /^Pause/ }).click();
    await sleep(400);
    await g.page.evaluate(() => {
      document.querySelectorAll('.topbar, .hud, .toasts').forEach((e) => { e.style.visibility = 'hidden'; });
    });
    const bufs = [];
    const hashes = [];
    for (let i = 0; i < 3; i++) {
      const b = await g.page.locator('.stage canvas').screenshot();
      bufs.push(b);
      hashes.push(createHash('sha256').update(b).digest('hex').slice(0, 16));
      await sleep(1000);
    }
    let diffBytes = null;
    if (bufs[0].length === bufs[1].length) {
      let n = 0;
      for (let i = 0; i < bufs[0].length; i++) if (bufs[0][i] !== bufs[1][i]) n++;
      diffBytes = n;
    }
    const diff2 = bufs[1].length === bufs[2].length
      ? bufs[1].reduce((n, v, i) => n + (v !== bufs[2][i] ? 1 : 0), 0)
      : null;
    out.motionClean[mode] = {
      paused: (await readState(g.page)).raid?.paused,
      hashes, identical01: bufs[0].equals(bufs[1]), identical12: bufs[1].equals(bufs[2]),
      diffBytes01: diffBytes, diffBytes12: diff2, sizes: bufs.map((b) => b.length),
      errors: errorSummary(g.errors),
    };
    const st = await readState(g.page);
    out.motionClean[mode].state = { phase: st.raid?.phase, tick: st.raid?.tick };
  } finally { await g.close(); }
}

await writeFile(path.join(HERE, 'raid-motion.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
