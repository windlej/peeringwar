// Independent check of the round-2 "Help grew past the viewport" regression.
import { openGame, press, readState, shot } from '../../../lib.mjs';

for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
  const run = await openGame({ seed: true, viewport });
  const { page } = run;
  try {
    await press(page, '?');
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"][aria-labelledby="help-h"]');
      const got = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Got it');
      const r = dlg?.getBoundingClientRect();
      const g = got?.getBoundingClientRect();
      return {
        dialog: r && { top: r.top, bottom: r.bottom, h: r.height },
        scrollHeight: dlg?.scrollHeight, clientHeight: dlg?.clientHeight,
        gotIt: g && { top: g.top, bottom: g.bottom },
        viewportH: innerHeight,
        gotVisible: !!g && g.top >= 0 && g.bottom <= innerHeight,
      };
    });
    console.log(JSON.stringify({ viewport, ...m }));
    await shot(page, `verify/help-${viewport.width}x${viewport.height}.png`);
  } finally {
    await run.close();
  }
}
