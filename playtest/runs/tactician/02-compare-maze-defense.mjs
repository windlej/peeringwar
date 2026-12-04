// TACTICIAN — script 2: strategy comparison on Star, Maze cost preview, replay scrubber,
// defense-side test attack, and Core 5 fortress/fail-open scouting.
import {
  openGame, readState, clickButton, press, waitForRaid, clickNode, clickTile,
  startCampaignRaid, setArmy, autoPlayRaid, shot, errorSummary,
} from '../../lib.mjs';

const say = (tag, v) => console.log(`\n### ${tag}\n${JSON.stringify(v, null, 2)}`);
const extra = (page) => page.evaluate(() => {
  const r = window.__pw?.game?.raid;
  if (!r) return null;
  const s = r.sim;
  return {
    phase: r.phase, tick: s.tick, paused: r.paused, speed: r.speed, units: s.units.length,
    saturated: s.links.map((l, i) => l.saturated ? { id: s.world.links[i].id, load: l.load, cap: s.world.links[i].capacity } : null).filter(Boolean),
    darkNodes: s.nodes.map((n, i) => (!n.alive || n.breached) ? s.world.ids[i] : null).filter((x) => x !== null),
    toasts: window.__pw.game.toasts.map((t) => t.text),
  };
});
const screen = (page) => page.evaluate(() => window.__pw?.game?.screen);
const waitScreen = async (page, s) => page.waitForFunction((x) => window.__pw?.game?.screen === x, s, { timeout: 8000 });

async function ensureMap(page) {
  const s = await screen(page);
  if (s === 'raid') {
    await clickButton(page, /Back to the (Map|home|editor)/);
    await page.waitForTimeout(400);
  } else if (s === 'log') {
    await clickButton(page, 'Back to your network');
    await page.waitForTimeout(300);
  }
  if ((await screen(page)) !== 'map') {
    await clickButton(page, 'The Map');
  }
  await waitScreen(page, 'map');
}

async function pay(page, label) {
  await page.locator('.payloads button').filter({ hasText: label }).first().click();
  await page.waitForTimeout(60);
}
async function deploySquads(page, id, squads) {
  let left = squads;
  while (left >= 5) {
    await page.keyboard.down('Shift');
    await clickNode(page, id, { settle: 70 });
    await page.keyboard.up('Shift');
    left -= 5;
  }
  for (let i = 0; i < left; i++) await clickNode(page, id, { settle: 70 });
}
async function waitEnd(page, maxMs = 30000) {
  const started = Date.now();
  const snaps = [];
  while (Date.now() - started < maxMs) {
    const st = await readState(page);
    if (st.raid?.phase === 'ended') return { st, snaps };
    snaps.push({ tick: st.raid?.tick, outage: st.raid?.outagePct, stars: st.raid?.stars, left: st.raid?.armyLeft, ex: await extra(page) });
    await page.waitForTimeout(800);
  }
  const st = await readState(page);
  return { st, snaps };
}
async function resultDetail(page) {
  return page.evaluate(() => {
    const r = window.__pw.game.raid;
    return {
      stars: r?.result?.stars?.count, outage: r?.result ? r.result.outageBp / 100 : null,
      endReason: r?.result?.endReason, ticks: r?.result?.ticks,
      breaches: r?.result?.breaches,
      perPayload: r?.result?.perPayload,
      perDefense: r?.result?.perDefense,
      armyLeft: r?.sim?.armyLeft,
      panel: document.querySelector('.result')?.innerText,
    };
  });
}

const { page, errors, close } = await openGame({
  seed: { core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } },
});
const logs = {};

async function runStar(tag, army, plan) {
  await ensureMap(page);
  await startCampaignRaid(page, '7. Star', { army });
  await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  await press(page, 'f');
  await press(page, 'f');
  await plan(page);
  return waitEnd(page, 32000);
}

