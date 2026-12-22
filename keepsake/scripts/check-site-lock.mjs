// The shared-password lock on the private test site (functions/_middleware.js).
import assert from 'node:assert/strict';
import {onRequest} from '../functions/_middleware.js';
import {onRequest as onAssetRequest} from '../functions/assets/_middleware.js';

const SITE = 'https://example.test';
const visit = (path, {password = 'cedar lantern', cookie, attempt} = {}) =>
  onRequest({
    env: {SITE_PASSWORD: password},
    next: () => new Response('the room'),
    request: new Request(SITE + path, {
      headers: cookie ? {Cookie: cookie} : {},
      ...(attempt === undefined ? {} : {method: 'POST', body: new URLSearchParams({password: attempt})}),
    }),
  });

for (const path of ['/', '/index.html', '/assets/app.js', '/room/woodland.glb', '/anything']) {
  const response = await visit(path);
  assert.equal(response.status, 401, `${path} is locked`);
  assert.doesNotMatch(await response.text(), /the room/, `${path} sends nothing of the site`);
}
assert.equal((await visit('/', {password: undefined})).status, 401);
assert.equal((await visit('/', {password: ''})).status, 401, 'no password set: locked, not open');
assert.equal((await visit('/', {password: '', attempt: ''})).status, 401);

for (const attempt of ['', 'wrong', 'Cedar Lantern']) {
  const response = await visit('/', {attempt});
  assert.equal(response.status, 401, `"${attempt}" is refused`);
  assert.equal(response.headers.get('Set-Cookie'), null);
}

const entered = await visit('/?room=1', {attempt: 'cedar lantern'});
assert.equal(entered.status, 303);
assert.equal(entered.headers.get('Location'), '/?room=1');
const setCookie = entered.headers.get('Set-Cookie');
assert.match(setCookie, /HttpOnly; Secure; SameSite=Lax/);
assert.doesNotMatch(setCookie, /cedar/, 'the cookie never holds the password');

const cookie = `theme=dark; ${setCookie.split(';')[0]}`;
assert.equal(await (await visit('/room/woodland.glb', {cookie})).text(), 'the room');
assert.equal(
  (await visit('/', {cookie, password: 'new password'})).status,
  401,
  'a new password locks again',
);
assert.equal((await visit('/', {cookie: 'keepsake_pass=made-up'})).status, 401);

// A file that an update removed must be a real 404, never index.html kept for a year.
const asset = type => onAssetRequest({next: () => new Response('body', {headers: {'Content-Type': type}})});
assert.equal((await asset('application/javascript')).status, 200);
const gone = await asset('text/html; charset=utf-8');
assert.equal(gone.status, 404);
assert.equal(gone.headers.get('Cache-Control'), 'no-store');

console.log('Site lock checks passed.');
