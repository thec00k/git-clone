import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.TEST_BROWSER,
  args: ['--enable-unsafe-swiftshader'],
});
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5176';
try {
  for (const room of ['woodland', 'beachfront', 'cyberpunk']) {
    const context = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce'});
    const p = await context.newPage();
    p.setDefaultTimeout(120000);
    await p.routeWebSocket('**', () => {});
    await p.route('**/ui-fixture.html', r => r.fulfill({contentType: 'text/html', body: '<!doctype html>'}));
    await p.goto(base + '/ui-fixture.html');
    await p.evaluate(async room => {
      const {createSeed} = await import('/src/data/seed.ts');
      const {saveState} = await import('/src/lib/storage.ts');
      const s = createSeed();
      s.environment.roomTheme = room;
      s.environment.entryMusic = 'off';
      s.environment.musicOn = false;
      s.progress.completedTour = true;
      s.ownedRoomThemes = ['woodland', 'beachfront', 'cyberpunk'];
      await saveState(s);
      sessionStorage.setItem('ks-tour-done', '1');
    }, room);
    await p.goto(base);
    // The Room menu has no tabs: the four rooms, the places and the collections all show at once.
    await p.locator('.ks-room-menu>summary').click();
    const menu = p.locator('.ks-room-menu-panel');
    assert.equal(await menu.getByRole('tab').count(), 0, 'Room menu has no tabs');
    for (const name of ['Bookshelf', 'Hang photos', 'Room settings'])
      await menu.getByRole('button', {name, exact: true}).waitFor();
    await p.screenshot({path: `art/demo-work/ui-${room}-menu.png`});
    // One click on a room's name moves in, and one more comes back; nothing else is asked.
    const other = room === 'beachfront' ? ['Woodland', 'woodland'] : ['Beachfront', 'beachfront'];
    const here = {woodland: 'Woodland', beachfront: 'Beachfront', cyberpunk: 'Neon City'}[room];
    const savedRoom = () =>
      p.evaluate(async () => {
        const {loadState} = await import('/src/lib/storage.ts');
        return (await loadState()).environment.roomTheme;
      });
    await menu.getByRole('button', {name: other[0], exact: true}).click();
    await p.waitForFunction(id => document.documentElement.dataset.keepsakeTheme === id, other[1]);
    await menu.getByText('Moved in. Your memories came along.').waitFor();
    assert.equal(await savedRoom(), other[1], 'The new room is saved');
    await menu.getByRole('button', {name: here, exact: true}).click();
    await p.waitForFunction(id => document.documentElement.dataset.keepsakeTheme === id, room);
    await menu.getByRole('button', {name: here, exact: true, pressed: true}).waitFor();
    assert.equal(await savedRoom(), room, 'Coming back is saved too');
    await menu.getByRole('button', {name: 'Room settings', exact: true}).click();
    const dialog = p.getByRole('dialog', {name: 'Room settings', exact: true});
    await dialog.waitFor();
    // The panel sits at the left edge and leaves the window, the room and its controls in view and in reach.
    const box = await dialog.boundingBox();
    assert.ok(box.x <= 16 && box.x + box.width <= 360, `Settings dock at the left: ${JSON.stringify(box)}`);
    assert.ok(
      await dialog.evaluate(el => !el.contains(document.elementFromPoint(innerWidth / 2, innerHeight / 3))),
      'The window stays uncovered',
    );
    for (const tab of ['Sound', 'More', 'Room']) {
      await dialog.getByRole('button', {name: tab, exact: true}).click();
      assert.equal(
        await dialog.getByRole('button', {name: tab, exact: true}).getAttribute('aria-pressed'),
        'true',
      );
    }
    assert.equal(await dialog.locator('nav button').count(), 3, 'Three sections');
    await dialog.getByRole('group', {name: 'Choose a room'}).waitFor();
    const toggle = dialog.getByRole('switch', {
      name: room === 'cyberpunk' ? 'Lava lamp' : 'Desk lamp',
      exact: true,
    });
    const before = await toggle.getAttribute('aria-checked');
    await toggle.focus();
    await p.keyboard.press('Space');
    assert.notEqual(await toggle.getAttribute('aria-checked'), before);
    // Time of day changes (and is saved) with the panel still open.
    await dialog.getByRole('button', {name: 'Night', exact: true}).click();
    await p.waitForFunction(async () => {
      const {loadState} = await import('/src/lib/storage.ts');
      return (await loadState()).environment.timeMode === 'night';
    });
    await dialog.getByRole('button', {name: 'Day', exact: true}).click();
    await p.screenshot({path: `art/demo-work/ui-${room}-settings.png`});
    // The room's own controls still answer with the panel open, and the panel steps aside for the scrapbook.
    await p.getByRole('button', {name: 'Take a seat', exact: true}).click();
    await dialog.waitFor({state: 'hidden'});
    await p.getByRole('button', {name: 'Close book', exact: true}).click();
    await p.locator('.ks-room-menu>summary').click();
    await menu.getByRole('button', {name: 'Room settings', exact: true}).click();
    await dialog.waitFor();
    await p.setViewportSize({width: 390, height: 844});
    assert.ok(
      await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1),
      'Settings must not overflow horizontally',
    );
    await p.screenshot({path: `art/demo-work/ui-${room}-mobile.png`});
    await p.keyboard.press('Escape');
    await dialog.waitFor({state: 'hidden'});
    await p.locator('.ks-room-menu>summary').click();
    const panel = p.locator('.ks-room-menu-panel');
    await p.screenshot({path: `art/demo-work/ui-${room}-mobile-menu.png`});
    const menuBounds = await panel.evaluate(el => {
      const r = el.getBoundingClientRect();
      return {
        top: r.top,
        left: r.left,
        right: r.right,
        width: innerWidth,
        scroll: el.scrollWidth,
        client: el.clientWidth,
      };
    });
    assert.ok(
      menuBounds.top >= 0 &&
        menuBounds.left >= 0 &&
        menuBounds.right <= menuBounds.width &&
        menuBounds.scroll <= menuBounds.client + 1,
      `Menu fits mobile viewport: ${JSON.stringify(menuBounds)}`,
    );
    assert.ok(
      await p.locator('.ks-room-controls').evaluate(el => el.scrollWidth <= el.clientWidth + 1),
      'Action bar does not overflow',
    );
    await p.screenshot({path: `art/demo-work/ui-${room}-mobile-menu.png`});
    await p.keyboard.press('Escape');
    await p.waitForFunction(async room => {
      const url = performance
        .getEntriesByType('resource')
        .find(e => e.name.includes('/@react-three_fiber.js'))?.name;
      if (!url) return false;
      const {_roots} = await import(url);
      const scene = [..._roots.values()][0]?.store.getState().scene;
      let count = 0;
      scene?.traverse(o => {
        if (o.userData.refinedProp) count++;
      });
      return count === (room === 'beachfront' ? 3 : 8);
    }, room);
    await p.setViewportSize({width: 1280, height: 900});
    await p.getByRole('button', {name: 'Drawer shop', exact: true}).click();
    const shop = p.getByRole('dialog', {name: 'The drawer mini shop'});
    await shop.waitFor();
    await p.screenshot({path: `art/demo-work/ui-${room}-shop.png`});
    await p.keyboard.press('Escape');
    await shop.waitFor({state: 'hidden'});
    console.log(`PASS ${room}: one-click rooms, side panel, three sections, mobile overflow, Escape.`);
    await context.close();
  }
} finally {
  await browser.close();
}
