// Hangs photos on the clothesline and the windowsill in a real browser, takes one down, reloads, and checks the
// saved room. Needs Playwright and a running dev server:
//   TEST_BASE_URL=http://127.0.0.1:5181 node scripts/check-hung-photos-browser.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.TEST_BROWSER,
  args: ['--enable-unsafe-swiftshader'],
});
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5181';
const shots = process.env.SHOT_DIR;
try {
  for (const room of ['woodland', 'beachfront', 'cyberpunk', 'sky-castle']) {
    const context = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'});
    const p = await context.newPage();
    p.setDefaultTimeout(180000);
    await p.routeWebSocket('**', () => {});
    await p.route('**/fixture.html', r => r.fulfill({contentType: 'text/html', body: '<!doctype html>'}));
    await p.goto(base + '/fixture.html');
    await p.evaluate(async room => {
      const {createSeed} = await import('/src/data/seed.ts');
      const {saveState} = await import('/src/lib/storage.ts');
      const s = createSeed();
      s.environment.roomTheme = room;
      s.environment.timeMode = 'day';
      s.environment.musicOn = false;
      s.environment.entryMusic = 'off';
      s.progress.completedTour = true;
      await saveState(s);
      sessionStorage.setItem('ks-tour-done', '1');
    }, room);
    const open = async () => {
      await p.goto(base);
      await p.locator('[data-clock-live="1"]').waitFor();
      await p.getByText('Opening your room').waitFor({state: 'hidden'});
      await p.waitForTimeout(1500);
    };
    /** Screen position of one spot's click area: the invisible plane inside the `Hung_Photos` group. */
    const spot = n =>
      p.evaluate(async n => {
        const url = performance
          .getEntriesByType('resource')
          .find(e => e.name.includes('/@react-three_fiber.js')).name;
        const {_roots} = await import(url);
        const state = [..._roots.values()][0].store.getState();
        const areas = [];
        state.scene.getObjectByName('Hung_Photos').traverse(o => {
          if (o.isMesh && o.material.opacity === 0) areas.push(o);
        });
        const v = areas[n].getWorldPosition(state.camera.position.clone()).project(state.camera);
        const r = state.gl.domElement.getBoundingClientRect();
        return {x: r.x + ((v.x + 1) * r.width) / 2, y: r.y + ((1 - v.y) * r.height) / 2};
      }, n);
    p.evaluate(async () => (await (await import('/src/lib/storage.ts')).loadState()).hungPhotos);
    const done = p.getByRole('button', {name: 'Return to room from hung photos'});
    await open();

    // The Room menu opens the line too, for keyboards and for anyone who has not spotted it.
    await p.locator('.ks-room-menu > summary').click();
    await p.getByRole('tab', {name: 'Collections'}).click();
    await p.getByRole('button', {name: 'Hang photos'}).click();
    await done.click();
    await done.waitFor({state: 'hidden'});
    await p.waitForTimeout(1500);

    // The clothesline: hang two photos, then take one down.
    let at = await spot(0);
    await p.mouse.click(at.x, at.y);
    await done.waitFor();
    await p.waitForTimeout(1200);
    await p.getByRole('button', {name: 'Hang a photo on spot 3'}).click();
    await p.getByRole('button', {name: 'Hang photograph 1', exact: true}).click();
    await p.getByRole('button', {name: 'Take down photo 3'}).waitFor();
    await p.getByRole('button', {name: 'Hang a photo on spot 1'}).click();
    await p.getByRole('button', {name: 'Hang photograph 2', exact: true}).click();
    await p.getByRole('button', {name: 'Take down photo 1'}).waitFor();
    await p.waitForTimeout(800);
    if (shots) await p.screenshot({path: `${shots}/hung-line-${room}.png`});
    if (shots) {
      await p.getByRole('button', {name: 'Hang a photo on spot 2'}).click();
      await p.screenshot({path: `${shots}/hung-pick-${room}.png`});
      await p.getByRole('button', {name: 'Hang a photo on spot 2'}).click();
    }
    await p.getByRole('button', {name: 'Take down photo 1'}).click();
    await p.getByRole('button', {name: 'Hang a photo on spot 1'}).waitFor();
    await done.click();
    await done.waitFor({state: 'hidden'});
    await p.waitForTimeout(1500);

    // The windowsill: a photo straight from the device.
    at = await spot(6);
    await p.mouse.click(at.x, at.y);
    await done.waitFor();
    await p.waitForTimeout(1200);
    await p.getByRole('button', {name: 'Hang a photo on spot 2'}).click();
    await p.getByLabel('Choose a new photo to hang').setInputFiles({
      name: 'test.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aOioAAAAASUVORK5CYII=',
        'base64',
      ),
    });
    await p.getByRole('button', {name: 'Take down photo 2'}).waitFor();
    if (shots) await p.screenshot({path: `${shots}/hung-sill-${room}.png`});
    await done.click();
    await done.waitFor({state: 'hidden'});
    await p.waitForTimeout(1500);

    const check = async () => {
      const state = await p.evaluate(async () => await (await import('/src/lib/storage.ts')).loadState());
      const ids = state.archive.map(a => a.id);
      assert.deepEqual(state.hungPhotos.line.map(Boolean), [false, false, true, false, false]);
      assert.deepEqual(state.hungPhotos.sill.map(Boolean), [false, true, false]);
      for (const id of [...state.hungPhotos.line, ...state.hungPhotos.sill])
        assert.ok(id === null || ids.includes(id));
    };
    await check();
    await open();
    await check();
    if (shots) await p.screenshot({path: `${shots}/hung-room-${room}.png`});

    // A visitor sees the line and its pegs, but no photos and no way to change them.
    await p.locator('.ks-room-menu > summary').click();
    await p.getByRole('button', {name: 'Room settings'}).click();
    await p.getByRole('button', {name: 'Privacy', exact: true}).click();
    await p.getByLabel('See your room as').selectOption('friend');
    await p.waitForTimeout(800);
    const visitor = await p.evaluate(async () => {
      const url = performance
        .getEntriesByType('resource')
        .find(e => e.name.includes('/@react-three_fiber.js')).name;
      const {_roots} = await import(url);
      let pictures = 0,
        areas = 0;
      [..._roots.values()][0].store
        .getState()
        .scene.getObjectByName('Hung_Photos')
        .traverse(o => {
          if (o.isMesh && o.material.map) pictures++;
          if (o.isMesh && o.material.opacity === 0) areas++;
        });
      return {pictures, areas};
    });
    assert.deepEqual(visitor, {pictures: 0, areas: 0});
    console.log(
      `PASS ${room}: hang from archive, take down, hang from device, saved, kept after reload, hidden from visitors.`,
    );
    await context.close();
  }
} finally {
  await browser.close();
}
