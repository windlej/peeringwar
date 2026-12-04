// TACTICIAN — control: the harness's paced every-border autoplay on Star and Maze.
import { openGame, readState, clickButton, startCampaignRaid, autoPlayRaid, shot, errorSummary } from '../../lib.mjs';
const say = (tag, v) => console.log(`\n### ${tag}\n${JSON.stringify(v, null, 2)}`);
const { page, errors, close } = await openGame({
  seed: { core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } },
});
try {
  await clickButton(page, 'The Map');
  await page.waitForFunction(() => window.__pw?.game?.screen === 'map');
  for (const [label, file] of [['7. Star', 'f-01-autoplay-star'], ['9. Maze', 'f-02-autoplay-maze']]) {
    await page.getByRole('button', { name: new RegExp(label.replace('.', '\\.')) }).first().scrollIntoViewIfNeeded();
    await clickButton(page, label);
    await page.locator('.army').waitFor({ timeout: 8000 });
    await page.waitForTimeout(500);
    await shot(page, `tactician/${file}-army.png`);
    await clickButton(page, 'Start raid');
    await page.waitForFunction(() => window.__pw?.game?.raid?.phase === 'scout', null, { timeout: 8000 });
    await autoPlayRaid(page, { maxMs: 36000, speed: 4, shift: false });
    await page.waitForFunction(() => window.__pw?.game?.raid?.phase === 'ended', null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(300);
    await shot(page, `tactician/${file}.png`);
    say(file, await page.evaluate(() => {
      const r = window.__pw.game.raid;
      return {
        setupArmy: r?.setup?.army,
        result: r?.result,
        lines: [...document.querySelectorAll('.result .result-line')].map((e) => e.innerText),
        strikes: r?.inputs?.reduce((m, i) => { if (i.kind === 'deploy') m[i.payload] = (m[i.payload] ?? 0) + 1; return m; }, {}),
      };
    }));
    await clickButton(page, 'Back to the Map');
    await page.waitForFunction(() => window.__pw?.game?.screen === 'map');
  }
} catch (e) {
  say('script-error', String(e?.stack ?? e));
  await shot(page, 'tactician/f-99-error.png').catch(() => {});
}
say('errors', errorSummary(errors));
await close();
