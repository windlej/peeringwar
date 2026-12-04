// D10 re-check: pause a BUSY raid (squads on the board / saturated entry cable) so the
// ambient pulse is actually visible, then pixel-diff the canvas under both motion settings.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import {
  openGame, readState, clickNode, shot, waitForRaid, startCampaignRaid, errorSummary,
} from '../../../lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};

for (const mode of ['reduce', 'no-preference']) {
  const g = await openGame({ seed: true, reducedMotion: mode });
  try {
    await startCampaignRaid(g.page, '1. Porch Light');
    await g.page.getByRole('button', { name: /Start now/ }).click();
    await waitForRaid(g.page, 'attack');
    const st = await readState(g.page);
    const border = st.raid.targets.find((n) => n.kind === 'border').id;
    for (let i = 0; i < 4; i++) { await clickNode(g.page, border, { settle: 80 }); await sleep(80); }
    await sleep(1300); // let a tick land the squads and saturate the entry cable
    await g.page.getByRole('button', { name: /^Pause/ }).click();
    await sleep(300);
    out[mode] = await g.page.evaluate(() => ({
      mediaReduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
      stageReduced: window.__pw.stage.reducedMotion,
      tick: window.__pw.game.raid.sim.tick,
      paused: window.__pw.game.raid.paused,
      saturated: window.__pw.game.raid.sim.links.filter((l) => l.saturated).length,
      units: window.__pw.game.raid.sim.units.length,
      nodesDark: window.__pw.game.raid.sim.nodes.filter((n) => !n.alive || n.breached).length,
    }));
    await g.page.evaluate(() => {
      document.querySelectorAll('.topbar, .hud, .toasts').forEach((e) => { e.style.visibility = 'hidden'; });
    });
    const bufs = [];
    const hashes = [];
    for (let i = 0; i < 3; i++) {
      const b = await g.page.locator('.stage canvas').screenshot();
      bufs.push(b);
      hashes.push(createHash('sha256').update(b).digest('hex').slice(0, 16));
      await sleep(800);
    }
    let d01 = null, d12 = null;
    if (bufs[0].length === bufs[1].length) d01 = bufs[0].reduce((n, v, i) => n + (v !== bufs[1][i] ? 1 : 0), 0);
    if (bufs[1].length === bufs[2].length) d12 = bufs[1].reduce((n, v, i) => n + (v !== bufs[2][i] ? 1 : 0), 0);
    out[mode].hashes = hashes;
    out[mode].identical01 = bufs[0].equals(bufs[1]);
    out[mode].identical12 = bufs[1].equals(bufs[2]);
    out[mode].diffBytes01 = d01;
    out[mode].diffBytes12 = d12;
    out[mode].sizes = bufs.map((b) => b.length);
    out[mode].errors = errorSummary(g.errors);
    await shot(g.page, `accessibility/r2-motion-busy-${mode}.png`);
  } finally { await g.close(); }
}

await writeFile(path.join(HERE, 'motion-busy.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
