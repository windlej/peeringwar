// TACTICIAN — script 1: Star manual scout + traceroute + paced manual attack + result/replay/log.
import {
  openGame, readState, clickButton, press, waitForRaid, clickNode,
  startCampaignRaid, shot, errorSummary,
} from '../../lib.mjs';

const say = (tag, v) => console.log(`\n### ${tag}\n${JSON.stringify(v, null, 2)}`);

const { page, errors, close } = await openGame({
  seed: {
    core: 3, credits: 3000,
    best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 },
  },
});

// Read-only extras: preview summaries, link saturation, unit count, full result.
const raidExtra = () => page.evaluate(() => {
  const r = window.__pw?.game?.raid;
  if (!r) return null;
  const s = r.sim;
  return {
    phase: r.phase, tick: s.tick, paused: r.paused, speed: r.speed,
    units: s.units.length,
    saturated: s.links.map((l, i) => l.saturated ? { id: s.world.links[i].id, load: l.load, cap: s.world.links[i].capacity } : null).filter(Boolean),
    links: s.links.map((l, i) => ({ id: s.world.links[i].id, load: l.load, sat: l.saturated, up: l.routingUp })).filter((l) => l.load > 0),
    darkNodes: s.nodes.map((n, i) => (!n.alive || n.breached) ? s.world.ids[i] : null).filter((x) => x !== null),
    preview: r.preview ? {
      border: r.preview.border,
      paths: r.preview.paths.map((p) => ({ profile: p.profile, targets: p.targetNodes, targetLinks: p.targetLinks, firewalls: p.firewalls, edges: p.edges.length })),
    } : null,
    traceroute: { used: r.traceroute.used, profile: r.traceroute.profile, revealed: [...r.traceroute.revealed], path: r.traceroute.path ? { profile: r.traceroute.path.profile, edges: r.traceroute.path.edges.length, firewalls: r.traceroute.path.firewalls, targets: r.traceroute.path.targetNodes, targetLinks: r.traceroute.path.targetLinks } : null },
    toasts: window.__pw.game.toasts.map((t) => t.text),
  };
});

