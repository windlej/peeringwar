// VERIFY-BREAK 08 — B10: in the attack phase at 720x450 (and other widths), does the raid HUD overlap the brand or the Help button?
import { openGame, clickButton, waitForScreen, waitForRaid, errorSummary, shot } from '../../lib.mjs';
for (const vp of [{ width: 720, height: 450 }, { width: 960, height: 600 }, { width: 1280, height: 720 }, { width: 1440, height: 900 }]) {
  const { page, errors, close } = await openGame({ seed: { core: 5, credits: 10000, raidsPlayed: 3, best: { porch: 3 } }, viewport: vp });
  await clickButton(page, 'The Map'); await waitForScreen(page, 'map');
  await clickButton(page, '1. Porch Light'); await clickButton(page, 'Start raid'); await waitForRaid(page, 'scout');
  await clickButton(page, 'Start now'); await waitForRaid(page, 'attack');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const q = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), right: Math.round(b.right), bottom: Math.round(b.bottom) }; };
    const hud = document.querySelector('.hud-top');
    const help = document.querySelector('button[aria-label="Help and controls"]');
    const brand = [...document.querySelectorAll('body *')].find((e) => e.children.length === 0 && e.innerText?.trim() === 'Peering War');
    const hb = q(help); const top = hb && document.elementFromPoint((hb.x + hb.right) / 2, (hb.y + hb.bottom) / 2);
    const ov = (a, b) => !!a && !!b && a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom;
    return { hud: q(hud), help: hb, brand: q(brand), helpHitIsHelp: top === help || help?.contains(top), helpHitEl: top?.className?.toString().slice(0, 40), hudOverlapsBrand: ov(q(hud), q(brand)), hudOverlapsHelp: ov(q(hud), hb) };
  });
  // Click the Help button at its centre: does it open?
  await page.getByRole('button', { name: 'Help and controls' }).click({ timeout: 2000 }).catch((e) => { r.helpClickErr = String(e.message).split('\n')[0].slice(0, 120); });
  await page.waitForTimeout(200);
  r.helpOpened = await page.evaluate(() => !!document.querySelector('[role="dialog"][aria-labelledby="help-h"]'));
  console.log(JSON.stringify({ vp, ...r }));
  if (vp.width === 960) await shot(page, 'verify-break/b10-960x600-attack.png');
  console.log(errorSummary(errors));
  await close();
}
