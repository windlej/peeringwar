// QA verification for the UI clarity pass: criteria C (keyboard-only deploy) and D (star numbers
// agree across Home, The Map and the top bar; Core gate copy; income copy; repeat payout).
// Exits non-zero on any failed check.
//
// Usage (dev server on PW_BASE, default http://localhost:5199):
//   PW_SHOTS_DIR=/tmp/x PW_REPORTS_DIR=/tmp/y node playtest/runs/verify-legibility/verify.mjs
import { openGame, readState, clickButton, waitForScreen, waitForRaid, shot, errorSummary } from '../../lib.mjs';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

const armyLeft = (page) => page.evaluate(() => window.__pw.game.armyLeft('ping'));
const deployedUnits = (page) => page.evaluate(() => {
  const r = window.__pw.game.raid;
  return { inputs: r.inputs.filter((i) => i.kind === 'deploy').length, tick: r.sim.tick };
});
const focused = (page) => page.evaluate(() => {
  const el = document.activeElement;
  return el ? { tag: el.tagName, cls: el.className, text: (el.innerText || el.getAttribute('aria-label') || '').trim() } : null;
});

/** Tab forward until the focused element matches, up to `max` presses. Returns presses used or -1. */
async function tabTo(page, pred, max = 60) {
  for (let i = 1; i <= max; i++) {
    await page.keyboard.press('Tab');
    const f = await focused(page);
    if (f && pred(f)) return i;
  }
  return -1;
}

// ------------------------------------------------------------------ C: keyboard-only deploy
async function verifyKeyboardDeploy() {
  const run = await openGame({ seed: true });
  const { page } = run;
  try {
    // Home → primary action → army dialog → Start raid, all by keyboard.
    await page.evaluate(() => document.activeElement?.blur());
    const n1 = await tabTo(page, (f) => /^Attack: Porch Light/.test(f.text));
    check('C: Home primary action reachable by Tab', n1 > 0, `${n1} Tab presses`);
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Start raid' }).waitFor({ timeout: 5000 });
    const n2 = await tabTo(page, (f) => /^Start raid/.test(f.text), 30);
    check('C: army dialog "Start raid" reachable by Tab', n2 > 0, `${n2} Tab presses`);
    await page.keyboard.press('Enter');
    await waitForRaid(page, 'scout');

    // Scout: banner + Begin attack label; no "Start now".
    const banner = await page.locator('#raid-banner').innerText();
    check('C: scout phase banner says nothing is sent', /Scouting — nothing is sent yet/.test(banner), banner);
    check('C: "Begin attack" button present', await page.getByRole('button', { name: /Begin attack/ }).isVisible());
    check('C: no "Start now" anywhere', (await page.getByText(/Start now/).count()) === 0);

    // Border button in scout = preview; Enter on it must NOT start the attack or send anything.
    await page.evaluate(() => document.activeElement?.blur());
    const nb = await tabTo(page, (f) => /border-btn/.test(f.cls));
    check('C: border button reachable by Tab in scout', nb > 0, `${nb} Tab presses`);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    let st = await readState(page);
    check('C: Enter on border button while scouting previews (stays in scout)', st.raid.phase === 'scout', `phase=${st.raid.phase}`);

    // Begin attack by keyboard.
    await page.evaluate(() => document.activeElement?.blur());
    const nbegin = await tabTo(page, (f) => /Begin attack/.test(f.text));
    check('C: Begin attack reachable by Tab', nbegin > 0, `${nbegin} Tab presses`);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    st = await readState(page);
    check('C: Enter on Begin attack starts the attack', st.raid.phase === 'attack', `phase=${st.raid.phase}`);
    await page.evaluate(() => { window.__pw.game.raid.paused = true; window.__pw.game.changed(); });
    await page.waitForTimeout(150);
    const f0 = await focused(page);
    check('C: focus moves to a border button after Begin attack', /border-btn/.test(f0?.cls ?? ''), JSON.stringify(f0));
    const attackBanner = await page.locator('#raid-banner').innerText();
    check('C: phase banner while paused/attack is present', attackBanner.length > 0, attackBanner);
    await page.evaluate(() => { window.__pw.game.raid.paused = false; window.__pw.game.changed(); });
    await page.waitForTimeout(100);
    const attackBanner2 = await page.locator('#raid-banner').innerText();
    check('C: attack banner documents Shift+click', /Attack started/.test(attackBanner2) && /Shift\+click sends five/.test(attackBanner2), attackBanner2);
    const hint = await page.locator('.hud .hint').innerText();
    check('C: visible hint documents Shift+click and Shift+Enter', /Shift\+click/.test(hint) && /Shift\+Enter/.test(hint), hint);
    await shot(page, 'verify-C-attack-start.png');

    // Tab from a blank focus to the border button, Enter sends exactly one squad.
    const left0 = await armyLeft(page);
    await page.evaluate(() => document.activeElement?.blur());
    const nb2 = await tabTo(page, (f) => /border-btn/.test(f.cls));
    check('C: border button reachable by Tab in attack', nb2 > 0, `${nb2} Tab presses`);
    const label = (await focused(page)).text;
    check('C: border button label says it sends a squad', /^Send squad from Border Router 2/.test(label), label);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
    const left1 = await armyLeft(page);
    check('C: Enter sends one squad', left1 === left0 - 1, `${left0} → ${left1}`);

    // Shift+Enter sends five (capped at squads left).
    await page.keyboard.press('Shift+Enter');
    await page.waitForTimeout(250);
    const left2 = await armyLeft(page);
    const want = Math.max(0, left1 - 5);
    check('C: Shift+Enter sends five (capped at squads left)', left2 === want, `${left1} → ${left2} (want ${want})`);
    const d = await deployedUnits(page);
    check('C: deploy inputs recorded for every squad', d.inputs === left0 - left2, `${d.inputs} deploy inputs`);

    // 0-left state is explicit.
    await page.waitForTimeout(300);
    const banner0 = await page.locator('#raid-banner').innerText();
    const payTxt = await page.locator('.hud .pay').first().innerText();
    const btnTxt = await page.locator('.hud .border-btn').first().innerText();
    check('C: 0-left banner', /^0 squads left/.test(banner0), banner0);
    check('C: payload button shows "0 squads left"', /0 squads left/.test(payTxt), payTxt.replace(/\n/g, ' '));
    check('C: border button shows no squads left', /no squads left/.test(btnTxt), btnTxt.replace(/\n/g, ' '));
    await shot(page, 'verify-C-zero-left.png');
    check('C: no console/page errors', run.errors.length === 0, errorSummary(run.errors));
  } finally {
    await run.close();
  }
}

