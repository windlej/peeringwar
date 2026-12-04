// TACTICIAN — positive control for link-cost routing in sandbox (Ring preset).
import { openGame, readState, clickButton, press, clickNode, clickTile, shot, errorSummary } from '../../lib.mjs';

const say = (tag, v) => console.log(`\n### ${tag}\n${JSON.stringify(v, null, 2)}`);
const { page, errors, close } = await openGame({ seed: true, path: '/?sandbox' });
try {
  await page.waitForTimeout(500);
  say('sandbox-start', await readState(page));
  const screen = await page.evaluate(() => window.__pw?.game?.screen);
  if (screen !== 'editor') await page.evaluate(() => window.__pw.game.go('editor'));
  await press(page, 'Escape');
  await page.waitForTimeout(200);
  await shot(page, 'tactician/e-01-sandbox-editor.png');
  // Load the Ring preset from the editor's Bases list (exact text, not the Peering War logo).
  await page.getByRole('button', { name: 'Ring', exact: true }).click();
  await page.waitForTimeout(300);
  await press(page, 'r');
  await clickNode(page, 2, { settle: 350 });
  const prev = () => page.evaluate(() => {
    const e = window.__pw?.game?.ed;
    const l = e?.selected?.type === 'link' ? e.layout.links.find((x) => x.id === e.selected.id) : null;
    return {
      selected: e?.selected, cost: l?.cost,
      paths: e?.preview?.paths?.map((p) => ({ profile: p.profile, targets: p.targetNodes, targetLinks: p.targetLinks, edges: p.edges.map((x) => `${x.from}>${x.to}`) })),
    };
  });
  say('ring-before', await prev());
  await shot(page, 'tactician/e-02-ring-before.png');
  // fwW-r1 midpoint: fwW centre (10,22), r1 centre (15,15) -> (12.5,18.5)
  await clickTile(page, 12.5, 18.5, { settle: 250 });
  say('ring-selected', await prev());
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+]');
  await page.waitForTimeout(350);
  say('ring-after-cost-60', await prev());
  await shot(page, 'tactician/e-03-ring-after.png');
} catch (e) {
  say('script-error', String(e?.stack ?? e));
  await shot(page, 'tactician/e-99-error.png').catch(() => {});
}
say('errors', errorSummary(errors));
await close();
