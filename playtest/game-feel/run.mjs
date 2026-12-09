// Game-feel playtest pass (docs/design/GAME_FEEL_LOG.md, Phase 5). Shortcuts are disclosed inline.
// Run: npm run playtest:server, then node playtest/game-feel/run.mjs
import { openGame, readState, clickButton, startCampaignRaid, autoPlayRaid, shot, errorSummary, waitForScreen, press } from '../lib.mjs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const VP = { width: 1280, height: 720 };
const log = [];
const note = (s) => { console.log(s); log.push(s); };
const S = (page, name) => page.screenshot({ path: path.join(HERE, name) });

const wait = (page, ms) => page.waitForTimeout(ms);
async function fxStats(page) {
  return page.evaluate(() => ({ ...(window.__pw?.stage?.fxStats ?? {}) }));
}
/** Average frame time over `ms` via rAF (headless SwiftShader: indicative only). */
async function fps(page, ms = 2000) {
  return page.evaluate((ms) => new Promise((res) => {
    const t0 = performance.now(); let n = 0; let worst = 0; let last = t0;
    const f = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else res({ fps: Math.round((n * 1000) / (t - t0)), worstMs: Math.round(worst) }); };
    requestAnimationFrame(f);
  }), ms);
}
async function endRaid(page) {
  for (let i = 0; i < 120; i++) { const s = await readState(page); if (s.raid?.phase === 'ended') break; await wait(page, 500); }
  await wait(page, 2600); // the end moment + star reveal
}

// 1. Landing (true first visit)
{
  const { page, errors, close } = await openGame({ viewport: VP });
  await wait(page, 1200);
  await S(page, '01-landing.png');
  note(`landing: errors ${errorSummary(errors)}`);
  await close();
}

// 2. First raid: Porch Light (seeded Core 1 profile)
{
  const { page, errors, close } = await openGame({ seed: true, viewport: VP });
  await S(page, '02-home-core1.png');
  await startCampaignRaid(page, /Porch Light/);
  await S(page, '03-porch-scout.png');
  await page.getByRole('button', { name: /Begin attack/ }).first().click();
  await wait(page, 300);
  // Hover the border to show the path preview, then send squads through the real canvas.
  const b = await page.evaluate(() => { const p = window.__pw.stage.nodeScreen(2); const r = window.__pw.stage.app.canvas.getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; });
  await page.mouse.move(b.x, b.y);
  await wait(page, 300);
  await S(page, '04-porch-hover-preview.png');
  for (let i = 0; i < 4; i++) { await page.mouse.click(b.x, b.y); await wait(page, 1000); }
  await S(page, '05-porch-swarm.png');
  await wait(page, 4000);
  await S(page, '06-porch-mid.png');
  await page.evaluate(() => { window.__pw.game.raid.speed = 4; });
  await endRaid(page);
  await S(page, '07-porch-result.png');
  const st = await readState(page);
  note(`porch: ${st.raid?.result?.stars?.count}★ ${st.raid?.result?.outageBp / 100}% · errors ${errorSummary(errors)}`);
  await close();
}

// 3. Core 3: Star (SYN + Amplifier opening, played through the API for exact timing: shortcut)
{
  const { page, errors, close } = await openGame({ seed: { core: 3, credits: 2000, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3 } }, viewport: VP });
  await startCampaignRaid(page, /Star/);
  await page.getByRole('button', { name: /Begin attack/ }).first().click();
  await page.evaluate(() => {
    const g = window.__pw.game; const r = g.raid;
    r.payload = 'syn'; for (let i = 0; i < 3; i++) g.deploy(2, 1);
    r.payload = 'amp'; for (let i = 0; i < 2; i++) g.deploy(2, 1);
  });
  await wait(page, 2500);
  await S(page, '08-star-syn-amp.png');
  await wait(page, 4000);
  await S(page, '09-star-lockon-cut.png');
  for (let i = 0; i < 6; i++) { await page.evaluate(() => { const g = window.__pw.game; g.raid.payload = 'ping'; g.deploy(4, 1); }); await wait(page, 1000); }
  await S(page, '10-star-pings.png');
  await page.evaluate(() => { window.__pw.game.raid.speed = 4; });
  await endRaid(page);
  await S(page, '11-star-result.png');
  const st = await readState(page);
  note(`star: ${st.raid?.result?.stars?.count}★ · errors ${errorSummary(errors)}`);
  await close();
}

