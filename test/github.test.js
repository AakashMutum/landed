import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchPulls } from '../src/github.js';

test('pages that time out are asked for again in smaller pieces', async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });

  const have = {
    MERGED: [1, 2, 3, 4].map((number) => ({ number })),
    CLOSED: [5, 6, 7, 8, 9].map((number) => ({ number })),
  };
  const sizes = { MERGED: [], CLOSED: [] };
  let asked = '';
  globalThis.fetch = async (url, { body }) => {
    const { query, variables } = JSON.parse(body);
    const state = query.match(/states: (\w+)/)[1];
    sizes[state].push(variables.size);
    asked = query;
    if (variables.size > 3) return new Response('Bad Gateway', { status: 502 });
    const start = Number(variables.after ?? 0);
    const end = start + variables.size;
    return Response.json({
      data: {
        user: {
          pullRequests: {
            pageInfo: { hasNextPage: end < have[state].length, endCursor: String(end) },
            nodes: have[state].slice(start, end),
          },
        },
      },
    });
  };

  const pulls = await fetchPulls('me', 'token');
  assert.deepEqual(pulls.map((p) => p.number), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.match(asked, /closings: timelineItems\(last: 5, itemTypes: \[CLOSED_EVENT\]\)/);
  // The smaller size is kept for the pages after it.
  assert.deepEqual(sizes, { MERGED: [100, 50, 25, 13, 7, 4, 2, 2], CLOSED: [10, 5, 3, 3] });
});
