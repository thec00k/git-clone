// A letter on the chair or the desk opens when it is clicked from the opening view, and the chair still seats you.
// Needs Playwright and a running dev server: TEST_BASE_URL=http://127.0.0.1:5184 node scripts/check-discovery-click-browser.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5184';
const browser = await chromium.launch({headless: true, args: ['--enable-unsafe-swiftshader']});

async function check(location) {
  const context = await browser.newContext({viewport: {width: 1280, height: 720}, reducedMotion: 'reduce'});
  const page = await context.newPage();
  page.setDefaultTimeout(90000);
  // Software rendering starves the page at a full frame rate.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = callback => setTimeout(() => raf(callback), 300);
  });
  await page.routeWebSocket('**', () => {});
  await page.route('**/letter-fixture.html', r =>
    r.fulfill({contentType: 'text/html', body: '<!doctype html>'}),
  );
  await page.goto(base + '/letter-fixture.html');
  await page.evaluate(async location => {
    const {createSeed} = await import('/src/data/seed.ts');
    const {saveState} = await import('/src/lib/storage.ts');
    const s = createSeed();
    Object.assign(s.environment, {roomTheme: 'woodland', musicOn: false, entryMusic: 'off'});
    s.discoveries = {
      frequency: 'quiet',
      hints: false,
      entries: [{id: 'click-test', title: 'A note', text: 'Hello', location, appearedAt: Date.now()}],
    };
    s.progress.completedTour = true;
    await saveState(s);
    sessionStorage.setItem('ks-tour-done', '1');
  }, location);
  await page.goto(base);
  await page.locator('.ks-discovery-hit').waitFor({state: 'attached'});
  await page.waitForTimeout(10000); // models and the first frames
  const at = await page.evaluate(async () => {
    const {_roots} = await import('/node_modules/.vite/deps/@react-three_fiber.js');
    const {Vector3} = await import('/node_modules/.vite/deps/three.js');
    const {scene, camera, gl} = [..._roots.values()][0].store.getState();
    const p = scene.getObjectByName('Keepsake_DiscoveryNote').getWorldPosition(new Vector3()).project(camera);
    const r = gl.domElement.getBoundingClientRect();
    return {x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height};
  });
  assert.equal(
    await page.locator('[data-sit-down]').count(),
    location === 'chair' ? 0 : 1,
    'the sit dot steps aside only for a letter on the seat',
  );
  await page.mouse.click(at.x, at.y);
  await page.locator('.ks-correspondence').waitFor({timeout: 15000});
  if (location === 'chair') {
    await page.getByRole('button', {name: 'Close correspondence'}).click();
    await page.locator('.ks-correspondence').waitFor({state: 'detached'});
    await page.mouse.click(at.x + 20, at.y + 35);
    await page.locator('.ks-room3d[data-seated="1"]').waitFor({timeout: 15000});
  }
  console.log(`PASS ${location} letter opens on a click`);
}
try {
  await Promise.all([check('chair'), check('desk')]);
} finally {
  await browser.close();
}