// 4. Core 5: Detour with LSA + Frag, then Busy Signal HTTP, then Backbone with Port Scan + DNS Amp (sandbox for every Op)
{
  const { page, errors, close } = await openGame({ seed: { core: 5, credits: 5000, best: Object.fromEntries(['porch','doors','watch','closed','knock','hidden','star','ring','maze','bump','ecmp','fronts'].map((k) => [k, 2])) }, viewport: VP });
  await clickButton(page, 'The Map');
  await waitForScreen(page, 'map');
  await wait(page, 800);
  await S(page, '12-map-core5.png');
  await page.mouse.wheel(0, 2000);
  await wait(page, 500);
  await S(page, '13-map-bonus.png');
  await startCampaignRaid(page, /Detour/);
  await S(page, '14-detour-builder-or-scout.png');
  await page.getByRole('button', { name: /Begin attack/ }).first().click();
  await wait(page, 200);
  // Arm LSA through the army bar hotkey, hover the corridor cable (preview), click to cast.
  await page.keyboard.press('q');
  const mid = await page.evaluate(() => { const st = window.__pw.stage; const a = st.nodeScreen(10), b = st.nodeScreen(11); const r = st.app.canvas.getBoundingClientRect(); return { x: r.left + (a.x + b.x) / 2, y: r.top + (a.y + b.y) / 2 }; });
  await page.mouse.move(mid.x, mid.y);
  await wait(page, 400);
  await S(page, '15-detour-lsa-preview.png');
  await page.mouse.click(mid.x, mid.y);
  await wait(page, 600);
  await S(page, '16-detour-lsa-cast.png');
  await page.evaluate(() => { const g = window.__pw.game; g.raid.payload = 'frag'; g.deploy(2, 2); });
  for (let i = 0; i < 12; i++) { await page.evaluate(() => { const g = window.__pw.game; g.raid.payload = 'ping'; g.deploy(2, 1); }); await wait(page, 1000); }
  await S(page, '17-detour-frag-pings.png');
  note(`detour fps (full army on board): ${JSON.stringify(await fps(page))} · fxStats ${JSON.stringify(await fxStats(page))}`);
  await page.evaluate(() => { window.__pw.game.raid.speed = 4; });
  await endRaid(page);
  await S(page, '18-detour-result.png');
  const st = await readState(page);
  note(`detour: ${st.raid?.result?.stars?.count}★ ${st.raid?.result?.outageBp / 100}% · errors ${errorSummary(errors)}`);
  await close();
}

