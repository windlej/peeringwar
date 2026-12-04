// TACTICIAN — Maze preview, editor link-cost before/after, defense-side test attack.
import {
  openGame, readState, clickButton, press, waitForRaid, clickNode, clickTile,
  startCampaignRaid, autoPlayRaid, shot, errorSummary,
} from '../../lib.mjs';

const say = (tag, v) => console.log(`\n### ${tag}\n${JSON.stringify(v, null, 2)}`);
const screen = (page) => page.evaluate(() => window.__pw?.game?.screen);
const waitScreen = async (page, s) => page.waitForFunction((x) => window.__pw?.game?.screen === x, s, { timeout: 8000 });

const { page, errors, close } = await openGame({
  seed: { core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } },
});

try {
  // ---- Maze scout: cost-shaped paths ----
  await clickButton(page, 'The Map');
  await waitScreen(page, 'map');
  await startCampaignRaid(page, '9. Maze', { army: { ping: 8, syn: 2 } });
  await waitForRaid(page, 'scout');
  for (const id of [2, 3, 4]) {
    await clickNode(page, id, { settle: 300 });
    await shot(page, `tactician/d-01-maze-border-${id}.png`);
    say(`maze-border-${id}`, await page.evaluate(() => {
      const r = window.__pw.game.raid;
      return r.preview?.paths.map((p) => ({
        profile: p.profile,
        targets: p.targetNodes,
        targetLinks: p.targetLinks,
        firewalls: p.firewalls,
        path: p.edges.map((e) => `${e.from}>${e.to}`),
      }));
    }));
  }
  await clickButton(page, /Back to the Map/);
  await waitScreen(page, 'map');

  // ---- Editor preview before/after a cable cost change ----
  await clickButton(page, 'Back to your network');
  await clickButton(page, 'Edit network');
  await waitScreen(page, 'editor');
  await press(page, 'r');
  await clickNode(page, 2, { settle: 350 });
  const prev = () => page.evaluate(() => {
    const e = window.__pw?.game?.ed;
    const l = e?.selected?.type === 'link' ? e.layout.links.find((x) => x.id === e.selected.id) : null;
    return {
      selected: e?.selected,
      cost: l?.cost,
      paths: e?.preview?.paths?.map((p) => ({ profile: p.profile, targets: p.targetNodes, targetLinks: p.targetLinks, edges: p.edges.map((e2) => `${e2.from}>${e2.to}`) })),
      issues: e?.issues?.map((i) => i.code),
    };
  });
  say('editor-before', await prev());
  await shot(page, 'tactician/d-02-editor-preview-before.png');
  await clickTile(page, 15, 18.5, { settle: 250 });
  say('editor-after-select', await prev());
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+]');
  await page.waitForTimeout(350);
  say('editor-after-cost-60', await prev());
  await shot(page, 'tactician/d-03-editor-preview-after.png');

  // ---- Defense-side test attack ----
  await clickButton(page, 'Test-attack your network');
  await page.locator('.army').waitFor({ timeout: 5000 });
  say('own-army-default', await page.evaluate(() => {
    // read the visible stepper values, real UI
    return [...document.querySelectorAll('.army-row')].map((r) => r.innerText.split('\n').filter(Boolean).slice(0, 3));
  }));
  await clickButton(page, 'Start raid');
  await waitForRaid(page, 'scout');
  await shot(page, 'tactician/d-04-own-scout.png');
  await autoPlayRaid(page, { maxMs: 32000, speed: 4 });
  await page.waitForFunction(() => window.__pw?.game?.raid?.phase === 'ended', null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(300);
  await shot(page, 'tactician/d-05-own-result.png');
  say('own-result', await page.evaluate(() => ({
    ctx: window.__pw.game.raid?.ctx,
    title: document.querySelector('.result h2')?.innerText,
    result: window.__pw.game.raid?.result,
    lines: [...document.querySelectorAll('.result .result-line')].map((e) => e.innerText),
    panel: document.querySelector('.result')?.innerText,
  })));
} catch (e) {
  say('script-error', String(e?.stack ?? e));
  await shot(page, 'tactician/d-99-error.png').catch(() => {});
}
say('errors', errorSummary(errors));
await close();
