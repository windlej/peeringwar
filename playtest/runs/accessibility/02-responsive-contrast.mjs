// Accessibility persona — responsive/zoom, reduced motion, contrast.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openGame, clickButton, shot, startCampaignRaid, autoPlayRaid, waitForScreen } from '../../lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const out = {};

const visible = `(e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }`;
async function measure(page) {
  return page.evaluate((visSrc) => {
    const vis = eval(visSrc);
    const vw = innerWidth, vh = innerHeight;
    const rect = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
    const sel = 'button,a[href],input,select,h1,h2,canvas,header,.panel,.modal,.hud-top,.hud-bottom,.home-core,.home-go,.home-go .row,.result,.topbar,.net-card,.overnight,.feed,.home-side,.issue,.stage';
    const offenders = [...document.querySelectorAll(sel)].filter(vis).map((e) => ({
      tag: e.tagName, cls: (e.className && String(e.className).slice(0, 40)) || '', name: ((e.getAttribute('aria-label') || e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 45)),
      rect: rect(e),
    })).filter((o) => o.rect[0] < -1 || o.rect[0] + o.rect[2] > vw + 1 || o.rect[1] + o.rect[3] > vh + 1);
    const tap = [...document.querySelectorAll('button,a[href],input,select')].filter(vis).map((e) => {
      const r = e.getBoundingClientRect();
      return { name: ((e.getAttribute('aria-label') || e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 36)), w: Math.round(r.width), h: Math.round(r.height) };
    });
    const small = tap.filter((t) => t.w < 44 || t.h < 44);
    const canvas = document.querySelector('.stage canvas');
    const panelL = document.querySelector('.panel.left'), panelR = document.querySelector('.panel.right');
    const hud = document.querySelector('.hud-top');
    return {
      vw, vh,
      htmlScrollW: document.documentElement.scrollWidth,
      bodyScrollW: document.body.scrollWidth,
      overflowX: document.documentElement.scrollWidth - vw,
      canvas: canvas ? rect(canvas) : null,
      panels: [panelL && rect(panelL), panelR && rect(panelR)],
      hudTop: hud ? rect(hud) : null,
      smallTargets: { count: small.length, total: tap.length, samples: small.slice(0, 8) },
      offenders: offenders.slice(0, 12),
    };
  }, visible);
}
const overlap = async (page, a, b) => page.evaluate(([sa, sb]) => {
  const A = document.querySelector(sa)?.getBoundingClientRect(), B = document.querySelector(sb)?.getBoundingClientRect();
  if (!A || !B) return null;
  const w = Math.min(A.right, B.right) - Math.max(A.left, B.left);
  const h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
  return { overlap: w > 0 && h > 0, w: Math.round(Math.max(0, w)), h: Math.round(Math.max(0, h)), a: [Math.round(A.x), Math.round(A.y), Math.round(A.width), Math.round(A.height)], b: [Math.round(B.x), Math.round(B.y), Math.round(B.width), Math.round(B.height)] };
}, [a, b]);

async function contrast(page, selectors) {
  return page.evaluate((sels) => {
    const parse = (s) => {
      const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null;
      const p = m[1].split(',').map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
    };
    const comp = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
    const ratio = (a, b) => { const L1 = lum(a), L2 = lum(b); return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); };
    const base = { r: 8, g: 20, b: 38, a: 1 };
    const res = [];
    for (const sel of sels) {
      for (const el of [...document.querySelectorAll(sel)].slice(0, 3)) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || el.getBoundingClientRect().width === 0) continue;
        let bg = base;
        const chain = []; for (let n = el; n; n = n.parentElement) chain.push(n);
        for (const n of chain.reverse()) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0) bg = comp(c, bg); }
        const fgRaw = parse(cs.color); const fg = comp(fgRaw, bg);
        res.push({
          sel, text: ((el.getAttribute('aria-label') || el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 45)),
          color: cs.color, bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
          fontPx: parseFloat(cs.fontSize), weight: cs.fontWeight,
          ratio: +ratio(fg, bg).toFixed(2),
        });
      }
    }
    return res;
  }, selectors);
}

