import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {
  chromium,
} = require('C:/Users/iront/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const b = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
});
try {
  const p = await b.newPage({viewport: {width: 1000, height: 1100}});
  await p.route('**/sticker-review.html', r =>
    r.fulfill({contentType: 'text/html', body: '<div id="root"></div>'}),
  );
  await p.goto('http://127.0.0.1:5176/sticker-review.html');
  await p.evaluate(async () => {
    window.$RefreshReg$ = () => {};
    window.$RefreshSig$ = () => type => type;
    window.__vite_plugin_react_preamble_installed__ = true;
    const React = await import('/node_modules/.vite/deps/react.js');
    const rootModule = await import('/node_modules/.vite/deps/react-dom_client.js');
    const createRoot = rootModule.createRoot ?? rootModule.default.createRoot;
    const {IllustratedSticker} = await import('/src/components/StationeryArt.tsx');
    const {ROOM_STICKERS} = await import('/src/lib/stickerPacks.ts');
    const {stickerLabel} = await import('/src/lib/stationery.ts');
    const h = React.createElement ?? React.default.createElement;
    document.body.style.cssText =
      'margin:0;background:#eee7d8;color:#493e34;font-family:Georgia;padding:26px';
    createRoot(document.getElementById('root')).render(
      h(
        'main',
        null,
        h('h1', null, 'Keepsake · Room sticker collection'),
        ...Object.entries(ROOM_STICKERS)
          .map(([id, glyphs]) => ({id, title: id, glyphs}))
          .map(pack =>
            h(
              'section',
              {key: pack.id, style: {marginBottom: 18, padding: 16, background: '#fffcf4', borderRadius: 16}},
              h('h2', {style: {fontSize: 20, margin: '0 0 8px'}}, pack.title),
              h(
                'div',
                {style: {display: 'flex', justifyContent: 'space-around'}},
                ...pack.glyphs.map(g =>
                  h(
                    'figure',
                    {key: g, style: {margin: 0, textAlign: 'center', width: 150}},
                    h('div', {style: {fontSize: 100}}, h(IllustratedSticker, {glyph: g})),
                    h('figcaption', {style: {fontSize: 14}}, stickerLabel(g)),
                  ),
                ),
              ),
            ),
          ),
      ),
    );
  });
  await p.waitForSelector('svg');
  assert.equal(await p.locator('svg').count(), 28);
  await p.screenshot({path: 'art/demo-work/room-stickers-review.png', fullPage: true});
  console.log('PASS 28 illustrated stickers rendered across four rooms');
} finally {
  await b.close();
}
