// BREAKER 03 — targeted verification: real corrupt storage (no seed), Escape behaviour,
// phone-width clicks, impossible seeds, context menu, Attack again.
import { openGame, readState, clickButton, clickNode, rightClickNode, waitForScreen, waitForRaid, shot, errorSummary } from '../../lib.mjs';

const log = (tag, obj) => console.log(`\n=== ${tag} ===\n` + JSON.stringify(obj));
const SEED = {
  core: 5, credits: 10000, raidsPlayed: 3,
  best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3, star: 3, ring: 3, maze: 3, bump: 3, ecmp: 3, fronts: 3, fortress: 3, failopen: 3 },
};
const brief = async (page) => {
  const s = await readState(page);
  return { screen: s.screen, credits: s.credits, core: s.core, phase: s.raid?.phase, paused: s.raid?.paused, army: s.raid?.armyLeft, help: s.helpOpen, result: s.resultOpen, dialogs: await page.locator('[role="dialog"]').count() };
};

// ---------------------------------------------------------------- A. real corrupt storage
const mod = await openGame({ seed: SEED });
const browser = mod.browser;
const fresh = await openGame({ browser });
try {
  log('NO-SEED FIRST LOAD', { hasPw: await fresh.page.evaluate(() => !!window.__pw), text: await fresh.page.evaluate(() => document.body.innerText.slice(0, 100)) });
  await fresh.page.evaluate(() => localStorage.setItem('pw.profile.v1', '{bad'));
  await fresh.page.reload({ waitUntil: 'networkidle' });
  await fresh.page.waitForTimeout(600);
  log('CORRUPT STORAGE (NO SEED) RELOAD', {
    hasPw: await fresh.page.evaluate(() => !!window.__pw),
    rootText: await fresh.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 180)),
    rootChildren: await fresh.page.evaluate(() => document.querySelector('#root')?.childElementCount ?? -1),
    storage: await fresh.page.evaluate(() => localStorage.getItem('pw.profile.v1')?.slice(0, 80)),
    errors: errorSummary(fresh.errors),
  });
  await shot(fresh.page, 'breaker/20-corrupt-storage-real.png');
  const play = fresh.page.getByRole('button', { name: /Play now/ }).first();
  if (await play.count()) { await play.click(); await fresh.page.waitForTimeout(500); }
  log('CORRUPT STORAGE AFTER PLAY', {
    profile: await fresh.page.evaluate(() => ({ core: window.__pw?.game?.profile?.core, credits: window.__pw?.game?.profile?.credits, screen: window.__pw?.game?.screen })),
    storage: await fresh.page.evaluate(() => localStorage.getItem('pw.profile.v1')?.slice(0, 120)),
  });
} finally { await fresh.close(); }