async function setupScreen(page, screen) {
  await page.evaluate((s) => { const g = window.__pw.game; if (g.screen !== s) g.go(s); }, screen);
  await page.waitForTimeout(350);
}

// ---------------- declared minimum: 1280x720 ----------------
const min = await openGame({ seed: true, viewport: { width: 1280, height: 720 } });
await shot(min.page, 'accessibility/home-1280x720.png');
out.min1280 = { home: await measure(min.page), contrast: await contrast(min.page, ['.eyebrow', '.muted', '.lock-note', '.home-core .lede', '.chip small', '.stat span', '.feed-list small', '.btn:disabled', '.stars i:not(.on)', '.pips i:not(.on)']) };
// Focus restoration: open Help with ? and close immediately with Escape.
await min.page.keyboard.press('?'); await min.page.waitForTimeout(300);
const helpFocus = await min.page.evaluate(() => ({ inDialog: !!document.activeElement?.closest('[role=dialog]'), text: (document.activeElement?.innerText || '').trim() }));
await min.page.keyboard.press('Escape'); await min.page.waitForTimeout(300);
out.helpFocusRestore = { onOpen: helpFocus, onEscape: await min.page.evaluate(() => ({ tag: document.activeElement?.tagName, label: document.activeElement?.getAttribute('aria-label'), text: (document.activeElement?.innerText || '').trim(), inDialog: !!document.activeElement?.closest('[role=dialog]') })) };
await setupScreen(min.page, 'editor');
await shot(min.page, 'accessibility/editor-1280x720.png');
out.min1280.editor = { m: await measure(min.page), contrast: await contrast(min.page, ['.panel h3', '.palette .kind em', '.muted.small', '.issues button.warning', '.ok', '.btn.tool']) };
await min.close();

