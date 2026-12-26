import assert from 'node:assert/strict';
import { test } from 'node:test';
import { card, short } from '../src/card.js';

const project = (name, title = 'Fix it', stars = 12345) => ({ name, stars, pulls: [{ number: 1, title, date: '' }] });

test('star counts are shortened', () => {
  assert.deepEqual([999, 1000, 1049, 12345, 99949, 99950, 241000].map(short), ['999', '1k', '1k', '12.3k', '99.9k', '100k', '241k']);
});

test('titles from other people cannot add markup', () => {
  const tags = (title) => card([project('o/r', title)], { login: 'me' }).split('<').length;
  assert.equal(tags('a < b && "c" > d'), tags('plain'));
  assert.ok(!card([project('o/r', 'bell \u0007')], { login: 'me' }).includes('\u0007'));
});

test('long names and titles are cut', () => {
  const svg = card([project(`o/${'w'.repeat(90)}`, 'word '.repeat(60))], { login: 'me' });
  assert.equal(svg.match(/…/g).length, 2);
});

test('projects past the limit are counted, not dropped silently', () => {
  const svg = card([project('a/a'), project('b/b'), project('c/c')], { login: 'me', limit: 2 });
  assert.ok(svg.includes('Code landed in 3 projects'));
  assert.ok(svg.includes('and 1 more'));
  assert.ok(!svg.includes('c/c'));
});

test('an empty card says so', () => {
  assert.ok(card([], { login: 'me' }).includes('Nothing landed yet'));
});