// ---------------------------------------------------------------- B. help / escape / phone click / attack again
try {
  const p = mod.page;
  // Help on Home.
  await p.keyboard.press('?');
  await p.waitForTimeout(250);
  log('HELP ON HOME OPEN', await brief(p));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  log('HELP ON HOME ESCAPE', await brief(p));
  const gotIt = p.getByRole('button', { name: 'Got it' }).first();
  if (await gotIt.count()) { await gotIt.click(); await p.waitForTimeout(200); }
  log('HELP AFTER GOT IT', await brief(p));

  // Phone-width border click with army remaining, then back to desktop.
  await clickButton(p, 'The Map');
  await waitForScreen(p, 'map');
  await clickButton(p, '1. Porch Light');
  await clickButton(p, 'Start raid');
  await waitForRaid(p, 'scout');
  await clickButton(p, 'Start now');
  await waitForRaid(p, 'attack');
  const border = (await readState(p)).raid.targets.find((n) => n.kind === 'border').id;
  await p.setViewportSize({ width: 375, height: 812 });
  await p.waitForTimeout(600);
  const before375 = (await readState(p)).raid.armyLeft;
  await clickNode(p, border);
  await p.waitForTimeout(800);
  const after375 = (await readState(p)).raid.armyLeft;
  log('BORDER CLICK 375 (ARMY LEFT)', { border, before375, after375, changed: JSON.stringify(before375) !== JSON.stringify(after375), canvas: await p.evaluate(() => ({ w: window.__pw.stage.app.screen.width, h: window.__pw.stage.app.screen.height, scale: window.__pw.stage.cam.scale })) });
  await shot(p, 'breaker/21-raid-375-click.png');
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.waitForTimeout(500);
  const beforeBack = (await readState(p)).raid.armyLeft;
  await clickNode(p, border);
  await p.waitForTimeout(700);
  const afterBack = (await readState(p)).raid.armyLeft;
  log('BORDER CLICK BACK 1440', { beforeBack, afterBack, changed: JSON.stringify(beforeBack) !== JSON.stringify(afterBack) });

  // Escape with Help over an active raid.
  await p.keyboard.press('?');
  await p.waitForTimeout(300);
  log('HELP OVER RAID OPEN', await brief(p));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  log('HELP OVER RAID ESCAPE', await brief(p));
  // If Escape did nothing, close via the real button so the rest can run.
  if ((await readState(p)).helpOpen) { await p.getByRole('button', { name: 'Got it' }).first().click(); await p.waitForTimeout(250); }
  log('HELP CLOSED VIA BUTTON', await brief(p));

  // End, then double-click Attack again.
  const end = p.getByRole('button', { name: 'End raid' });
  if (await end.count()) { await end.click(); await waitForRaid(p, 'ended', 6000).catch(() => {}); }
  log('RAID ENDED', await brief(p));
  const again = p.getByRole('button', { name: 'Attack again' }).first();
  let againErr = null;
  if (await again.count()) { try { await again.dblclick({ delay: 20 }); } catch (e) { againErr = String(e.message).slice(0, 160); } }
  await p.waitForTimeout(400);
  log('DOUBLE-CLICK ATTACK AGAIN', { againErr, ...(await brief(p)), resultText: await p.evaluate(() => document.querySelector('.result')?.innerText.slice(0, 80) ?? null) });

  // Get back to a result, then Help over it and press Escape once.
  if ((await readState(p)).raid?.phase === 'scout') { await clickButton(p, 'Start now'); await waitForRaid(p, 'attack').catch(() => {}); }
  const end2 = p.getByRole('button', { name: 'End raid' });
  if (await end2.count()) { await end2.click(); await waitForRaid(p, 'ended', 6000).catch(() => {}); }
  await p.keyboard.press('?');
  await p.waitForTimeout(300);
  log('HELP OVER RESULT OPEN', await brief(p));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  log('HELP OVER RESULT ESCAPE', { ...(await brief(p)), hasRaid: !!(await readState(p)).raid });

  // Context menu Escape.
  await p.evaluate(() => window.__pw.game.go('home'));
  await p.waitForTimeout(200);
  await clickButton(p, 'Edit network');
  await waitForScreen(p, 'editor');
  await rightClickNode(p, 11);
  await p.waitForTimeout(250);
  log('CONTEXT MENU OPEN', { menu: (await readState(p)).menu, menuCount: await p.locator('[role="menu"]').count() });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  log('CONTEXT MENU ESCAPE', { screen: (await readState(p)).screen, menu: (await readState(p)).menu, menuCount: await p.locator('[role="menu"]').count() });
  log('MOD ERRORS', errorSummary(mod.errors));
} catch (e) {
  console.log('\n!!! PART B THREW !!!\n' + (e?.stack ?? e));
}

// ---------------------------------------------------------------- C. impossible seeds
const seeds = [
  { name: 'core-0', patch: { core: 0, credits: 1000, best: {} }, shot: 'breaker/22-seed-core0.png' },
  { name: 'negative-credits', patch: { core: 2, credits: -500, best: {} }, shot: 'breaker/23-seed-negative-credits.png' },
  { name: 'huge-credits', patch: { core: 2, credits: 1e21, best: {} }, shot: 'breaker/24-seed-huge-credits.png' },
  { name: 'best-1e9', patch: { core: 1, credits: 1000, best: { porch: 1e9 } }, shot: 'breaker/25-seed-best-1e9.png' },
  { name: 'empty-home', patch: { core: 1, credits: 1000, best: {}, home: { schema: 1, ecmp: false, nodes: [], links: [] } }, shot: 'breaker/26-seed-empty-home.png' },
];
for (const cfg of seeds) {
  const g = await openGame({ seed: cfg.patch, browser });
  const p = g.page;
  try {
    await p.waitForTimeout(600);
    const info = await p.evaluate(() => ({
      hasPw: !!window.__pw,
      screen: window.__pw?.game?.screen ?? null,
      core: window.__pw?.game?.profile?.core ?? null,
      credits: window.__pw?.game?.profile?.credits ?? null,
      rootText: (document.querySelector('#root')?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 260),
      rootChildren: document.querySelector('#root')?.childElementCount ?? -1,
      chipText: document.querySelector('.topbar .chip')?.innerText.replace(/\s+/g, ' ') ?? null,
      helpBtnRect: (() => { const e = document.querySelector('.topbar .round'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), right: Math.round(r.right), vw: innerWidth }; })(),
    })).catch((e) => ({ evalError: String(e.message) }));
    let extra = {};
    if (cfg.name === 'best-1e9' && info.screen === 'home') {
      await clickButton(p, 'The Map').catch(() => {});
      await p.waitForTimeout(250);
      await clickButton(p, '1. Porch Light').catch(() => {});
      await p.waitForTimeout(500);
      extra = {
        afterPorch: await p.evaluate(() => ({ hasPw: !!window.__pw, screen: window.__pw?.game?.screen ?? null, rootText: (document.querySelector('#root')?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 180) })).catch((e) => ({ evalError: String(e.message) })),
        dialogs: await p.locator('[role="dialog"]').count().catch(() => -1),
      };
    }
    if (cfg.name === 'empty-home') extra = { html: await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 280)) };
    log(`SEED ${cfg.name}`, { info, extra, errors: errorSummary(g.errors) });
    await shot(p, cfg.shot);
  } finally { await g.close(); }
}

await browser.close();