// ------------------------------------------------------------------ D: star numbers agree
const chipStars = async (page) => {
  const t = await page.locator('.chip').filter({ hasText: 'total' }).first().innerText();
  const m = t.match(/(\d+)\s*total/);
  return m ? Number(m[1]) : NaN;
};

async function verifyStars(label, seed, expect) {
  const run = await openGame({ seed });
  const { page } = run;
  try {
    await waitForScreen(page, 'home');
    const body = await page.locator('body').innerText();
    const homeCount = await page.locator('.home .progress .count').first().innerText();
    const pipsOn = await page.locator('.home .progress .pips i.on').count();
    const pipsAll = await page.locator('.home .progress .pips i').count();
    const top = await chipStars(page);
    check(`D[${label}]: Home progress text`, homeCount === expect.home, `"${homeCount}"`);
    check(`D[${label}]: Home pips match`, pipsOn === expect.pips && pipsAll === expect.need, `${pipsOn}/${pipsAll}`);
    check(`D[${label}]: top bar lifetime total`, top === expect.total, `${top}`);
    check(`D[${label}]: no "of 9" on Home`, !/of 9/.test(body));
    if (expect.gate) check(`D[${label}]: Home shows "${expect.gate}"`, body.includes(expect.gate));
    const income = await page.locator('.chip.revenue').innerText().catch(() => '');
    check(`D[${label}]: income chip not "/h of N"`, !/\/h of/.test(income), income.replace(/\n/g, ' '));
    await shot(page, `verify-D-${label}-home.png`);

    await clickButton(page, 'The Map');
    await waitForScreen(page, 'map');
    const mbody = await page.locator('body').innerText();
    check(`D[${label}]: no "of 9" on The Map`, !/of 9/.test(mbody));
    check(`D[${label}]: Map chapter line uses Home's number`, mbody.includes(expect.home), expect.home);
    if (expect.gate) check(`D[${label}]: Map shows "${expect.gate}"`, mbody.includes(expect.gate));
    const mtop = await chipStars(page);
    check(`D[${label}]: top bar on Map equals top bar on Home`, mtop === top, `${mtop}`);
    // Sum of the visible star glyphs on Map cards equals the lifetime total.
    const cardStars = await page.locator('.net-card .stars i.on').count();
    check(`D[${label}]: Map card stars sum to the top-bar total`, cardStars === expect.total, `${cardStars}`);
    if (expect.repeatCard) {
      check(`D[${label}]: Map card shows repeat payout`, mbody.includes(expect.repeatCard), expect.repeatCard);
    }
    await shot(page, `verify-D-${label}-map.png`);

    if (expect.armyRepeat) {
      await clickButton(page, '1. Porch Light');
      await page.getByRole('button', { name: 'Start raid' }).waitFor({ timeout: 5000 });
      const dlg = await page.locator('.modal.army').innerText();
      check(`D[${label}]: army dialog shows repeat payout before replaying`, dlg.includes(expect.armyRepeat), expect.armyRepeat);
      check(`D[${label}]: army dialog counts squads with units`, /4 squads \(20 Pings\)/.test(dlg));
      await shot(page, `verify-D-${label}-army.png`);
    }
    check(`D[${label}]: no console/page errors`, run.errors.length === 0, errorSummary(run.errors));
  } finally {
    await run.close();
  }
}

try {
  await verifyKeyboardDeploy();
} catch (e) {
  check('C: script ran to completion', false, String(e?.stack ?? e));
}
const cases = [
  ['fresh', true, { home: '0 of 5★ toward Core 2', pips: 0, need: 5, total: 0, gate: 'Core 2 unlocks at 5★ + ₵250' }],
  ['porch3', { best: { porch: 3 } }, { home: '3 of 5★ toward Core 2', pips: 3, need: 5, total: 3, gate: 'Core 2 unlocks at 5★ + ₵250', repeatCard: 'Replay pays ₵9 per star', armyRepeat: 'a repeat 3★ pays ₵27' }],
  ['core1-full', { best: { porch: 3, doors: 3, watch: 3 } }, { home: '5 of 5★ toward Core 2', pips: 5, need: 5, total: 9, gate: 'Core 2 unlocks at 5★ + ₵250' }],
  ['core2', { core: 2, credits: 0, best: { porch: 3, doors: 3, watch: 3, closed: 1 } }, { home: '1 of 6★ toward Core 3', pips: 1, need: 6, total: 10, gate: 'Core 3 unlocks at 6★ + ₵600' }],
];
for (const [label, seed, expect] of cases) {
  try {
    await verifyStars(label, seed, expect);
  } catch (e) {
    check(`D[${label}]: script ran to completion`, false, String(e?.stack ?? e));
  }
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log('FAILED:\n' + failed.map((f) => `  - ${f.name}: ${f.detail}`).join('\n'));
  process.exit(1);
}
