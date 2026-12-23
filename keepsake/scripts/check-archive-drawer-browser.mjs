// The archive drawer in the 3D room: open it, run a pointer across the tabs, pull a folder out, pick a photograph
// from its film strip, put the folder back and shut the drawer. Needs `npm run dev -- --port 5181` (or
// TEST_BASE_URL) and Playwright. Software WebGL draws only a few frames a second, so the waits are long.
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
try {
  const context = await browser.newContext({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'});
  const p = await context.newPage();
  p.setDefaultTimeout(120000);
  await p.routeWebSocket('**', () => {});
  await p.route('**/fixture.html', r => r.fulfill({contentType: 'text/html', body: '<!doctype html>'}));
  await p.goto(base + '/fixture.html');
  const seeded = await p.evaluate(async () => {
    const {createSeed} = await import('/src/data/seed.ts');
    const {saveState} = await import('/src/lib/storage.ts');
    const {archiveFiles} = await import('/src/lib/archiveFiles.ts');
    const s = createSeed();
    s.environment.musicOn = false;
    s.environment.entryMusic = 'off';
    s.progress.completedTour = true;
    await saveState(s);
    sessionStorage.setItem('ks-tour-done', '1');
    return {
      photos: s.archive.length,
      files: archiveFiles(s).map(f => ({id: f.id, name: f.name, count: f.count})),
    };
  });
  const saved = () =>
    p.evaluate(async () => {
      const {loadState} = await import('/src/lib/storage.ts');
      const s = await loadState();
      return {photos: s.archive.length, favourites: s.archive.filter(a => a.favorite).length};
    });
  const before = await saved();
  assert.equal(seeded.files[0].id, 'all');
  assert.equal(seeded.files[1].id, 'favorites');
  assert.ok(seeded.files.length > 3, 'the sample room has named folders');

  await p.goto(base);
  await p.locator('[data-clock-live="1"]').waitFor();
  const room = p.locator('.ks-room3d');
  const hud = p.locator('.ks-drawer-hud');
  const chosen = () => hud.locator('strong').textContent();
  const startCam = await room.getAttribute('data-cam');

  // Opening the files stays in the room: the drawer slides out and the camera steps over it.
  await p.locator('[data-open-archive]').evaluate(b => b.click());
  await hud.waitFor();
  assert.equal(await room.getAttribute('data-archive-open'), '1');
  assert.equal(await p.locator('.ks-in-room').count(), 0, 'no page is laid over the room');
  await p.waitForFunction(from => document.querySelector('.ks-room3d')?.dataset.cam !== from, startCam);
  await p.waitForTimeout(2500);
  assert.equal(await chosen(), 'All');

  /** Where on the screen the tab of folder `n` is drawn right now. */
  const tabPoint = n =>
    p.evaluate(async n => {
      const url = performance
        .getEntriesByType('resource')
        .find(e => e.name.includes('/@react-three_fiber.js')).name;
      const {_roots} = await import(url);
      const state = [..._roots.values()][0].store.getState();
      const folder = state.scene.getObjectByName('ks_archive_folders').children[n + 1];
      const tab = folder.children[folder.children.length - 1].children[0];
      // A point in the upper half of the tab, which shows above the tab in front of it in a full drawer.
      const v = tab.localToWorld(tab.position.clone().set(0, 0.012, 0.003)).project(state.camera);
      const r = state.gl.domElement.getBoundingClientRect();
      return {x: r.x + ((v.x + 1) * r.width) / 2, y: r.y + ((1 - v.y) * r.height) / 2};
    }, n);

  // The tab under the pointer is the folder that comes up, going back through the drawer and forward again.
  const indexes = seeded.files.map((_, i) => i);
  const order = [...indexes.filter(i => i % 2), ...indexes.filter(i => i % 2 === 0).reverse()];
  for (const n of order) {
    const at = await tabPoint(n);
    await p.mouse.move(at.x, at.y, {steps: 4});
    await p.waitForFunction(
      name => document.querySelector('.ks-drawer-hud strong')?.textContent === name,
      seeded.files[n].name,
    );
  }

  // The arrow keys step one folder, and stop at the ends.
  await p.mouse.move(5, 300);
  assert.equal(await chosen(), 'All');
  await p.keyboard.press('ArrowDown');
  assert.equal(await chosen(), 'All');
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('ArrowUp');
  assert.equal(await chosen(), seeded.files[2].name);

  // Clicking the tab pulls that folder out, and its photographs come out as film strips.
  const target = seeded.files.findIndex(f => f.id !== 'all' && f.count >= 2);
  const file = seeded.files[target === -1 ? 0 : target];
  const at = await tabPoint(seeded.files.indexOf(file));
  await p.mouse.move(at.x, at.y, {steps: 4});
  await p.waitForFunction(
    name => document.querySelector('.ks-drawer-hud strong')?.textContent === name,
    file.name,
  );
  await p.waitForTimeout(1500);
  const lifted = await tabPoint(seeded.files.indexOf(file));
  await p.mouse.click(lifted.x, lifted.y);
  await p.locator('.ks-folder-open-tab').waitFor();
  assert.equal(await p.locator('.ks-folder-open-tab').textContent(), file.name);
  assert.equal(await p.locator('.ks-film-frame').count(), file.count);
  assert.equal(await hud.count(), 0, 'the drawer controls are away while a folder is out');

  // Picking a frame offers what the old grid offered, and a favourite is saved.
  const frame = p.locator('.ks-film-frame').first();
  const wasFavourite = (await frame.getAttribute('aria-label')).includes('favourite');
  await frame.click();
  await p.getByRole('button', {name: 'Place in current book'}).waitFor();
  await p
    .locator('.ks-film-slip')
    .getByRole('button', {name: /favourite/i})
    .click();
  await p.waitForFunction(
    was =>
      document.querySelector('.ks-film-frame')?.getAttribute('aria-label')?.includes('favourite') !== was,
    wasFavourite,
  );
  await p.waitForTimeout(700);
  const after = await saved();
  assert.equal(after.photos, before.photos, 'no photograph was added or lost');
  assert.equal(after.favourites, before.favourites + (wasFavourite ? -1 : 1));

  // Putting the folder back returns to the open drawer with the same folder under the hand.
  await p.getByRole('button', {name: 'Put the folder back'}).click();
  await hud.waitFor();
  assert.equal(await chosen(), file.name);
  assert.equal(await room.getAttribute('data-archive-open'), '1');

  // Escape shuts the drawer and gives the room back.
  await p.keyboard.press('Escape');
  await hud.waitFor({state: 'detached'});
  assert.equal(await room.getAttribute('data-archive-open'), '0');
  await p.waitForFunction(from => document.querySelector('.ks-room3d')?.dataset.cam === from, startCam);

  // "Return to desk" from a folder shuts the drawer too.
  await p.locator('[data-open-archive]').evaluate(b => b.click());
  await hud.waitFor();
  await p.getByRole('button', {name: 'Pull this folder out'}).click();
  await p.locator('.ks-folder-open-tab').waitFor();
  await p.getByRole('button', {name: 'Return to the desk'}).click();
  await p.locator('.ks-folder-open-tab').waitFor({state: 'detached'});
  assert.equal(await hud.count(), 0);
  assert.equal(await room.getAttribute('data-archive-open'), '0');
  console.log(
    `Archive drawer: ${seeded.files.length} folders picked by their tabs, pulled, favourited, put back and shut.`,
  );
} finally {
  await browser.close();
}
