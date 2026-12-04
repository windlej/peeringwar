// verify-combat 01: B6 B7 C1 C18 D6 — Star and Maze with the suggested army + known opening.
// Shortcuts: seeded Core 3 profile; __pw read-only state reads (preview/traceroute/tick). All play via real UI clicks.
import { openGame, readState, clickButton, press, waitForScreen, waitForRaid, clickNode, shot, errorSummary } from '../../lib.mjs';
const say = (t, v) => console.log(`\n### ${t}\n${typeof v === 'string' ? v : JSON.stringify(v, null, 2)}`);
const D = 'verify-combat/';
const { page, errors, close } = await openGame({ seed: { core: 3, credits: 3000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } } });
const extra = () => page.evaluate(() => {
  const r = window.__pw.game.raid; if (!r) return null;
  return { phase: r.phase, tick: r.sim.tick, preview: r.preview ? { border: r.preview.border, n: r.preview.paths.length } : null,
    trace: { armed: r.traceroute.armed, used: r.traceroute.used, path: !!r.traceroute.path, border: r.traceroute.border ?? null } };
});
const pick = async (label) => { await page.locator('.payloads button').filter({ hasText: label }).first().click(); await page.waitForTimeout(60); };
const waitTick = (t) => page.waitForFunction((t) => (window.__pw.game.raid?.sim.tick ?? 1e9) >= t || window.__pw.game.raid?.phase === 'ended', t, { timeout: 60000 });

async function run(key, label, plan) {
  if ((await page.evaluate(() => window.__pw.game.screen)) !== 'map') { await clickButton(page, 'The Map'); await waitForScreen(page, 'map'); }
  await clickButton(page, label);
  await page.getByRole('button', { name: 'Start raid' }).waitFor();
  const dlg = page.locator('.modal').filter({ hasText: 'Start raid' }).first();
  say(`${key} army-dialog (default)`, await dlg.innerText());
  await shot(page, `${D}${key}-01-army-default.png`);
  await clickButton(page, 'Use suggested army');
  say(`${key} army-dialog (after suggest)`, await dlg.innerText());
  await shot(page, `${D}${key}-02-army-suggested.png`);
  await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
  await shot(page, `${D}${key}-03-scout-initial.png`);
  for (const b of [2, 3, 4]) {
    await clickNode(page, b, { settle: 300 });
    const leg = await page.locator('.scout-legend').innerText().catch(() => '(no legend)');
    say(`${key} scout border ${b}`, { legend: leg, ...(await extra()) });
    await shot(page, `${D}${key}-04-scout-border-${b}.png`);
  }
  // HUD controls geometry (C18)
  say(`${key} hud-scout`, await page.evaluate(() => ({
    clock: document.querySelector('.scout-clock')?.textContent,
    payloadGroups: [...document.querySelectorAll('[role=radiogroup]')].map((g) => g.getAttribute('aria-label')),
    hudText: document.querySelector('.hud-bottom')?.innerText,
  })));
  // Traceroute: arm then click west border; previous overlay should clear.
  await press(page, 't'); say(`${key} trace armed`, await extra());
  await shot(page, `${D}${key}-05-trace-armed.png`);
  await clickNode(page, 2, { settle: 350 }); say(`${key} trace done`, await extra());
  await shot(page, `${D}${key}-06-trace-west.png`);
  await clickButton(page, 'Start now'); await waitForRaid(page, 'attack');
  say(`${key} attack start overlays`, await extra());
  await shot(page, `${D}${key}-07-attack-start.png`);
  const t0 = (await extra()).tick;
  // Burst phase
  for (const [lbl, n, b] of plan.burst) { await pick(lbl); for (let i = 0; i < n; i++) { await clickNode(page, b, { settle: 40 }); } }
  await pick('Ping');
  for (let i = 0; i < plan.pings; i++) { await waitTick(t0 + plan.delay + i * 10); await clickNode(page, plan.pingBorder, { settle: 20 }); }
  await page.waitForTimeout(800);
  say(`${key} after deploys`, { state: (await readState(page)).raid, hud: await page.locator('.controls').innerText() });
  await shot(page, `${D}${key}-08-attack-mid.png`);
  const ctrl = await page.evaluate(() => [...document.querySelectorAll('.controls button')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.innerText.replace(/\n/g, ' '), x: Math.round(r.x), w: Math.round(r.width), cls: b.className }; }));
  say(`${key} control geometry`, ctrl);
  await page.evaluate(() => { const r = window.__pw.game.raid; r.speed = 4; }); // speed-up only (F key equivalent)
  await page.waitForFunction(() => window.__pw.game.raid?.phase === 'ended', null, { timeout: 90000 });
  await page.waitForTimeout(700);
  const st = await readState(page);
  say(`${key} RESULT`, st.raid.result);
  say(`${key} result panel`, await page.locator('[role=dialog]').last().innerText());
  await shot(page, `${D}${key}-09-result.png`);
  return st.raid.result;
}

try {
  const ONLY = process.argv[2];
  const star = ONLY === 'maze' ? null : await run('star', '7. Star', { burst: [['SYN', 3, 2], ['Amplifier', 2, 2]], delay: 60, pings: 6, pingBorder: 4 });
  // back to map, battle log
  await page.getByRole('button', { name: 'Back to the Map' }).last().click().catch(() => {});
  await page.waitForTimeout(400);
  const maze = await run('maze', '9. Maze', { burst: [['Amplifier', 4, 3]], delay: 0, pings: 6, pingBorder: 4 });
  say('SUMMARY', { star, maze });
  // Battle log (D6)
  await page.getByRole('button', { name: /Back to the Map|Home/ }).first().click().catch(() => {});
  await page.waitForTimeout(400);
  const scr = await page.evaluate(() => window.__pw.game.screen); say('screen', scr);
  if (scr !== 'home') { await clickButton(page, 'Home').catch(() => {}); await page.waitForTimeout(300); }
  const logBtn = page.getByRole('button', { name: /Battle log/i }).first();
  if (await logBtn.isVisible().catch(() => false)) await logBtn.click();
  await page.waitForTimeout(400);
  await shot(page, `${D}battlelog.png`);
  const sum = page.locator('.battle-sum').first();
  say('battle-sum', { count: await page.locator('.battle-sum').count(), html: await sum.evaluate((e) => e.outerHTML).catch(() => null) });
  await sum.hover().catch(() => {}); await shot(page, `${D}battlelog-hover.png`);
  await sum.click().catch(() => {}); await page.waitForTimeout(300);
  await shot(page, `${D}battlelog-open.png`);
  say('battle detail', await page.locator('.battle-sum').first().evaluate((e) => e.closest('li,article,div')?.innerText).catch(() => null));
} catch (e) { say('ERROR', String(e)); await shot(page, `${D}01-error.png`); }
say('errors', errorSummary(errors));
await close();
