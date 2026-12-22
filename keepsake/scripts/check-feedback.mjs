// The test-site feedback endpoint (functions/api/feedback.js), against a real SQLite table.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {onRequestPost} from '../functions/api/feedback.js';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../cloudflare/feedback.sql', import.meta.url), 'utf8'));
const FEEDBACK_DB = {
  prepare: sql => ({bind: (...values) => ({run: async () => db.prepare(sql).run(...values)})}),
};
const rows = () => db.prepare('SELECT * FROM feedback ORDER BY id').all();
const send = (body, env = {FEEDBACK_DB}) =>
  onRequestPost({
    env,
    request: new Request('https://example.test/api/feedback', {
      method: 'POST',
      headers: {'User-Agent': 'Test browser'},
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  });

const note = {
  kind: 'broken',
  message: "  It's stuck'); DROP TABLE feedback;--  ",
  name: 'Ada',
  place: 'room',
};
assert.equal((await send(note)).status, 200);
assert.equal(rows().length, 1);
assert.equal(rows()[0].message, note.message.trim(), 'kept word for word');
assert.equal(rows()[0].browser, 'Test browser');
assert.match(rows()[0].sent_at, /^\d{4}-\d\d-\d\d /);

for (const bad of [
  'not json',
  'null',
  {},
  {...note, message: '   '},
  {...note, message: 7},
  {...note, kind: 'spam'},
]) {
  assert.equal((await send(bad)).status, 400);
}
assert.equal(rows().length, 1, 'nothing saved from a bad note');

await send({...note, message: 'x'.repeat(5000)});
assert.equal(rows()[1].message.length, 2000);

const quiet = console.error;
console.error = () => {};
assert.equal((await send(note, {})).status, 503, 'no database: the sender is told it was not saved');
console.error = quiet;

console.log('Feedback checks passed.');