try {
  await page.waitForTimeout(500);
  say('start', await readState(page));

  await clickButton(page, 'The Map');
  await page.waitForFunction(() => window.__pw?.game?.screen === 'map');
  await page.getByRole('button', { name: /7\. Star/ }).scrollIntoViewIfNeeded();
  await shot(page, 'tactician/a-01-map-core3.png');

  await startCampaignRaid(page, '7. Star', { army: { ping: 6, syn: 4, amp: 2 } });
  await waitForRaid(page, 'scout');
  say('scout-start', await readState(page));
  await shot(page, 'tactician/a-02-scout-initial.png');

  // Click every Border Router in scout; capture the preview for each payload profile.
  for (const id of [2, 3, 4]) {
    await clickNode(page, id, { settle: 350 });
    say(`scout-border-${id}`, await raidExtra());
    await shot(page, `tactician/a-03-scout-border-${id}.png`);
  }

  // Traceroute via the T hotkey on the west border (pings).
  await press(page, 't');
  await clickNode(page, 2, { settle: 350 });
  say('traceroute', await raidExtra());
  await shot(page, 'tactician/a-04-traceroute-west.png');
  const traceBtn = page.getByRole('button', { name: /Traceroute used|Traceroute \(1×\)|Click a border/ }).first();
  say('traceroute-button', { text: await traceBtn.innerText().catch(() => null) });

  // Begin attack; pause; speed up.
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  await press(page, ' ');
  say('paused', await raidExtra());
  await shot(page, 'tactician/a-05-attack-paused.png');

  await press(page, 'f');
  await press(page, 'f');
  await press(page, ' '); // resume after the pause check
  say('speed-4x-running', await raidExtra());

  // Single deploy at west border.
  await clickNode(page, 2, { settle: 100 });
  await page.waitForTimeout(1200);
  say('after-single-ping-west', { ...(await readState(page)), extra: await raidExtra() });
  await shot(page, 'tactician/a-06-single-ping-west.png');

  // Shift-click at east-side border 3 = five squads at once.
  await clickNode(page, 3, { shift: true, settle: 100 });
  await page.waitForTimeout(900);
  say('after-shift-five-east', { ...(await readState(page)), extra: await raidExtra() });
  await shot(page, 'tactician/a-07-shift-five-east.png');

  // SYN at both gateways, then amplifiers on the remaining two borders.
  const pay = (label) => page.locator('.payloads button').filter({ hasText: label }).first().click();
  await pay('SYN Flood');
  await clickNode(page, 2, { settle: 90 });
  await clickNode(page, 3, { settle: 90 });
  await page.waitForTimeout(700);
  say('syn-hits-gates', { ...(await readState(page)), extra: await raidExtra() });
  await shot(page, 'tactician/a-08-syn-gates.png');

  await pay('Amplifier');
  await clickNode(page, 2, { settle: 90 });
  await clickNode(page, 3, { settle: 90 });
  await clickNode(page, 4, { settle: 90 });
  await page.waitForTimeout(1200);
  say('amps-out', { ...(await readState(page)), extra: await raidExtra() });
  await shot(page, 'tactician/a-09-amps-out.png');

  // Send the rest of the pings at border 4, paced.
  await pay('Ping Flood');
  for (let i = 0; i < 3; i++) { await clickNode(page, 4, { settle: 120 }); await page.waitForTimeout(250); }

  // Let it run; poll live feedback.
  const snaps = [];
  for (let i = 0; i < 34; i++) {
    await page.waitForTimeout(1000);
    const st = await readState(page);
    const ex = await raidExtra();
    snaps.push({ t: i + 1, phase: st.raid?.phase, tick: st.raid?.tick, outage: st.raid?.outagePct, stars: st.raid?.stars, units: ex?.units, saturated: ex?.saturated, toasts: ex?.toasts });
    if (st.raid?.phase === 'ended') break;
  }
  say('live-snapshots', snaps);

  if ((await readState(page)).raid?.phase !== 'ended') {
    const pausedNow = (await readState(page)).raid?.paused;
    if (pausedNow) await press(page, ' ');
    await clickButton(page, 'End raid');
    await page.waitForTimeout(1200);
  }
  await page.waitForFunction(() => window.__pw?.game?.raid?.phase === 'ended', null, { timeout: 10000 }).catch(() => {});

  const final = await readState(page);
  say('result-state', final);
  const detail = await page.evaluate(() => {
    const r = window.__pw.game.raid;
    return {
      result: r.result,
      rootCause: [...document.querySelectorAll('.result .result-line')].map((e) => e.innerText),
      panel: document.querySelector('.result')?.innerText,
    };
  });
  say('result-detail', detail);
  await shot(page, 'tactician/a-10-result.png');

  const save = page.getByRole('button', { name: 'Save replay' }).first();
  if (await save.isVisible().catch(() => false)) {
    await save.click();
    await page.waitForTimeout(300);
    say('save-toast', await page.evaluate(() => window.__pw.game.toasts.map((t) => t.text)));
  }

  // Battle log and replay scrubber.
  await clickButton(page, 'Back to the Map');
  await page.waitForFunction(() => window.__pw?.game?.screen === 'map');
  await clickButton(page, 'Back to your network');
  await clickButton(page, 'Battle log');
  await page.waitForFunction(() => window.__pw?.game?.screen === 'log');
  await shot(page, 'tactician/a-11-battle-log.png');
  const rows = page.locator('.battle-sum');
  say('battle-rows', { count: await rows.count(), first: await rows.first().innerText().catch(() => null) });
  if (await rows.count()) {
    await rows.first().click();
    await page.waitForTimeout(300);
    await shot(page, 'tactician/a-12-battle-detail.png');
    say('battle-detail', await page.locator('.battle-detail').first().innerText().catch(() => null));
    const watch = page.getByRole('button', { name: 'Watch replay' }).first();
    if (await watch.isVisible().catch(() => false)) {
      await watch.click();
      await waitForRaid(page, 'any');
      await page.waitForTimeout(400);
      await shot(page, 'tactician/a-13-replay-start.png');
      const range = page.getByRole('slider', { name: 'Replay position' });
      const box = await range.boundingBox();
      if (box) await page.mouse.click(box.x + box.width * 0.55, box.y + box.height / 2);
      await page.waitForTimeout(400);
      say('replay-seek', await readState(page));
      await shot(page, 'tactician/a-14-replay-mid.png');
      // Play a little from the seek point.
      const play = page.getByRole('button', { name: /Play|Pause/ }).first();
      if (await play.isVisible().catch(() => false)) await play.click();
      await page.waitForTimeout(1200);
      await shot(page, 'tactician/a-15-replay-playing.png');
    }
  }
} catch (e) {
  console.log('\n### SCRIPT ERROR\n' + (e?.stack ?? e));
  await shot(page, 'tactician/a-99-error.png').catch(() => {});
}

say('errors', errorSummary(errors));
await close();