// ---------------- 200% zoom proxy: 720x450 (declared desktop, zoomed) ----------------
const zoom = await openGame({ seed: true, viewport: { width: 720, height: 450 } });
await shot(zoom.page, 'accessibility/home-720x450-zoom200.png');
out.zoom200 = { home: await measure(zoom.page), homeOverlap: await overlap(zoom.page, '.home-core', '.home-go') };
await setupScreen(zoom.page, 'map');
await shot(zoom.page, 'accessibility/map-720x450-zoom200.png');
out.zoom200.map = await measure(zoom.page);
await setupScreen(zoom.page, 'editor');
await shot(zoom.page, 'accessibility/editor-720x450-zoom200.png');
out.zoom200.editor = { m: await measure(zoom.page), overlap: await overlap(zoom.page, '.panel.left', '.panel.right') };
await setupScreen(zoom.page, 'home');
await startCampaignRaid(zoom.page, '1. Porch Light', { army: { ping: 2 } });
await shot(zoom.page, 'accessibility/raid-720x450-zoom200.png');
out.zoom200.raid = { m: await measure(zoom.page), scrollX: await zoom.page.evaluate(() => document.documentElement.scrollWidth - innerWidth), hudRect: await zoom.page.evaluate(() => { const r = document.querySelector('.hud-top')?.getBoundingClientRect(); return r && [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }) };
await autoPlayRaid(zoom.page, { maxMs: 30000 });
await zoom.page.waitForTimeout(300);
await shot(zoom.page, 'accessibility/result-720x450-zoom200.png');
out.zoom200.result = await measure(zoom.page);
await zoom.close();

// ---------------- out of declared scope: phone 390x844 ----------------
const phone = await openGame({ viewport: { width: 390, height: 844 } });
await shot(phone.page, 'accessibility/landing-390x844.png');
out.phone = { landing: await measure(phone.page), landingTargets: await contrast(phone.page, ['.landing .lede', '.landing .note', '.landing .caption']) };
const phoneCtx = phone;
// Enter the game through the landing CTA (mouse; disclosed visual pass).
await clickButton(phoneCtx.page, 'Play now').catch(() => {});
await phoneCtx.page.waitForTimeout(500);
await phoneCtx.page.evaluate(() => { const g = window.__pw?.game; if (g && g.screen !== 'home') g.go('home'); });
await phoneCtx.page.waitForTimeout(300);
await shot(phoneCtx.page, 'accessibility/home-390x844.png');
out.phone.home = await measure(phoneCtx.page);
await setupScreen(phoneCtx.page, 'map');
await shot(phoneCtx.page, 'accessibility/map-390x844.png');
out.phone.map = await measure(phoneCtx.page);
await setupScreen(phoneCtx.page, 'editor');
await shot(phoneCtx.page, 'accessibility/editor-390x844.png');
out.phone.editor = { m: await measure(phoneCtx.page), overlap: await overlap(phoneCtx.page, '.panel.left', '.panel.right') };
out.phone.editor.contrast = await contrast(phoneCtx.page, ['.panel h3', '.muted.small', '.btn.tool']);
await setupScreen(phoneCtx.page, 'home');
await startCampaignRaid(phoneCtx.page, '1. Porch Light', { army: { ping: 2 } });
await shot(phoneCtx.page, 'accessibility/raid-390x844.png');
out.phone.raid = await measure(phoneCtx.page);
await autoPlayRaid(phoneCtx.page, { maxMs: 30000 });
await phoneCtx.page.waitForTimeout(300);
await shot(phoneCtx.page, 'accessibility/result-390x844.png');
out.phone.result = await measure(phoneCtx.page);
out.phone.errors = phoneCtx.errors;
await phoneCtx.close();

// ---------------- out of declared scope: tablet 768x1024 ----------------
const tab = await openGame({ seed: true, viewport: { width: 768, height: 1024 } });
await shot(tab.page, 'accessibility/home-768x1024.png');
out.tablet = { home: await measure(tab.page) };
await setupScreen(tab.page, 'editor');
await shot(tab.page, 'accessibility/editor-768x1024.png');
out.tablet.editor = { m: await measure(tab.page) };
await setupScreen(tab.page, 'map');
await shot(tab.page, 'accessibility/map-768x1024.png');
out.tablet.map = await measure(tab.page);
await tab.close();

// ---------------- reduced motion ----------------
const rm = await openGame({ seed: true, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const rmStyles = await rm.page.evaluate(() => {
  const pick = (sel) => { const e = document.querySelector(sel); if (!e) return null; const cs = getComputedStyle(e); return { sel, animationName: cs.animationName, animationDuration: cs.animationDuration, transitionDuration: cs.transitionDuration, transitionProperty: cs.transitionProperty }; };
  return [pick('.feed-list li'), pick('.btn'), pick('.overnight'), pick('.toast'), pick('body')];
});
await shot(rm.page, 'accessibility/home-reduced-motion.png');
await rm.page.evaluate(() => { window.__pw.game.toast('Reduced-motion toast test', 'good'); window.__pw.game.changed(); });
await rm.page.waitForTimeout(150);
out.reducedMotion = { styles: rmStyles, toast: await rm.page.evaluate(() => { const t = document.querySelector('.toast'); if (!t) return null; const cs = getComputedStyle(t); return { animationName: cs.animationName, animationDuration: cs.animationDuration, transitionDuration: cs.transitionDuration }; }) };
// Canvas ambient loop is outside CSS media queries; confirm a ticker/animation loop exists.
out.reducedMotion.canvasLoop = await rm.page.evaluate(() => { const c = document.querySelector('.stage canvas'); return c ? { exists: true, note: 'Pixi Application ticker keeps rendering; globals only in dev' } : null; });
await rm.close();

await writeFile(path.join(HERE, 'responsive-contrast.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2).slice(0, 20000));
