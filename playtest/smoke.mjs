// Smoke test for the playtest harness. Run: node playtest/smoke.mjs
import { openGame, readState, clickButton, waitForScreen, startCampaignRaid, autoPlayRaid, shot, errorSummary, saveReport } from './lib.mjs';

const run = await openGame({ seed: true });
const { page, errors } = run;
try {
  let st = await readState(page);
  console.log('start:', st.screen, 'core', st.core, 'credits', st.credits);

  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await shot(page, 'smoke-map.png');

  await startCampaignRaid(page, '1. Porch Light');
  await shot(page, 'smoke-raid-scout.png');
  st = await readState(page);
  console.log('raid:', st.raid?.phase, 'borders', st.raid?.targets.filter((n) => n.kind === 'border').map((n) => n.id));

  st = await autoPlayRaid(page);
  console.log('ended:', st.raid?.phase, 'stars', st.raid?.result?.stars, 'outage', st.raid?.result?.outagePct, 'credits', st.credits);
  await shot(page, 'smoke-result.png');

  const report = [
    '# Harness smoke test',
    '',
    `- start screen: ${st.screen}`,
    `- raid result: ${JSON.stringify(st.raid?.result)}`,
    `- credits after: ${st.credits}`,
    '',
    '## Browser errors',
    errorSummary(errors),
  ].join('\n');
  console.log(await saveReport('_smoke.md', report));
} catch (e) {
  console.error('SMOKE FAILED:', e);
  await shot(page, 'smoke-failure.png').catch(() => {});
  console.error(errorSummary(errors));
  process.exitCode = 1;
} finally {
  await run.close();
}