// 5. Sandbox Backbone: a full 70 Gbps Core 5 army + Port Scan + DNS Amp Burst (perf + Op visuals)
{
  const { page, errors, close } = await openGame({ path: '/?sandbox', viewport: VP });
  await wait(page, 1000);
  // Shortcut: start the raid through the game API (the sandbox's network picker is the editor's).
  const started = await page.evaluate(async () => {
    const g = window.__pw.game;
    const mod = await import('/@id/@peeringwar/sim').catch(() => null);
    const net = mod?.CAMPAIGN?.find((c) => c.key === 'backbone');
    if (!net) return false;
    g.loadLayout(net.layout, 'Backbone');
    g.startRaid({ ping: 8, http: 2, frag: 2, slowloris: 2 }, { kind: 'range' }, { portscan: 1, dnsamp: 1, lsa: 1 });
    return true;
  });
  note(`sandbox backbone started: ${started}`);
  if (started) {
    await page.getByRole('button', { name: /Begin attack/ }).first().click().catch(() => page.evaluate(() => window.__pw.game.beginAttack()));
    await page.evaluate(() => {
      const g = window.__pw.game; const r = g.raid;
      r.payload = 'slowloris'; g.deploy(2, 2); r.payload = 'frag'; g.deploy(4, 2); r.payload = 'http'; g.deploy(3, 2);
      r.payload = 'ping'; g.deploy(2, 4); g.deploy(4, 4);
    });
    await wait(page, 1500);
    note(`backbone fps (full army): ${JSON.stringify(await fps(page, 3000))} · fxStats ${JSON.stringify(await fxStats(page))}`);
    await S(page, '19-backbone-full-army.png');
    // Port Scan at the centre, DNS Amp next to DNS 60 (through game.cast: shortcut for exact aim).
    await page.evaluate(() => { const g = window.__pw.game; g.armOp('portscan'); g.cast({ x: 22000, y: 18000 }); });
    await wait(page, 700);
    await S(page, '20-backbone-portscan.png');
    await page.evaluate(() => { const g = window.__pw.game; const w = g.raid.sim.world; const i = w.idx.get(60); g.armOp('dnsamp'); g.cast({ x: w.cx[i], y: w.cy[i] }); });
    await wait(page, 600);
    await S(page, '21-backbone-dnsamp.png');
    note(`backbone after Ops fps: ${JSON.stringify(await fps(page))} · fxStats ${JSON.stringify(await fxStats(page))}`);
    await page.evaluate(() => { window.__pw.game.raid.speed = 4; });
    await endRaid(page);
    await S(page, '22-backbone-result.png');
  }
  note(`sandbox: errors ${errorSummary(errors)}`);
  await close();
}

// 6. Home collect + Core reveal (seeded profile with pending revenue; reveal through upgradeCore)
{
  const now = Date.now();
  const { page, errors, close } = await openGame({ seed: { core: 3, credits: 3000, revenue: { pending: 140, at: now }, best: { porch: 3, doors: 3, watch: 3, closed: 3, knock: 3, hidden: 3, star: 2, ring: 2, maze: 2 } }, viewport: VP });
  await wait(page, 1200);
  await S(page, '23-home-alive.png');
  const collect = page.getByRole('button', { name: /Collect/ }).first();
  if (await collect.isVisible().catch(() => false)) { await collect.click(); await wait(page, 350); await S(page, '24-home-collect.png'); }
  await page.evaluate(() => window.__pw.game.upgradeCore());
  await wait(page, 600);
  await S(page, '25-reveal-core4-early.png');
  await wait(page, 2200);
  await S(page, '26-reveal-core4.png');
  note(`home/reveal: errors ${errorSummary(errors)}`);
  await close();
}

// 7. Reduced motion + keyboard play (Porch Light via the DOM Border Router list)
{
  const { page, errors, close } = await openGame({ seed: true, viewport: VP, reducedMotion: 'reduce' });
  await startCampaignRaid(page, /Porch Light/);
  await press(page, 'Enter'); // begin attack
  await wait(page, 300);
  const btn = page.locator('.hud .border-list .border-btn').first();
  const focused = await btn.evaluate((el) => document.activeElement === el).catch(() => false);
  note(`keyboard: first border button focused after Enter: ${focused}`);
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Enter'); await wait(page, 1000); }
  await S(page, '27-reduced-motion-raid.png');
  const sent = await page.evaluate(() => window.__pw.game.raid.inputs.filter((i) => i.kind === 'deploy').length);
  note(`keyboard: squads sent with Enter: ${sent}`);
  await page.evaluate(() => { window.__pw.game.raid.speed = 4; });
  await endRaid(page);
  await S(page, '28-reduced-motion-result.png');
  note(`reduced motion: fxStats ${JSON.stringify(await fxStats(page))} · errors ${errorSummary(errors)}`);
  await close();
}

await writeFile(path.join(HERE, 'run-log.txt'), log.join('\n') + '\n');
