// Round-2 accessibility: keyboard-only journeys, modal focus, aria snapshots, C14.
// Run: PW_SHOTS_DIR=.../playtest/round2/shots PW_REPORTS_DIR=.../playtest/round2/reports \
//      node playtest/round2/runs/accessibility/keyboard-focus.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  openGame, readState, press, shot, waitForScreen, waitForRaid, errorSummary,
} from '../../../lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUNS = HERE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};

const activeInfo = (page) => page.evaluate(() => {
  const a = document.activeElement;
  if (!a) return { tag: 'NONE' };
  const txt = (a.getAttribute?.('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 110);
  const dlg = a.closest?.('[role="dialog"],[role="alertdialog"]');
  return {
    tag: a.tagName, id: a.id || null, cls: typeof a.className === 'string' ? a.className : null,
    text: txt, inDialog: !!dlg, dialogLabel: dlg?.getAttribute('aria-labelledby') || null,
    inMain: !!a.closest?.('main'),
  };
});

/** Press Tab until the focused element's name matches re. Returns every step. */
async function tabUntil(page, re, max = 35, settle = 45) {
  const steps = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(settle);
    const a = await activeInfo(page);
    steps.push(a);
    if (re.test(a.text)) return { found: a, presses: i + 1, steps };
  }
  return { found: null, presses: max, steps };
}

async function aria(page, name) {
  const yaml = await page.locator('body').ariaSnapshot();
  await writeFile(path.join(RUNS, `aria-${name}.yml`), yaml + '\n');
  return yaml;
}

const { page, errors, close } = await openGame({ seed: true, viewport: { width: 1440, height: 900 } });
try {
  await waitForScreen(page, 'home');
  out.home = { focus: await activeInfo(page) };
  const homeAria = await aria(page, 'home');
  out.home.canvas = await page.evaluate(() => {
    const c = document.querySelector('.stage canvas');
    return c ? { role: c.getAttribute('role'), label: c.getAttribute('aria-label'), tabIndex: c.tabIndex } : null;
  });
  out.home.ariaHasBoard = /Your network:/.test(homeAria);
  out.home.ariaHasStatusGroup = /group "Network status"/.test(homeAria) || /Network status/.test(homeAria);

  // ---- C13 + Help trap/restore, opening Help from its button ----
  const toHelp = await tabUntil(page, /Help and controls/, 15);
  out.helpTrigger = toHelp;
  await page.keyboard.press('Enter');
  await sleep(200);
  out.help = { openFocus: await activeInfo(page), open: (await readState(page)).helpOpen };
  const helpTabs = [];
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(60);
    helpTabs.push(await activeInfo(page));
  }
  out.help.tabs = helpTabs;
  out.help.allInside = helpTabs.every((t) => t.inDialog);
  await page.keyboard.press('Escape');
  await sleep(200);
  out.help.afterEscape = { focus: await activeInfo(page), open: (await readState(page)).helpOpen };

  // ---- Screen focus + editor Tab (A1) ----
  const toEdit = await tabUntil(page, /^Edit network$/, 25);
  out.editorEnter = toEdit;
  await page.keyboard.press('Enter');
  await waitForScreen(page, 'editor');
  out.editor = { focus: await activeInfo(page) };
  const editorTabs = [];
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(55);
    editorTabs.push(await activeInfo(page));
  }
  out.editor.tabs = editorTabs;
  out.editor.tabMoved = editorTabs.every((t) => t.tag !== 'BODY');
  out.editor.canvas = await page.evaluate(() => {
    const c = document.querySelector('.stage canvas');
    const r = c?.getBoundingClientRect();
    return c ? { role: c.getAttribute('role'), label: c.getAttribute('aria-label'), tabIndex: c.tabIndex, rect: r && { x: r.x, y: r.y, w: r.width, h: r.height } } : null;
  });
  const edAria = await aria(page, 'editor');
  out.editor.ariaHasBoard = /Network being edited:/.test(edAria);
  await shot(page, 'accessibility/r2-editor-keyboard.png');

  // ---- Map focus, aria, ArmyBuilder trap/Escape/restore (B1), keyboard start ----
  await page.keyboard.press('Escape'); // editor -> home
  await waitForScreen(page, 'home');
  out.home.afterEditorFocus = await activeInfo(page);
  const toMap = await tabUntil(page, /^The Map$/, 20);
  out.mapEnter = toMap;
  await page.keyboard.press('Enter');
  await waitForScreen(page, 'map');
  out.map = { focus: await activeInfo(page) };
  const mapAria = await aria(page, 'map');
  out.map.ariaH1 = /heading "The Map"/.test(mapAria);
  out.map.ariaBadge = /Home LabYou are here/.test(mapAria);
  await shot(page, 'accessibility/r2-map-keyboard.png');

  const toPorch = await tabUntil(page, /1\. Porch Light/, 30);
  out.map.toPorch = toPorch;
  await page.keyboard.press('Enter');
  await sleep(250);
  out.army = { focus: await activeInfo(page), open: (await readState(page)).screen };
  const armyTabs = [];
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(35);
    armyTabs.push(await activeInfo(page));
  }
  out.army.tabs = armyTabs;
  out.army.allInside = armyTabs.every((t) => t.inDialog);
  out.army.escapedTo = armyTabs.filter((t) => !t.inDialog).map((t) => t.text).slice(0, 5);
  await shot(page, 'accessibility/r2-army-focus.png');
  await page.keyboard.press('Escape');
  await sleep(250);
  const afterArmyEsc = await readState(page);
  out.army.afterEscape = {
    screen: afterArmyEsc.screen, dialogOpen: !!afterArmyEsc.menu || (await page.locator('[role="dialog"]').count()) > 0,
    focus: await activeInfo(page),
  };

  // Reopen and start the raid with keyboard only.
  await page.keyboard.press('Enter');
  await sleep(250);
  const toStart = await tabUntil(page, /^Start raid$/, 20);
  out.army.toStart = toStart;
  await page.keyboard.press('Enter');
  await waitForRaid(page, 'scout');
  out.raid = { focus: await activeInfo(page), phase: (await readState(page)).raid.phase };
  const raidAria = await aria(page, 'raid-scout');
  out.raid.ariaHasBoard = /Defending network:/.test(raidAria);
  out.raid.ariaHasBorderList = /group "Preview from a Border Router"/.test(raidAria);
  out.raid.ariaHasH1 = /heading "Raid:/.test(raidAria);
  await shot(page, 'accessibility/r2-raid-scout-keyboard.png');

  // Start early with Enter while focus is on the sr-only h1 (no mouse).
  await page.keyboard.press('Enter');
  await waitForRaid(page, 'attack');
  out.raid.afterEnter = { phase: (await readState(page)).raid.phase, focus: await activeInfo(page) };

  // Tab to the DOM Border Router, then deploy with Enter repeatedly.
  const toBorder = await tabUntil(page, /Border Router/, 12);
  out.raid.toBorder = toBorder;
  const deploys = [];
  for (let i = 0; i < 30; i++) {
    const s = await readState(page);
    if (!s.raid || s.raid.phase === 'ended') break;
    if (s.raid.armyLeft.ping <= 0 && s.raid.armyLeft.syn <= 0 && s.raid.armyLeft.amp <= 0) break;
    await page.keyboard.press('Enter');
    await page.waitForTimeout(850);
    const after = await readState(page);
    deploys.push({
      n: i + 1,
      left: after.raid?.armyLeft,
      stars: after.raid?.stars,
      phase: after.raid?.phase,
      focus: (await activeInfo(page)).text,
    });
    if (after.raid?.phase === 'ended') break;
  }
  out.raid.deploys = deploys;
  out.raid.deployCount = deploys.length;
  out.raid.focusHeldOnBorder = deploys.every((d) => /Border Router/.test(d.focus));

  // Wait for the result (keyboard-only run, no autoPlayRaid).
  for (let i = 0; i < 40; i++) {
    const s = await readState(page);
    if (s.raid?.phase === 'ended') break;
    await page.waitForTimeout(500);
  }
  const ended = await readState(page);
  out.result = {
    phase: ended.raid?.phase, stars: ended.raid?.result?.stars, outage: ended.raid?.result?.outagePct,
    focus: await activeInfo(page),
  };
  const resultAria = await aria(page, 'result');
  out.result.ariaHasTitle = /heading "(Total blackout|Major outage|Outage caused|The lights stayed on)"/.test(resultAria);
  await shot(page, 'accessibility/r2-result-keyboard.png');

  // Tab out of the result to "Back to the Map" and Enter.
  const resultTabs = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(50);
    const a = await activeInfo(page);
    resultTabs.push(a);
    if (/Back to the Map/.test(a.text)) break;
  }
  out.result.tabs = resultTabs;
  await page.keyboard.press('Enter');
  await sleep(350);
  out.final = { screen: (await readState(page)).screen, focus: await activeInfo(page) };
} catch (e) {
  out.fatal = String(e?.stack || e);
} finally {
  out.errors = errorSummary(errors);
  await writeFile(path.join(RUNS, 'keyboard-focus.json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await close();
}
