import assert from 'node:assert/strict';
import { test } from 'node:test';
import { landingCommit, projects } from '../src/landed.js';

const repository = (nameWithOwner, stars = 5000) => ({
  nameWithOwner,
  stargazerCount: stars,
  isPrivate: false,
  owner: { login: nameWithOwner.split('/')[0], avatarUrl: 'https://example.com/a.png' },
});

const commit = (repo, author, message, { oid = 'c1', others = [] } = {}) => ({
  __typename: 'Commit',
  oid,
  message,
  repository: { nameWithOwner: repo },
  authors: { nodes: [{ user: author && { login: author } }] },
  associatedPullRequests: { nodes: others },
});

const closedBy = (closer) => ({ __typename: 'ClosedEvent', closer });
const mentionedIn = (commit) => ({ __typename: 'ReferencedEvent', commit });

const closed = (repo, number, events) => ({
  number,
  title: `PR ${number}`,
  merged: false,
  mergedAt: null,
  closedAt: '2026-12-01T00:00:00Z',
  repository: repository(repo),
  closings: { nodes: events.filter((e) => e.__typename === 'ClosedEvent') },
  mentions: { nodes: events.filter((e) => e.__typename === 'ReferencedEvent') },
});

const merged = (repo, number, { stars, date = '2026-11-01T00:00:00Z' } = {}) => ({
  number,
  title: `PR ${number}`,
  merged: true,
  mergedAt: date,
  closedAt: date,
  repository: repository(repo, stars),
});

test('a curl pull request closed by its own commit has landed', () => {
  const pull = closed('curl/curl', 24642, [
    closedBy(commit('curl/curl', 'zbalkan', 'fix\n\nCloses #24642', {
      others: [{ number: 24679, merged: false, repository: { nameWithOwner: 'curl/curl' } }],
    })),
  ]);
  assert.equal(landingCommit(pull, 'zbalkan').oid, 'c1');
  assert.equal(landingCommit(pull, 'ZBalkan').oid, 'c1');
});

test('a pull request that was turned down has not landed', () => {
  assert.equal(landingCommit(closed('curl/curl', 1, [closedBy(null)]), 'me'), null);
  assert.equal(landingCommit(closed('curl/curl', 1, []), 'me'), null);
});

test("someone else's commit closing the pull request does not count", () => {
  const pull = closed('curl/curl', 1, [closedBy(commit('curl/curl', 'bagder', 'better fix\n\nCloses #1'))]);
  assert.equal(landingCommit(pull, 'me'), null);
  const unknown = closed('curl/curl', 1, [closedBy(commit('curl/curl', null, 'Closes #1'))]);
  assert.equal(landingCommit(unknown, 'me'), null);
});

test('a commit that only mentions the pull request does not count', () => {
  const pull = closed('pytorch/pytorch', 205670, [
    mentionedIn(commit('pytorch/pytorch', 'me', 'Next PR. Here it is: #205670')),
    mentionedIn(commit('pytorch/pytorch', 'me', 'See https://github.com/pytorch/pytorch/pull/205670')),
    mentionedIn(commit('pytorch/pytorch', 'me', 'Pull Request resolved: https://github.com/pytorch/pytorch/pull/2056701')),
  ]);
  assert.equal(landingCommit(pull, 'me'), null);
});

test('a commit that names the pull request as its own source counts', () => {
  for (const line of ['PR-URL: https://github.com/o/r/pull/7', 'Pull Request resolved: https://github.com/o/r/pull/7\r']) {
    const pull = closed('o/r', 7, [mentionedIn(commit('o/r', 'me', `fix\n\n${line}\nReviewed-By: x`))]);
    assert.equal(landingCommit(pull, 'me')?.oid, 'c1', line);
  }
});

test('later mentions do not hide the commit that closed the pull request', () => {
  const pull = closed('apache/spark', 60667, [
    closedBy(commit('apache/spark', 'me', 'Closes #60667 from me/fix.', { oid: 'landed' })),
    ...Array.from({ length: 30 }, (_, i) => mentionedIn(commit('apache/spark', 'me', 'Follow-up of #60667', { oid: `later${i}` }))),
  ]);
  assert.equal(landingCommit(pull, 'me').oid, 'landed');
});

test('a commit in a fork does not count', () => {
  const pull = closed('o/r', 7, [
    closedBy(commit('me/r', 'me', 'Closes #7')),
    mentionedIn(commit('me/r', 'me', 'PR-URL: https://github.com/o/r/pull/7')),
  ]);
  assert.equal(landingCommit(pull, 'me'), null);
});

test('a pull request replaced by a merged one is not counted twice', () => {
  const pull = closed('o/r', 7, [
    closedBy(commit('o/r', 'me', 'rework\n\nCloses #7', {
      others: [{ number: 8, merged: true, author: { login: 'me' }, repository: { nameWithOwner: 'o/r' } }],
    })),
  ]);
  assert.equal(landingCommit(pull, 'me'), null);
});

test("someone else's merged pull request holding the commit does not hide it", () => {
  const others = ['them', null].map((login) => ({ number: 8, merged: true, author: login && { login }, repository: { nameWithOwner: 'o/r' } }));
  const pull = closed('o/r', 7, [closedBy(commit('o/r', 'me', 'Closes #7', { others }))]);
  assert.equal(landingCommit(pull, 'me').oid, 'c1');
});

test('one commit closing two pull requests counts once', () => {
  const both = commit('o/r', 'me', 'Closes #7\nCloses #8');
  const [entry] = projects([closed('o/r', 7, [closedBy(both)]), closed('o/r', 8, [closedBy(both)])], 'me');
  assert.equal(entry.pulls.length, 1);
});

test('projects are grouped, filtered and sorted by stars', () => {
  const secret = merged('big/secret', 9);
  secret.repository.isPrivate = true;
  const list = projects(
    [
      merged('small/tool', 1, { stars: 150 }),
      merged('Me/own', 2),
      merged('tiny/toy', 3, { stars: 99 }),
      merged('skip/this', 4),
      merged('all/of', 5),
      secret,
      merged('small/tool', 6, { stars: 150, date: '2026-11-02T00:00:00Z' }),
      closed('curl/curl', 7, [closedBy(commit('curl/curl', 'me', 'Closes #7'))]),
    ],
    'me',
    { minStars: 100, exclude: ['Skip/This', 'all'] },
  );
  assert.deepEqual(list.map((p) => [p.name, p.pulls.map((x) => x.number)]), [
    ['curl/curl', [7]],
    ['small/tool', [6, 1]],
  ]);
});
