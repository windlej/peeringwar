// verify-combat 02: art-director items (C15 C16 D2 C17 D3 D7) at 1440x900 and 1280x720,
// C11 (test attack on own network), C12 (Fortress / Fail Open scout labels).
// Shortcuts: seeded profiles (Core 3 for art; Core 5 for C12); __pw read-only reads; autoPlayRaid (uses __pw to set payload/speed) for the C11 test attack.
import { openGame, readState, clickButton, press, waitForScreen, waitForRaid, startCampaignRaid, autoPlayRaid, shot, errorSummary } from '../../lib.mjs';
const say = (t, v) => console.log(`\n### ${t}\n${typeof v === 'string' ? v : JSON.stringify(v, null, 2)}`);
const D = 'verify-combat/';
const allErr = [];
const geo = (page, sels) => page.evaluate((sels) => Object.fromEntries(sels.map((s) => {
  const e = document.querySelector(s); if (!e) return [s, null];
  const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
  return [s, { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), fs: cs.fontSize, text: e.innerText?.slice(0, 80) }];
})), sels);

for (const [w, h] of [[1440, 900], [1280, 720]]) {
  const tag = `${w}`;
  // Landing (D3)
  {
    const { page, errors, close } = await openGame({ viewport: { width: w, height: h } });
    await page.waitForTimeout(1200);
    await shot(page, `${D}${tag}-landing-hero.png`);
    await shot(page, `${D}${tag}-landing-full.png`, { fullPage: true });
    say(`${tag} landing CTAs`, await page.evaluate(() => [...document.querySelectorAll('button, a')].filter((b) => /play/i.test(b.textContent)).map((b) => ({ t: b.textContent.trim(), cls: b.className, y: Math.round(b.getBoundingClientRect().y + scrollY), bg: getComputedStyle(b).backgroundColor }))));
    // sample section backgrounds down the page for the muddy-grey fade
    say(`${tag} landing sections`, await page.evaluate(() => [...document.querySelectorAll('section, header, footer')].map((s) => ({ c: s.className, y: Math.round(s.getBoundingClientRect().y + scrollY), h: Math.round(s.getBoundingClientRect().height), bg: getComputedStyle(s).backgroundColor, bgi: getComputedStyle(s).backgroundImage.slice(0, 120) }))));
    allErr.push(...errors); await close();
  }
  const { page, errors, close } = await openGame({ viewport: { width: w, height: h }, seed: { core: 3, credits: 4820, best: { porch: 3, doors: 2, watch: 3, closed: 3, knock: 2, hidden: 1 }, revealed: 7, raidsPlayed: 9 } });
  await waitForScreen(page, 'home'); await page.waitForTimeout(600);
  await shot(page, `${D}${tag}-home.png`);
  say(`${tag} home geometry`, { canvas: await page.evaluate(() => { const st = window.__pw.stage; const b = document.querySelector('.stage canvas').getBoundingClientRect(); const pts = window.__pw.game.ed.layout.nodes.map((n) => st.nodeScreen(n.id)).filter(Boolean); const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y); return { canvas: { w: b.width, h: b.height }, networkBBox: { w: Math.round(Math.max(...xs) - Math.min(...xs)), h: Math.round(Math.max(...ys) - Math.min(...ys)) }, scale: st.cam.scale }; }),
    els: await geo(page, ['h1', 'h2', '.core', '.home-core', '.status', '.home-status', 'button.btn.primary']),
    headings: await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3')].map((e) => ({ t: e.innerText.slice(0, 40), fs: getComputedStyle(e).fontSize, y: Math.round(e.getBoundingClientRect().y) }))),
    attackAndStatus: await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /^Attack|Watch/.test(b.innerText)).map((b) => { const r = b.getBoundingClientRect(); return { t: b.innerText.slice(0, 30), x: Math.round(r.x), y: Math.round(r.y), parentText: b.parentElement?.innerText.slice(0, 160) }; })) });
  // Help (D7)
  await page.getByRole('button', { name: 'Help and controls' }).click(); await page.waitForTimeout(300);
  await shot(page, `${D}${tag}-help.png`);
  say(`${tag} help`, await page.evaluate(() => { const d = document.querySelector('[role=dialog]'); return { kbd: d.querySelectorAll('kbd').length, headings: [...d.querySelectorAll('h2,h3')].map((e) => e.innerText), scrollH: d.scrollHeight, clientH: d.clientHeight, middots: (d.innerText.match(/·/g) || []).length }; }));
  const help = page.locator('[role=dialog]').first();
  await help.evaluate((d) => { const s = d.querySelector('.modal-body, .help-body') || d; s.scrollTop = s.scrollHeight; d.scrollTop = d.scrollHeight; });
  await page.waitForTimeout(200); await shot(page, `${D}${tag}-help-bottom.png`);
  await press(page, 'Escape');
  // Editor (C17)
  await clickButton(page, 'Edit network'); await waitForScreen(page, 'editor'); await page.waitForTimeout(700);
  await shot(page, `${D}${tag}-editor.png`);
  await page.locator('.palette button').filter({ hasText: 'Firewall' }).first().click().catch(() => {});
  const noc = await page.evaluate(() => window.__pw.stage.nodeScreen(1));
  const box = await page.locator('.stage canvas').first().boundingBox();
  await page.mouse.move(box.x + noc.x, box.y + noc.y); await page.waitForTimeout(350);
  await shot(page, `${D}${tag}-editor-ghost-noc.png`);
  say(`${tag} editor`, await page.evaluate(() => { const st = window.__pw.stage; const b = document.querySelector('.stage canvas').getBoundingClientRect(); const pts = window.__pw.game.ed.layout.nodes.map((n) => st.nodeScreen(n.id)); const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y); return { canvas: { w: Math.round(b.width), h: Math.round(b.height) }, bbox: { w: Math.round(Math.max(...xs) - Math.min(...xs)), h: Math.round(Math.max(...ys) - Math.min(...ys)) }, scale: st.cam.scale, toasts: window.__pw.game.toasts.map((t) => t.text), ghostText: [...document.querySelectorAll('.ghost-reason, .ghost, [class*=ghost]')].map((e) => e.innerText) }; }));
  await page.mouse.click(box.x + noc.x, box.y + noc.y); await page.waitForTimeout(300);
  say(`${tag} editor refused toast`, (await readState(page)).toasts);
  await shot(page, `${D}${tag}-editor-refused.png`);
  await press(page, 'Escape');
  await clickButton(page, 'Done', { exact: true }); await waitForScreen(page, 'home');
  // Map (C16 D2)
  await clickButton(page, 'The Map'); await waitForScreen(page, 'map'); await page.waitForTimeout(700);
  await shot(page, `${D}${tag}-map.png`);
  await page.locator('.chapter.locked').first().scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(300);
  await shot(page, `${D}${tag}-map-locked.png`);
  say(`${tag} map`, await page.evaluate(() => ({
    emptyStar: (() => { const e = document.querySelector('.stars i:not(.on)'); if (!e) return null; const cs = getComputedStyle(e); return { color: cs.color, stroke: cs.webkitTextStrokeColor, strokeW: cs.webkitTextStrokeWidth, bg: getComputedStyle(e.closest('.net-card')).backgroundColor, emptyMarkVar: getComputedStyle(document.documentElement).getPropertyValue('--empty-mark') }; })(),
    lockedCards: [...document.querySelectorAll('.net-card:disabled')].slice(0, 3).map((c) => ({ text: c.innerText.replace(/\n/g, ' | '), aria: c.getAttribute('aria-label'), svg: !!c.querySelector('.lock svg') })),
    h1: [...document.querySelectorAll('h1,h2')].map((e) => e.innerText).slice(0, 4),
  })));
  // C11: test attack on own network (desktop only)
  if (w === 1440) {
    say('map buttons', await page.evaluate(() => [...document.querySelectorAll('button')].slice(0, 6).map((b) => b.innerText.trim())));
    await page.getByRole('button', { name: /Back to your network|Your network|Home/ }).first().click();
    await waitForScreen(page, 'home');
    await page.waitForTimeout(300);
    const atk = page.getByRole('button', { name: /^Attack/ }).first();
    say('C11 attack button', await atk.innerText().catch(() => 'missing'));
    await atk.click(); await page.waitForTimeout(400);
    const sr = page.getByRole('button', { name: 'Start raid' });
    if (await sr.isVisible().catch(() => false)) { await shot(page, `${D}c11-army.png`); await sr.click(); }
    await waitForRaid(page, 'scout');
    say('C11 raid ctx', (await readState(page)).raid.ctx);
    const st = await autoPlayRaid(page, { maxMs: 90000 });
    await page.waitForTimeout(800);
    say('C11 result', st.raid?.result);
    say('C11 result panel', await page.locator('[role=dialog]').last().innerText());
    await shot(page, `${D}c11-result.png`);
    const fix = page.getByRole('button', { name: 'Fix my network' });
    if (await fix.isVisible().catch(() => false)) { await fix.click(); await page.waitForTimeout(600); say('C11 after Fix', { screen: (await readState(page)).screen, sel: (await readState(page)).selected, toasts: (await readState(page)).toasts }); await shot(page, `${D}c11-fix.png`); }
    else say('C11 fix button', 'not visible');
  }
  allErr.push(...errors); await close();
}
// C12: Core 5 Fortress / Fail Open scout
{
  const best = Object.fromEntries(['porch', 'doors', 'watch', 'closed', 'knock', 'hidden', 'star', 'ring', 'maze', 'bump', 'ecmp', 'fronts'].map((k) => [k, 3]));
  const { page, errors, close } = await openGame({ seed: { core: 5, credits: 9000, best, revealed: 13 } });
  await waitForScreen(page, 'home');
  for (const [lbl, key] of [['13. Fortress', 'fortress'], ['14. Fail Open', 'failopen']]) {
    await startCampaignRaid(page, lbl);
    await page.waitForTimeout(600);
    await shot(page, `${D}c12-${key}-scout.png`);
    say(`C12 ${key} hint`, await page.locator('.hud .hint').innerText());
    await page.getByRole('button', { name: 'Back to the Map' }).last().click(); await waitForScreen(page, 'map');
  }
  allErr.push(...errors); await close();
}
say('errors', errorSummary(allErr));
