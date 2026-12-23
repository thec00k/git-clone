// Each room's tray offers only that room's drawn stickers, and stickers already on a page still draw.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url),
  {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5178';
const output = process.env.QA_ARTIFACT_DIR;
if (output) fs.mkdirSync(output, {recursive: true});
const browser = await chromium.launch({
  headless: true,
  ...(process.env.TEST_BROWSER ? {executablePath: process.env.TEST_BROWSER} : {}),
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const rooms = process.argv.slice(2);
  for (const room of rooms.length ? rooms : ['woodland', 'beachfront', 'cyberpunk', 'sky-castle']) {
    const context = await browser.newContext({
      viewport: {width: 1440, height: 1000},
      reducedMotion: 'reduce',
    });
    const p = await context.newPage();
    p.setDefaultTimeout(45000);
    const errors = [];
    // three.js shader warm-up can throw in a headless browser; that is the room, not the stickers.
    p.on('pageerror', e => /three\.module/.test(e.stack ?? '') || errors.push(e.message));
    const button = name => p.getByRole('button', {name, exact: true});
    await context.route('**/asset-fixture.html', r =>
      r.fulfill({contentType: 'text/html', body: '<!doctype html><title>Sticker tray check</title>'}),
    );
    await p.goto(base + '/asset-fixture.html');
    const expected = await p.evaluate(async room => {
      const {createSeed} = await import('/src/data/seed.ts');
      const {saveState} = await import('/src/lib/storage.ts');
      const {ROOM_STICKERS} = await import('/src/lib/stickerPacks.ts');
      const {stickerLabel} = await import('/src/lib/stationery.ts');
      const s = createSeed();
      s.environment.roomTheme = room;
      s.environment.entryMusic = 'off';
      s.environment.musicOn = false;
      s.ownedRoomThemes = ['woodland', 'beachfront', 'cyberpunk', 'sky-castle'];
      s.progress.completedTour = true;
      // Stickers from before this change: an emoji, a snow-set drawing and a tide-pool drawing.
      const page = s.books[0].pages[0];
      ['★', 'keepsake:snow-cabin', 'keepsake:conch'].forEach((glyph, i) =>
        page.elements.push({
          id: `old-${i}`,
          type: 'sticker',
          glyph,
          x: 18 + i * 22,
          y: 84,
          w: 16,
          rotation: 0,
          z: 90 + i,
        }),
      );
      await saveState(s);
      sessionStorage.setItem('ks-tour-done', '1');
      return ROOM_STICKERS[room].map(g => `Add sticker ${stickerLabel(g)}`);
    }, room);
    await p.goto(base + '/?time=day');
    await button('Take a seat').click();
    await p.locator('[data-workbench=editing]').waitFor();
    const old = p.locator('.ks-workbench-pages .ks-sticker-surface');
    await old.first().waitFor();
    // The open book can draw a page more than once (the live page and its turning copy).
    const copies = (await old.count()) / 3;
    assert.ok(Number.isInteger(copies) && copies >= 1, 'stickers already on the page still draw');
    assert.match(await old.first().textContent(), /★/);
    await button('Stickers').click();
    const tray = p.locator('.ks-sticker-tray-grid button');
    await tray.first().waitFor();
    assert.deepEqual(await tray.evaluateAll(all => all.map(b => b.getAttribute('aria-label'))), expected);
    assert.equal(
      await p.locator('.ks-sticker-tray-grid button:not(:has(svg))').count(),
      0,
      'no emoji in the tray',
    );
    await tray.first().click();
    await tray.nth(1).click();
    await p.waitForFunction(
      n => document.querySelectorAll('.ks-workbench-pages .ks-sticker-surface').length === n,
      copies * 5,
    );
    if (output) await p.screenshot({path: path.join(output, `${room}-sticker-tray.png`)});
    assert.deepEqual(errors, []);
    console.log(`PASS ${room}: ${expected.length} room stickers in the tray, older stickers still drawn.`);
    await context.close();
  }
} finally {
  await browser.close();
}
