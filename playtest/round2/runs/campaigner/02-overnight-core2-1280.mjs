// Round 2 — Campaigner: Overnight (B8/C3), Core 2 → 3 gate (C2/D4), and 1280×720 CTA (C14).
// Seeds are disclosed in the report; all screens reached through the real UI.
import { openGame, readState, clickButton, shot, waitForRaid } from '../../../lib.mjs';

const log = (...a) => console.log(...a);

const overnightInfo = (page) => page.evaluate(() => {
  const now = Date.now();
  const g = window.__pw.game;
  return {
    title: document.querySelector('.overnight h2')?.textContent?.trim() ?? null,
    full: document.querySelector('.overnight')?.innerText.replace(/\s+/g, ' ').trim() ?? null,
    repairLine: document.querySelector('.overnight .repaired')?.textContent?.trim() ?? null,
    rows: [...document.querySelectorAll('.overnight .raid-row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()),
    buttons: [...document.querySelectorAll('.overnight button')].map((b) => b.textContent.trim()),
    status: document.querySelector('.home-status')?.innerText.replace(/\s+/g, ' ').trim() ?? null,
    revenueChip: document.querySelector('.chip.revenue')?.textContent?.trim() ?? null,
    revenue: { pending: Math.floor(g.profile.revenue.pending), rate: g.incomeRate, storage: g.storage },
    raids: g.profile.overnight.map((r) => {
      const first = r.replay.inputs.find((i) => i.kind === 'deploy');
      const borders = r.replay.setup.layout.nodes.filter((n) => n.kind === 'border').map((n) => n.id);
      return {
        at: r.at, ageH: +((now - r.at) / 3600000).toFixed(2), tactic: r.tactic,
        stars: r.stars, outagePct: +(r.outageBp / 100).toFixed(1),
        firstBorder: first && 'border' in first ? first.border : null, borders,
      };
    }),
  };
});

async function overnightPart() {
  const now = Date.now();
  const a = await openGame({
    seed: {
      raidsPlayed: 3, lastOvernightAt: now - 10 * 3600 * 1000,
      credits: 400, revenue: { pending: 0, at: now - 10 * 3600 * 1000 },
    },
  });
  const page = a.page;
  await page.waitForTimeout(700);
  const home = await overnightInfo(page);
  log('OVERNIGHT_HOME', JSON.stringify(home));
  await shot(page, 'campaigner/20-overnight-home-r2.png');

  const watch = page.getByRole('button', { name: 'Watch the replay' });
  const watchVisible = await watch.isVisible().catch(() => false);
  log('OVERNNIGHT_BUTTONS', JSON.stringify({ watchVisible, fixVisible: await page.getByRole('button', { name: 'Fix my network' }).isVisible().catch(() => false) }));
  if (watchVisible) {
    await watch.click();
    await waitForRaid(page, 'any');
    const mid = await readState(page);
    log('OVERNIGHT_REPLAY_OPEN', JSON.stringify({ ctx: mid.raid?.ctx, phase: mid.raid?.phase, tick: mid.raid?.tick }));
    await page.evaluate(() => { const r = window.__pw.game.raid; if (r) { r.speed = 4; r.paused = false; } });
    await page.waitForTimeout(2500);
    await shot(page, 'campaigner/21-overnight-replay-r2.png');
    await page.evaluate(() => { const r = window.__pw.game.raid; window.__pw.game.seekReplay(r.replay.totalTicks); });
    await page.waitForTimeout(500);
    const res = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"][aria-labelledby="result-h"]');
      return {
        open: !!dlg,
        title: dlg?.querySelector('h2')?.textContent?.trim() ?? null,
        text: dlg?.innerText.replace(/\s+/g, ' ').trim() ?? null,
        buttons: [...(dlg?.querySelectorAll('button') ?? [])].map((b) => b.textContent.trim()),
        hasFix: [...(dlg?.querySelectorAll('button') ?? [])].some((b) => /Fix my network/.test(b.textContent)),
        nightNote: [...(dlg?.querySelectorAll('p.muted.small') ?? [])].map((p) => p.textContent.trim()).find((t) => /overnight/i.test(t)) ?? null,
      };
    });
    log('OVERNIGHT_RESULT', JSON.stringify(res));
    await shot(page, 'campaigner/22-overnight-result-r2.png');
  } else {
    log('OVERNIGHT_REPLAY_OPEN', 'Watch the replay not visible');
  }
  log('ERRORS_A', JSON.stringify(a.errors));
  await a.close();
}

async function core2Part() {
  const b = await openGame({ seed: { core: 2, credits: 1200, best: { porch: 3, doors: 3, watch: 3 } } });
  const page = b.page;
  await page.waitForTimeout(600);
  const home = await page.evaluate(() => {
    const btn = document.querySelector('.progress button');
    return {
      core: window.__pw.game.profile.core,
      upgradeLabel: btn?.textContent?.trim() ?? null,
      upgradeDisabled: btn?.disabled ?? null,
      lockNote: document.querySelector('.lock-note')?.textContent?.trim() ?? null,
      count: document.querySelector('.progress .count')?.textContent?.trim() ?? null,
    };
  });
  log('CORE2_HOME', JSON.stringify(home));
  await shot(page, 'campaigner/30-core2-home-r2.png');

  await clickButton(page, 'The Map');
  await page.waitForTimeout(500);
  const map = await page.evaluate(() => [...document.querySelectorAll('.chapter')].map((ch) => ({
    current: ch.classList.contains('current'),
    locked: ch.classList.contains('locked'),
    meta: ch.querySelector('.chapter-meta')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
  })));
  log('CORE2_MAP', JSON.stringify(map));
  await shot(page, 'campaigner/31-core2-map-r2.png');
  log('ERRORS_B', JSON.stringify(b.errors));
  await b.close();
}

async function narrowPart() {
  const c = await openGame({ seed: true, viewport: { width: 1280, height: 720 } });
  const page = c.page;
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => {
    const r = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { top: +b.top.toFixed(1), bottom: +b.bottom.toFixed(1), left: +b.left.toFixed(1), right: +b.right.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) };
    };
    const vh = window.innerHeight;
    const btn = document.querySelector('.progress button');
    const unlockH = document.querySelector('.unlocks-h');
    const list = document.querySelector('.unlocks');
    const left = document.querySelector('.home-core');
    return {
      viewport: { w: innerWidth, h: vh },
      upgradeBtn: r('.progress button'),
      upgradeBottomVisible: btn ? btn.getBoundingClientRect().bottom <= vh : null,
      upgradeInViewport: btn ? (() => { const b = btn.getBoundingClientRect(); return b.top >= 0 && b.bottom <= vh; })() : null,
      unlocksHeading: r('.unlocks-h'),
      unlocksList: r('.unlocks'),
      unlocksListBottomVisible: list ? list.getBoundingClientRect().bottom <= vh : null,
      homeCore: r('.home-core'),
      docScrollHeight: document.documentElement.scrollHeight,
      bodyScrollHeight: document.body.scrollHeight,
      pageScrollY: window.scrollY,
    };
  });
  log('NARROW_1280', JSON.stringify(m));
  await shot(page, 'campaigner/40-home-1280x720-r2.png');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(250);
  await shot(page, 'campaigner/41-home-1280-scrolled-r2.png');
  log('ERRORS_C', JSON.stringify(c.errors));
  await c.close();
}

const run = async () => {
  await overnightPart();
  await core2Part();
  await narrowPart();
};

run().catch((e) => { console.error('FATAL', e); process.exit(1); });
