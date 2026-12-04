// TACTICIAN — recovery script: SYN-first and Amplifier strategies, replay scrubber,
// editor link-cost before/after, and a defense-side test attack.
import {
  openGame, readState, clickButton, press, waitForRaid, clickNode, clickTile,
  startCampaignRaid, autoPlayRaid, shot, errorSummary,
} from '../../lib.mjs';

const say = (tag, v) => console.log(`\n### ${tag}\n${JSON.stringify(v, null, 2)}`);
const screen = (page) => page.evaluate(() => window.__pw?.game?.screen);
const waitScreen = async (page, s) => page.waitForFunction((x) => window.__pw?.game?.screen === x, s, { timeout: 8000 });

const PAY = { ping: 'Ping Flood', syn: 'SYN Flood', amp: 'Amplifier' };
async function setArmyExact(page, counts) {
  for (const [kind, want] of Object.entries(counts)) {
    const label = PAY[kind];
    const row = page.locator('.army-row').filter({ hasText: label }).first();
    await row.waitFor({ state: 'visible' });
    const read = async () => Number(await row.locator('span[aria-live]').innerText());
    for (let guard = 0; guard < 30; guard++) {
      const now = await read();
      if (now === want) break;
      if (now < want) {
        const more = row.getByRole('button', { name: `More ${label}` });
        if (await more.isDisabled()) break;
        await more.click();
      } else {
        await row.getByRole('button', { name: `Fewer ${label}` }).click();
      }
      await page.waitForTimeout(160);
    }
    if ((await read()) !== want) say('army-set-mismatch', { kind, want, got: await read() });
  }
}
async function ensureMap(page) {
  const s = await screen(page);
  if (s === 'raid') { await clickButton(page, /Back to the (Map|home)/); await page.waitForTimeout(400); }
  if ((await screen(page)) === 'log') await clickButton(page, 'Back to your network');
  if ((await screen(page)) !== 'map') await clickButton(page, 'The Map');
  await waitScreen(page, 'map');
}
async function pay(page, kind) {
  await page.locator('.payloads button').filter({ hasText: PAY[kind] }).first().click();
  await page.waitForTimeout(80);
}
async function deploySquads(page, id, squads) {
  let left = squads;
  while (left >= 5) {
    await page.keyboard.down('Shift');
    await clickNode(page, id, { settle: 80 });
    await page.keyboard.up('Shift');
    left -= 5;
  }
  for (let i = 0; i < left; i++) await clickNode(page, id, { settle: 80 });
}
async function waitEnd(page, maxMs = 32000) {
  const started = Date.now();
  while (Date.now() - started < maxMs) {
    const st = await readState(page);
    if (st.raid?.phase === 'ended') return st;
    await page.waitForTimeout(900);
  }
  return readState(page);
}
const detail = (page) => page.evaluate(() => {
  const r = window.__pw.game.raid;
  return {
    setupArmy: r?.setup?.army, result: r?.result,
    lines: [...document.querySelectorAll('.result .result-line')].map((e) => e.innerText),
    panel: document.querySelector('.result')?.innerText,
  };
});

const { page, errors, close } = await openGame({
  seed: { core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } },
});

