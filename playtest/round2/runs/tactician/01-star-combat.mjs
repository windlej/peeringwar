// Round 2 · Tactician · Star combat / scouting / postmortem / replay (B5, B6, B7, C1)
// Seed: Core 3, 3000 credits, Core 1-2 at 3 stars. 1440x900.
import {
  openGame, readState, clickButton, press, clickNode, setArmy,
  waitForRaid, waitForScreen, errorSummary, shot,
} from '../../../lib.mjs';

const log = [];
const L = (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); log.push(s); console.log(s); };

const SEED = { core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } };

async function raidInfo(page) {
  return page.evaluate(() => {
    const g = window.__pw?.game;
    const r = g?.raid;
    if (!r) return null;
    return {
      phase: r.phase, tick: r.sim.tick, speed: r.speed, paused: r.paused,
      stars: r.sim.stars, outagePct: r.sim.outageBp / 100,
      armyLeft: { ...r.sim.armyLeft }, payload: r.payload,
      preview: r.preview ? {
        border: r.preview.border,
        paths: r.preview.paths.map((p) => ({ profile: p.profile, nodes: p.targetNodes, links: p.targetLinks })),
      } : null,
      trace: { armed: r.traceroute.armed, used: r.traceroute.used, border: r.traceroute.border, hasPath: !!r.traceroute.path },
      toasts: g.toasts.map((t) => t.text),
      result: r.result ? { stars: r.result.stars, outagePct: r.result.outageBp / 100, endReason: r.result.endReason, ticks: r.result.ticks } : null,
      inputs: r.inputs.map((i) => ({ t: i.tick, k: i.kind, p: i.payload, b: i.border })),
    };
  });
}

async function pickPayload(page, label) {
  await page.locator('.payloads button').filter({ hasText: label }).first().click();
  await page.waitForTimeout(100);
}

async function resultText(page) {
  return page.locator('.result').innerText();
}

async function endRaid(page, how = 'End raid') {
  // End raid -> confirm dialog -> "End raid"
  await clickButton(page, /^End raid/);
  await page.getByRole('alertdialog').waitFor({ timeout: 3000 });
  await page.locator('[role="alertdialog"] button.danger').click();
  await waitForRaid(page, 'ended', 15000);
}

const { page, errors, close } = await openGame({ seed: SEED });

