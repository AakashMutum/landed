const PULL = `
  number title merged mergedAt closedAt
  repository { nameWithOwner stargazerCount isPrivate owner { login avatarUrl(size: 80) } }`;

const COMMIT = `
  oid message
  repository { nameWithOwner }
  authors(first: 10) { nodes { user { login } } }
  associatedPullRequests(first: 5) { nodes { number merged repository { nameWithOwner } } }`;

const MERGED = `query ($login: String!, $after: String) {
  user(login: $login) {
    pullRequests(first: 100, after: $after, states: MERGED) {
      pageInfo { hasNextPage endCursor }
      nodes { ${PULL} }
    }
  }
}`;

const CLOSED = `query ($login: String!, $after: String) {
  user(login: $login) {
    pullRequests(first: 25, after: $after, states: CLOSED) {
      pageInfo { hasNextPage endCursor }
      nodes {
        ${PULL}
        timelineItems(last: 20, itemTypes: [CLOSED_EVENT, REFERENCED_EVENT]) {
          nodes {
            __typename
            ... on ClosedEvent { closer { __typename ... on Commit { ${COMMIT} } } }
            ... on ReferencedEvent { commit { ${COMMIT} } }
          }
        }
      }
    }
  }
}`;

async function ask(query, variables, token) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { authorization: `bearer ${token}`, 'user-agent': 'landed' },
      body: JSON.stringify({ query, variables }),
    });
    // GitHub answers 502 or 504 when a page of pull requests takes it too long.
    if (res.status >= 500 && attempt < 4) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
      continue;
    }
    if (!res.ok) throw new Error(`GitHub answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const { data, errors } = await res.json();
    if (errors) throw new Error(`GitHub said: ${errors[0].message}`);
    return data;
  }
}

async function all(query, login, token) {
  const pulls = [];
  let after = null;
  do {
    const { user } = await ask(query, { login, after }, token);
    pulls.push(...user.pullRequests.nodes);
    after = user.pullRequests.pageInfo.hasNextPage ? user.pullRequests.pageInfo.endCursor : null;
  } while (after);
  return pulls;
}

export async function fetchPulls(login, token) {
  return [...(await all(MERGED, login, token)), ...(await all(CLOSED, login, token))];
}

// GitHub blocks pictures loaded from inside an SVG, so avatars are built in.
export async function fetchAvatar(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`avatar ${url} answered ${res.status}`);
  const type = res.headers.get('content-type') ?? 'image/png';
  return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
}