try {
  // ---- A. all-in ping, one border ----
  {
    const { st, snaps } = await runStar('allin', { ping: 10 }, async (p) => {
      await pay(p, 'Ping Flood');
      await deploySquads(p, 2, 5);
      await deploySquads(p, 2, 5);
    });
    await shot(page, 'tactician/b-01-allin-one-border.png');
    logs.allin = { state: st.raid, detail: await resultDetail(page), lastSnaps: snaps.slice(-4) };
    say('A-allin-one-border', logs.allin);
    await clickButton(page, 'Back to the Map');
    await waitScreen(page, 'map');
  }

  // ---- B. split ping across two borders ----
  {
    const { st, snaps } = await runStar('split', { ping: 10 }, async (p) => {
      await pay(p, 'Ping Flood');
      await deploySquads(p, 2, 5);
      await deploySquads(p, 3, 5);
    });
    await shot(page, 'tactician/b-02-split-two-borders.png');
    logs.split = { state: st.raid, detail: await resultDetail(page), lastSnaps: snaps.slice(-4) };
    say('B-split-two-borders', logs.split);
    await clickButton(page, 'Back to the Map');
    await waitScreen(page, 'map');
  }

  // ---- C. SYN gate-break, then ping crowd ----
  {
    const { st, snaps } = await runStar('synfirst', { syn: 5, ping: 5 }, async (p) => {
      await pay(p, 'SYN Flood');
      await deploySquads(p, 2, 3);
      await deploySquads(p, 3, 2);
      await p.waitForTimeout(2600); // ~10 s of sim time at 4x
      await pay(p, 'Ping Flood');
      await deploySquads(p, 2, 2);
      await deploySquads(p, 3, 3);
    });
    await shot(page, 'tactician/b-03-syn-then-ping.png');
    logs.synfirst = { state: st.raid, detail: await resultDetail(page), lastSnaps: snaps.slice(-4) };
    say('C-syn-then-ping', logs.synfirst);
    await clickButton(page, 'Back to the Map');
    await waitScreen(page, 'map');
  }

  // ---- D. Amplifier on SPOF links, then ping ----
  {
    const { st, snaps } = await runStar('amp', { amp: 4, ping: 6 }, async (p) => {
      await pay(p, 'Amplifier');
      await clickNode(p, 2, { settle: 80 });
      await clickNode(p, 2, { settle: 80 });
      await clickNode(p, 3, { settle: 80 });
      await clickNode(p, 3, { settle: 80 });
      await p.waitForTimeout(1500);
      await pay(p, 'Ping Flood');
      await deploySquads(p, 2, 3);
      await deploySquads(p, 3, 3);
    });
    await shot(page, 'tactician/b-04-amp-then-ping.png');
    logs.amp = { state: st.raid, detail: await resultDetail(page), lastSnaps: snaps.slice(-4) };
    say('D-amp-then-ping', logs.amp);
    await clickButton(page, 'Back to the Map');
    await waitScreen(page, 'map');
  }

  // ---- Battle log + replay scrubber on the last raid ----
  await clickButton(page, 'Back to your network');
  await clickButton(page, 'Battle log');
  await waitScreen(page, 'log');
  await shot(page, 'tactician/b-05-battle-log-4-raids.png');
  const rows = page.locator('.battle-sum');
  say('battle-rows', { count: await rows.count(), names: await rows.allInnerTexts().catch(() => []) });
  await rows.first().click();
  await page.waitForTimeout(300);
  await shot(page, 'tactician/b-06-battle-detail.png');
  say('battle-detail', await page.locator('.battle-detail').first().innerText().catch(() => null));
  const watch = page.getByRole('button', { name: 'Watch replay' }).first();
  if (await watch.isVisible().catch(() => false)) {
    await watch.click();
    await waitForRaid(page, 'any');
    await page.waitForTimeout(400);
    const range = page.getByRole('slider', { name: 'Replay position' });
    const box = await range.boundingBox();
    if (box) await page.mouse.click(box.x + box.width * 0.55, box.y + box.height / 2);
    await page.waitForTimeout(350);
    say('replay-seek-55pct', await readState(page));
    await shot(page, 'tactician/b-07-replay-mid.png');
    await page.locator('.replay-bar button').first().click();
    await page.waitForTimeout(1200);
    await shot(page, 'tactician/b-08-replay-playing.png');
    await clickButton(page, /Back home|Back to the/);
    await page.waitForTimeout(400);
  }

  // ---- Editor: Maze-style link cost before/after preview ----
  if ((await screen(page)) !== 'home') {
    if ((await screen(page)) === 'log') await clickButton(page, 'Back to your network');
  }
  if ((await screen(page)) !== 'home') await page.evaluate(() => window.__pw.game.go('home'));
  await clickButton(page, 'Edit network');
  await waitScreen(page, 'editor');
  await press(page, 'r');
  await clickNode(page, 2, { settle: 300 });
  const prev = () => page.evaluate(() => {
    const e = window.__pw?.game?.ed;
    const l = e?.selected?.type === 'link' ? e.layout.links.find((x) => x.id === e.selected.id) : null;
    return {
      selected: e?.selected, previewOn: e?.previewOn, cost: l?.cost,
      paths: e?.preview?.paths?.map((p) => ({ profile: p.profile, targets: p.targetNodes, targetLinks: p.targetLinks, edges: p.edges.length })),
      toasts: window.__pw.game.toasts.map((t) => t.text),
    };
  });
  say('linkcost-before-select', await prev());
  await shot(page, 'tactician/b-09-editor-preview-before.png');
  await clickTile(page, 15, 18.5, { settle: 200 });
  say('linkcost-selected', await prev());
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+]');
  await page.waitForTimeout(300);
  say('linkcost-after', await prev());
  await shot(page, 'tactician/b-10-editor-preview-after.png');

  // ---- Test attack on own network ----
  await clickButton(page, 'Test-attack your network');
  await page.getByRole('dialog', { name: /Attack your own network/ }).waitFor({ timeout: 5000 }).catch(() => {});
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  await shot(page, 'tactician/b-11-own-scout.png');
  const ownScout = await page.evaluate(() => ({
    preview: null,
    traceroute: window.__pw.game.raid.traceroute,
    targets: window.__pw.game.raid.setup.layout.nodes.map((n) => ({ id: n.id, kind: n.kind })),
  }));
  say('own-network-scout', ownScout);
  await autoPlayRaid(page, { maxMs: 32000, speed: 4 });
  await page.waitForFunction(() => window.__pw?.game?.raid?.phase === 'ended', null, { timeout: 8000 }).catch(() => {});
  await shot(page, 'tactician/b-12-own-result.png');
  say('own-result', await page.evaluate(() => ({
    ctx: window.__pw.game.raid?.ctx,
    result: window.__pw.game.raid?.result,
    lines: [...document.querySelectorAll('.result .result-line')].map((e) => e.innerText),
    panel: document.querySelector('.result')?.innerText,
  })));
} catch (e) {
  say('script-error-A', String(e?.stack ?? e));
  await shot(page, 'tactician/b-99-error-A.png').catch(() => {});
}
say('errors-A', errorSummary(errors));
await close();