try {
  // ---- C. SYN gate-break, then pings ----
  await ensureMap(page);
  await clickButton(page, '7. Star');
  await page.locator('.army').waitFor({ timeout: 5000 });
  await setArmyExact(page, { ping: 5, syn: 5 });
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  say('C-army-built', await page.evaluate(() => window.__pw.game.raid.setup.army));
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  await press(page, 'f'); await press(page, 'f');
  await pay(page, 'syn');
  await deploySquads(page, 2, 3);
  await deploySquads(page, 3, 2);
  await page.waitForTimeout(2600);
  say('C-gates-hitting', await page.evaluate(() => ({
    tick: window.__pw.game.raid.sim.tick,
    toasts: window.__pw.game.toasts.map((t) => t.text),
    fw: window.__pw.game.raid.sim.nodes.filter((n, i) => window.__pw.game.raid.sim.world.kind[i] === 'firewall').map((n) => ({ hp: n.hp, alive: n.alive })),
    armyLeft: window.__pw.game.raid.sim.armyLeft,
  })));
  await shot(page, 'tactician/c-01-syn-hits-gates.png');
  await pay(page, 'ping');
  await deploySquads(page, 2, 2);
  await deploySquads(page, 3, 3);
  await waitEnd(page);
  await shot(page, 'tactician/c-02-syn-then-ping-result.png');
  say('C-result', await detail(page));
  await clickButton(page, 'Back to the Map'); await waitScreen(page, 'map');

  // ---- D. Amplifier on SPOF links, then pings ----
  await clickButton(page, '7. Star');
  await page.locator('.army').waitFor({ timeout: 5000 });
  await setArmyExact(page, { ping: 6, amp: 4 });
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  say('D-army-built', await page.evaluate(() => window.__pw.game.raid.setup.army));
  await clickButton(page, 'Start now');
  await waitForRaid(page, 'attack');
  await press(page, 'f'); await press(page, 'f');
  await pay(page, 'amp');
  for (const id of [2, 2, 3, 3]) await clickNode(page, id, { settle: 100 });
  await page.waitForTimeout(1600);
  await shot(page, 'tactician/c-03-amps-parked.png');
  say('D-amps', await page.evaluate(() => ({
    tick: window.__pw.game.raid.sim.tick,
    saturated: window.__pw.game.raid.sim.links.map((l, i) => l.saturated ? { id: window.__pw.game.raid.sim.world.links[i].id, load: l.load } : null).filter(Boolean),
    toasts: window.__pw.game.toasts.map((t) => t.text),
    armyLeft: window.__pw.game.raid.sim.armyLeft,
  })));
  await pay(page, 'ping');
  await deploySquads(page, 2, 3);
  await deploySquads(page, 3, 3);
  await waitEnd(page);
  await shot(page, 'tactician/c-04-amp-then-ping-result.png');
  say('D-result', await detail(page));
  await clickButton(page, 'Back to the Map'); await waitScreen(page, 'map');

  // ---- Battle log + replay scrubber ----
  await clickButton(page, 'Back to your network');
  await clickButton(page, 'Battle log');
  await waitScreen(page, 'log');
  await shot(page, 'tactician/c-05-battle-log.png');
  const rows = page.locator('.battle-sum');
  say('battle-rows', { count: await rows.count(), texts: await rows.allInnerTexts().catch(() => []) });
  await rows.first().click();
  await page.waitForTimeout(300);
  await shot(page, 'tactician/c-06-battle-detail.png');
  say('battle-detail', await page.locator('.battle-detail').first().innerText().catch(() => null));
  await page.getByRole('button', { name: 'Watch replay' }).first().click();
  await waitForRaid(page, 'any');
  await page.waitForTimeout(400);
  const range = page.getByRole('slider', { name: 'Replay position' });
  const box = await range.boundingBox();
  if (box) await page.mouse.click(box.x + box.width * 0.55, box.y + box.height / 2);
  await page.waitForTimeout(400);
  say('replay-seek', await readState(page));
  await shot(page, 'tactician/c-07-replay-mid.png');
  await page.locator('.replay-bar button').first().click();
  await page.waitForTimeout(1200);
  await shot(page, 'tactician/c-08-replay-playing.png');
  await clickButton(page, /Back to the/);
  await page.waitForTimeout(400);

  // ---- Editor link-cost before/after ----
  if ((await screen(page)) === 'log') await clickButton(page, 'Back to your network');
  if ((await screen(page)) !== 'home') { await page.evaluate(() => window.__pw.game.go('home')); await page.waitForTimeout(200); }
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
    };
  });
  say('linkcost-before', await prev());
  await shot(page, 'tactician/c-09-editor-preview-before.png');
  await clickTile(page, 15, 18.5, { settle: 250 });
  say('linkcost-selected', await prev());
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+]');
  await page.waitForTimeout(300);
  say('linkcost-after', await prev());
  await shot(page, 'tactician/c-10-editor-preview-after.png');

  // ---- Defense-side test attack ----
  await clickButton(page, 'Test-attack your network');
  await page.getByRole('dialog', { name: /Attack your own network/ }).waitFor({ timeout: 5000 }).catch(() => {});
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  await shot(page, 'tactician/c-11-own-scout.png');
  await autoPlayRaid(page, { maxMs: 32000, speed: 4 });
  await page.waitForFunction(() => window.__pw?.game?.raid?.phase === 'ended', null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(300);
  await shot(page, 'tactician/c-12-own-result.png');
  say('own-result', await page.evaluate(() => ({
    ctx: window.__pw.game.raid?.ctx,
    title: document.querySelector('.result h2')?.innerText,
    result: window.__pw.game.raid?.result,
    lines: [...document.querySelectorAll('.result .result-line')].map((e) => e.innerText),
    panel: document.querySelector('.result')?.innerText,
  })));
} catch (e) {
  say('script-error', String(e?.stack ?? e));
  await shot(page, 'tactician/c-99-error.png').catch(() => {});
}
say('errors', errorSummary(errors));
await close();
