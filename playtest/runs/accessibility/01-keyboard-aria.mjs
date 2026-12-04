// Accessibility persona — keyboard, focus, dialogs, screen-reader semantics.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  openGame, readState, clickButton, waitForScreen, waitForRaid,
  startCampaignRaid, autoPlayRaid, shot, errorSummary,
} from '../../lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const out = { landing: {}, home: {}, editor: {}, map: {}, raid: {}, errors: [] };

const active = (page) => page.evaluate(() => {
  const el = document.activeElement;
  if (!el || el === document.body) return { tag: 'BODY', text: '(focus on document body)' };
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return {
    tag: el.tagName,
    role: el.getAttribute('role'),
    label: el.getAttribute('aria-label'),
    text: ((el.innerText || el.value || '') + '').trim().replace(/\s+/g, ' ').slice(0, 80),
    href: el.getAttribute('href'),
    rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
    outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`,
    inDialog: !!el.closest('[role="dialog"]'),
    tabIndex: el.tabIndex,
    disabled: !!el.disabled,
  };
});

async function tabs(page, n, step = 1) {
  const seen = [];
  for (let i = 0; i < n; i++) {
    await page.keyboard.press(step > 0 ? 'Tab' : 'Shift+Tab');
    await page.waitForTimeout(35);
    seen.push(await active(page));
  }
  return seen;
}
async function tabTo(page, match, max = 40) {
  const seen = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(35);
    const a = await active(page);
    seen.push(a);
    if (a.text && (a.text.includes(match) || (a.label || '').includes(match))) return { a, seen, n: i + 1 };
    if (a.tag === 'BODY') break;
  }
  return { a: seen.at(-1), seen, n: seen.length };
}
const snap = async (page, name) => {
  try {
    const y = await page.locator('body').ariaSnapshot();
    await writeFile(path.join(HERE, `aria-${name}.yml`), y);
    return y;
  } catch (e) { return `ariaSnapshot failed: ${e.message}`; }
};

const landing = await openGame();
const { page: lp, close: closeL } = landing;
await shot(lp, 'accessibility/landing-1440.png');
out.landing.initialFocus = await active(lp);
out.landing.tabSequence = await tabs(lp, 8);
out.landing.aria = await snap(lp, 'landing');
// Activate the first Play control reached purely with Tab/Enter.
let playFocus = null;
for (const a of out.landing.tabSequence) if (/^Play/.test(a.text)) { playFocus = a; break; }
if (playFocus) {
  // Walk to the discovered index by re-opening and tabbing to it.
  await lp.evaluate(() => document.body.focus());
  await lp.goto(lp.url(), { waitUntil: 'networkidle' });
  await lp.waitForTimeout(300);
  let hit = false;
  for (let i = 0; i < 10 && !hit; i++) {
    await lp.keyboard.press('Tab'); await lp.waitForTimeout(35);
    const a = await active(lp);
    if (/^Play/.test(a.text)) {
      out.landing.play = { tabIndex: i + 1, focused: a };
      await shot(lp, 'accessibility/landing-play-focused.png');
      await lp.keyboard.press('Enter');
      await lp.waitForTimeout(600);
      out.landing.afterEnter = { state: await readState(lp), focus: await active(lp), url: lp.url() };
      hit = true;
    }
  }
  if (!hit) out.landing.play = { note: 'Play not reached by Tab within 10 presses' };
} else out.landing.play = { note: 'No Play control in first 8 tabs', seen: out.landing.tabSequence };
await shot(lp, 'accessibility/landing-after-play.png');
await closeL();

// ---------------- seeded Home / editor / map / raid ----------------
const { page, errors, close } = await openGame({ seed: true });
await page.waitForTimeout(300);
await shot(page, 'accessibility/home-1440.png');
out.home.initialFocus = await active(page);
out.home.aria = await snap(page, 'home');
out.home.canvas = await page.evaluate(() => {
  const c = document.querySelector('.stage canvas');
  return c ? {
    tabIndex: c.tabIndex, role: c.getAttribute('role'), ariaLabel: c.getAttribute('aria-label'),
    ariaHidden: c.getAttribute('aria-hidden'), w: Math.round(c.getBoundingClientRect().width), h: Math.round(c.getBoundingClientRect().height),
  } : null;
});
out.home.focusables = await page.evaluate(() => [...document.querySelectorAll('button,a[href],input,select,[tabindex]:not([tabindex="-1"])')]
  .filter((e) => e.offsetParent !== null)
  .map((e) => ((e.getAttribute('aria-label') || e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60)) || e.tagName));

// Help via keyboard hotkey.
await page.keyboard.press('?');
await page.waitForTimeout(350);
out.home.help = { open: !!(await readState(page)).helpOpen, focus: await active(page) };
out.home.help.aria = await snap(page, 'help');
out.home.help.tabFromGotIt = await tabs(page, 3);
await shot(page, 'accessibility/help-focus.png');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
out.home.help.afterEscape = { open: !!(await readState(page)).helpOpen, focus: await active(page) };

// Reach Edit network with Tab only, then Enter.
out.home.tabCount = 0;
const toEdit = await tabTo(page, 'Edit network', 40);
out.home.reachEditNetwork = { tabs: toEdit.n, focus: toEdit.a, seen: toEdit.seen.map((x) => x.text || x.tag).slice(0, 12) };
await page.keyboard.press('Enter');
await waitForScreen(page, 'editor');
await shot(page, 'accessibility/editor-1440.png');
out.editor.afterEnterFocus = await active(page);
out.editor.aria = await snap(page, 'editor');
out.editor.canvas = await page.evaluate(() => {
  const c = document.querySelector('.stage canvas');
  return c ? {
    tabIndex: c.tabIndex, role: c.getAttribute('role'), ariaLabel: c.getAttribute('aria-label'),
    ariaHidden: c.getAttribute('aria-hidden'), w: Math.round(c.getBoundingClientRect().width), h: Math.round(c.getBoundingClientRect().height),
  } : null;
});
out.editor.focusableCount = await page.evaluate(() => [...document.querySelectorAll('button,a[href],input,select,[tabindex]:not([tabindex="-1"])')].filter((e) => e.offsetParent !== null).length);
out.editor.paletteTabs = await tabTo(page, 'Router', 30);

// Number hotkey selects a build tool (keyboard compensation).
await page.keyboard.press('2');
await page.waitForTimeout(150);
out.editor.afterHotkey2 = await page.evaluate(() => ({ tool: window.__pw.game.ed.tool, selected: window.__pw.game.ed.selected }));
// Enter opens test-attack army builder from the editor.
await page.keyboard.press('Enter');
await page.waitForTimeout(400);
out.editor.army = { dialog: await page.getByRole('dialog').count(), ariaModal: await page.getByRole('dialog').getAttribute('aria-modal'), focus: await active(page) };
await shot(page, 'accessibility/editor-army-open.png');
out.editor.army.tabs = await tabs(page, 4);
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
out.editor.army.afterEscape = {
  screen: (await readState(page)).screen,
  dialogCount: await page.getByRole('dialog').count(),
  focus: await active(page),
};
await shot(page, 'accessibility/editor-army-escape.png');
// recover via mouse (shortcut disclosed)
if (await page.getByRole('button', { name: 'Cancel' }).count()) await page.getByRole('button', { name: 'Cancel' }).click();
await page.waitForTimeout(200);
if ((await readState(page)).screen !== 'home') await clickButton(page, 'Peering War: back to the front page').catch(() => {});
await page.waitForTimeout(200);

// Map via Tab only.
if ((await readState(page)).screen !== 'home') { await page.evaluate(() => { window.__pw.game.go('home'); }); await waitForScreen(page, 'home'); }
const toMap = await tabTo(page, 'The Map', 45);
out.home.reachMap = { tabs: toMap.n, focus: toMap.a };
if ((await readState(page)).screen !== 'map') { await page.keyboard.press('Enter'); await waitForScreen(page, 'map'); }
await shot(page, 'accessibility/map-1440.png');
out.map.afterEnterFocus = await active(page);
out.map.aria = await snap(page, 'map');
out.map.cardTabs = await tabs(page, 3);
out.map.focusOnCard = await active(page);
// Enter on the first network card opens ArmyBuilder.
await page.keyboard.press('Enter');
await page.waitForTimeout(400);
out.map.army = { dialogs: await page.getByRole('dialog').count(), focus: await active(page) };
await shot(page, 'accessibility/map-army-open.png');
out.map.army.tabs = await tabs(page, 3);
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
out.map.army.afterEscape = {
  screen: (await readState(page)).screen,
  dialogs: await page.getByRole('dialog').count(),
  focus: await active(page),
};
await shot(page, 'accessibility/map-army-escape.png');
// recover
if (await page.getByRole('button', { name: 'Cancel' }).count()) await page.getByRole('button', { name: 'Cancel' }).click();
await page.waitForTimeout(200);

// Raid: start via harness (mouse), then keyboard-only play attempt.
await startCampaignRaid(page, '1. Porch Light', { army: { ping: 4 } });
await shot(page, 'accessibility/raid-scout-1440.png');
out.raid.scoutFocus = await active(page);
out.raid.aria = await snap(page, 'raid-scout');
out.raid.scoutHud = await page.evaluate(() => {
  const h = document.querySelector('.hud-top')?.getBoundingClientRect();
  const controls = [...document.querySelectorAll('.hud button')].map((b) => ({ name: (b.getAttribute('aria-label') || b.innerText || '').trim().replace(/\s+/g, ' '), rect: ((r) => [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)])(b.getBoundingClientRect()) }));
  return { hudTop: h && [Math.round(h.x), Math.round(h.y), Math.round(h.width), Math.round(h.height)], controls };
});
out.raid.scoutTabs = await tabs(page, 8);
const startNow = await tabTo(page, 'Start now', 20);
out.raid.reachStartNow = { tabs: startNow.n, focus: startNow.a };
if ((await readState(page)).raid?.phase === 'scout') { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
out.raid.afterEnter = { phase: (await readState(page)).raid?.phase, focus: await active(page) };
out.raid.attackTabs = await tabs(page, 8);
await shot(page, 'accessibility/raid-attack-focus.png');
// Pause via keyboard and verify state.
for (let i = 0; i < 12; i++) {
  const a = await active(page);
  if (/Pause/.test(a.text)) break;
  await page.keyboard.press('Tab'); await page.waitForTimeout(35);
}
const pauseFocus = await active(page);
if (/Pause/.test(pauseFocus.text)) { await page.keyboard.press('Enter'); await page.waitForTimeout(250); }
out.raid.pause = { focus: pauseFocus, paused: (await readState(page)).raid?.paused };
// Prove there is no keyboard route to a border router.
out.raid.keyboardDeploy = await page.evaluate(() => ({
  canvasTabIndex: document.querySelector('.stage canvas')?.tabIndex,
  focusableInStage: [...document.querySelectorAll('.stage *')].filter((e) => e.tabIndex >= 0 || ['BUTTON', 'A', 'INPUT'].includes(e.tagName)).length,
  hotkeysInSource: '1/2/3 payload, Space pause, F speed, T traceroute, Enter start (src/ui/App.tsx:181-197); no deploy/select-node key',
}));
out.raid.pausedState = (await readState(page)).raid?.paused;

// Finish the raid with harness clicks, inspect result focus/semantics.
await page.evaluate(() => { const r = window.__pw.game.raid; if (r) { r.paused = false; } });
const end = await autoPlayRaid(page, { maxMs: 45000 });
await page.waitForTimeout(400);
await shot(page, 'accessibility/result-1440.png');
out.raid.result = {
  phase: end.raid?.phase, endReason: end.raid?.result?.endReason, stars: end.raid?.result?.stars,
  focus: await active(page),
  resultDialogs: await page.getByRole('dialog').count(),
  ariaModal: await page.getByRole('dialog').last().getAttribute('aria-modal').catch(() => null),
  tabbable: await page.evaluate(() => [...document.querySelectorAll('.result button')].map((b) => (b.innerText || '').trim())),
};
out.raid.result.aria = await snap(page, 'result');
out.raid.result.tabs = await tabs(page, 3);
out.raid.errors = errorSummary(errors);
out.consoleErrors = errors;
await close();
out.landing.errors = errorSummary(landing.errors);

await writeFile(path.join(HERE, 'keyboard-aria.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2).slice(0, 14000));