// ---- Core 5: Fortress + Fail Open scouting ----
const g2 = await openGame({ seed: { core: 5, credits: 5000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3, star: 3, ring: 3, maze: 3, bump: 3, ecmp: 3, fronts: 3 } } });
try {
  const { page: p2, errors: e2 } = g2;
  await clickButton(p2, 'The Map');
  await waitScreen(p2, 'map');
  for (const [label, file] of [['13. Fortress', 'b-13-fortress-scout'], ['14. Fail Open', 'b-14-failopen-scout']]) {
    await p2.getByRole('button', { name: new RegExp(label.replace('.', '\\.')) }).scrollIntoViewIfNeeded();
    await clickButton(p2, label);
    await p2.getByRole('button', { name: 'Start raid' }).waitFor({ timeout: 5000 });
    await clickButton(p2, 'Start raid');
    await waitForRaid(p2, 'scout');
    await clickButton(p2, 'Start now').catch(() => {});
    // start now moves to attack; go back to scout view via restart is not possible, so inspect labels live
    await waitForRaid(p2, 'attack').catch(() => {});
    await p2.waitForTimeout(500);
    await shot(p2, `tactician/${file}.png`);
    say(file, await p2.evaluate(() => {
      const r = window.__pw.game.raid;
      return {
        phase: r?.phase,
        firewalls: r?.setup.layout.nodes.filter((n) => n.kind === 'firewall').map((n) => ({ id: n.id, firewall: n.firewall })),
        toasts: window.__pw.game.toasts.map((t) => t.text),
      };
    }));
    await clickButton(p2, /Back to the Map/);
    await waitScreen(p2, 'map');
  }
  say('errors-core5', errorSummary(e2));
} catch (e) {
  say('script-error-B', String(e?.stack ?? e));
  await shot(g2.page, 'tactician/b-99-error-B.png').catch(() => {});
}
await g2.close();