try {
  // ---------------------------------------------------------------- A. Star, opening as written
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await shot(page, 'tactician/r2-01-map.png');

  await clickButton(page, '7. Star');
  const armyDlg = page.locator('.modal.army');
  await armyDlg.waitFor({ timeout: 5000 });
  const openingText = await page.locator('.opening').innerText();
  const capText = await page.locator('.capacity').innerText();
  L('B7 army dialog opening:', openingText.replace(/\n/g, ' | '));
  L('B7 capacity:', capText.replace(/\n/g, ' | '));
  await shot(page, 'tactician/r2-02-star-army.png');
  await clickButton(page, 'Use suggested army');
  const capAfter = await page.locator('.capacity').innerText();
  L('B7 capacity after suggested:', capAfter.replace(/\n/g, ' | '));
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  L('A scout start:', await raidInfo(page));

  // B6: per-border preview + legend
  for (const b of [2, 3, 4]) {
    await clickNode(page, b);
    await page.waitForTimeout(250);
    const legend = await page.locator('.scout-legend').innerText().catch(() => '(none)');
    const info = await raidInfo(page);
    L(`B6 border ${b} legend:`, legend.replace(/\n/g, ' | '), 'preview border=', info.preview?.border, 'paths=', info.preview?.paths.map((p) => p.profile));
    await shot(page, `tactician/r2-03-star-scout-border-${b}.png`);
  }

  // B6: Traceroute must clear the previous border's overlay
  await clickNode(page, 4);
  await page.waitForTimeout(200);
  const beforeTrace = await raidInfo(page);
  await page.locator('.controls button').filter({ hasText: /^Trace/ }).click();
  await page.waitForTimeout(200);
  const armed = await raidInfo(page);
  L('B6 after arming traceroute: preview=', armed.preview, 'trace=', armed.trace, ' (was border', beforeTrace.preview?.border, ')');
  await shot(page, 'tactician/r2-04-star-trace-armed.png');
  await clickNode(page, 2);
  await page.waitForTimeout(400);
  const traced = await raidInfo(page);
  L('B6 traced west: preview=', traced.preview, 'trace=', traced.trace);
  await shot(page, 'tactician/r2-05-star-traced-west.png');

  // Start attack: preview overlays must be gone
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  const atkStart = await raidInfo(page);
  L('B6 at attack start: preview=', atkStart.preview, 'trace=', atkStart.trace);
  await shot(page, 'tactician/r2-06-star-attack-start.png');

  // B7/B5: follow the known opening in real time.
  await pickPayload(page, 'SYN Flood');
  for (let i = 0; i < 3; i++) await clickNode(page, 2, { settle: 70 });
  await pickPayload(page, 'Amplifier');
  for (let i = 0; i < 2; i++) await clickNode(page, 2, { settle: 70 });
  const afterOpeners = await raidInfo(page);
  L('A openers sent at tick', afterOpeners.tick, 'inputs:', afterOpeners.inputs.map((i) => `${i.k}${i.p ? ':' + i.p : ''}@${i.t}->${i.b}`).join(','));
  await page.waitForTimeout(5000);
  await pickPayload(page, 'Ping Flood');
  const pingDeploys = [];
  for (let i = 0; i < 6; i++) {
    const before = await raidInfo(page);
    await clickNode(page, 4, { settle: 60 });
    pingDeploys.push(before.tick);
    await page.waitForTimeout(1000);
  }
  L('A ping deploys at ticks:', pingDeploys);
  // speed up the tail so the 90 s raid finishes quickly (disclosed shortcut)
  await page.evaluate(() => { window.__pw.game.raid.speed = 4; window.__pw.game.changed(); });
  await waitForRaid(page, 'ended', 90000);
  const endA = await raidInfo(page);
  L('A result:', endA.result, 'stars', JSON.stringify(endA.result?.stars));
  L('A toasts during run:', JSON.stringify(endA.toasts));
  const resA = await resultText(page);
  L('A result panel:\n' + resA);
  await shot(page, 'tactician/r2-07-star-opening-result.png');

  // Save replay (button) then Battle log
  await clickButton(page, 'Save replay');
  await page.waitForTimeout(400);
  await clickButton(page, 'Back to the Map');
  await waitForScreen(page, 'map');
  await clickButton(page, 'Back to your network');
  await waitForScreen(page, 'home');
  await clickButton(page, 'Battle log');
  await waitForScreen(page, 'log');
  const rows = await page.locator('.battle-sum').count();
  L('A battle-log rows:', rows);
  if (rows > 0) {
    await page.locator('.battle-sum').first().click();
    await page.waitForTimeout(300);
    const detail = await page.locator('.battle-detail').innerText();
    L('A battle detail:\n' + detail);
    await shot(page, 'tactician/r2-08-battle-log-detail.png');
    await page.getByRole('button', { name: 'Watch replay' }).first().click();
    await waitForRaid(page, 'any');
    await page.waitForTimeout(400);
    await page.evaluate(() => { window.__pw.game.seekReplay(450); window.__pw.game.raid.paused = true; window.__pw.game.changed(); });
    await page.waitForTimeout(500);
    const rep = await raidInfo(page);
    L('A replay seek tick:', rep?.tick, 'phase', rep?.phase, 'stars', JSON.stringify(rep?.stars), 'outage', rep?.outagePct);
    await shot(page, 'tactician/r2-09-replay-seek.png');
  }

  // ---------------------------------------------------------------- B. Star rush (jam toast + postmortem)
  // Back out of the replay (saved -> log).
  await page.locator('.controls button').filter({ hasText: /Back/ }).first().click();
  await page.waitForTimeout(400);
  if ((await readState(page)).screen === 'log') await clickButton(page, 'Back to your network');
  await waitForScreen(page, 'home');

  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await clickButton(page, '7. Star');
  await page.locator('.modal.army').waitFor({ timeout: 5000 });
  await setArmy(page, { ping: 10, syn: 0, amp: 0 });
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  await pickPayload(page, 'Ping Flood');
  // Rush: three squads into the west border back-to-back
  for (let i = 0; i < 3; i++) await clickNode(page, 2, { settle: 60 });
  await page.waitForTimeout(400);
  const rush1 = await raidInfo(page);
  L('B rush toasts @0.4s:', JSON.stringify(rush1.toasts));
  await shot(page, 'tactician/r2-10-star-rush-toast.png');
  await page.waitForTimeout(1500);
  const rush2 = await raidInfo(page);
  L('B rush toasts @1.9s:', JSON.stringify(rush2.toasts));
  await page.evaluate(() => { window.__pw.game.raid.speed = 4; window.__pw.game.changed(); });
  await waitForRaid(page, 'ended', 90000);
  const endB = await raidInfo(page);
  L('B result:', endB.result);
  const resB = await resultText(page);
  L('B result panel:\n' + resB);
  await shot(page, 'tactician/r2-11-star-rush-result.png');
  await clickButton(page, 'Back to the Map');
  await waitForScreen(page, 'map');

  // ---------------------------------------------------------------- C. Star single squad + paced (no false jam)
  await clickButton(page, '7. Star');
  await page.locator('.modal.army').waitFor({ timeout: 5000 });
  await setArmy(page, { ping: 10, syn: 0, amp: 0 });
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  await pickPayload(page, 'Ping Flood');
  await clickNode(page, 2, { settle: 60 }); // one squad
  await page.waitForTimeout(2600);
  const single = await raidInfo(page);
  L('C single squad toasts:', JSON.stringify(single.toasts));
  await shot(page, 'tactician/r2-12-star-single-squad.png');
  // paced 1/s at the north border
  for (let i = 0; i < 3; i++) { await clickNode(page, 4, { settle: 60 }); await page.waitForTimeout(1000); }
  const paced = await raidInfo(page);
  L('C paced toasts:', JSON.stringify(paced.toasts));
  await shot(page, 'tactician/r2-13-star-paced.png');
  await endRaid(page);
  const endC = await raidInfo(page);
  L('C result:', endC.result);
  const resC = await resultText(page);
  L('C result panel:\n' + resC);
  await shot(page, 'tactician/r2-14-star-paced-result.png');

  L('ERRORS:', errorSummary(errors));
} catch (e) {
  L('SCRIPT ERROR:', e?.stack ?? String(e));
  await shot(page, 'tactician/r2-error.png').catch(() => {});
  L('ERRORS:', errorSummary(errors));
} finally {
  console.log('\n=== LOG_JSON ===');
  console.log(JSON.stringify(log, null, 1));
  await close();
}
