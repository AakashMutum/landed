const PULL = `
  number title merged mergedAt closedAt
  repository { nameWithOwner stargazerCount isPrivate owner { login avatarUrl(size: 80) } }`;

const COMMIT = `
  oid message
  repository { nameWithOwner }
  authors(first: 10) { nodes { user { login } } }
  associatedPullRequests(first: 5) { nodes { number merged author { login } repository { nameWithOwner } } }`;

const MERGED = `query ($login: String!, $after: String, $size: Int!) {
  user(login: $login) {
    pullRequests(first: $size, after: $after, states: MERGED) {
      pageInfo { hasNextPage endCursor }
      nodes { ${PULL} }
    }
  }
}`;

// Closings are asked for on their own, or a busy pull request's later mentions push them out.
const CLOSED = `query ($login: String!, $after: String, $size: Int!) {
  user(login: $login) {
    pullRequests(first: $size, after: $after, states: CLOSED) {
      pageInfo { hasNextPage endCursor }
      nodes {
        ${PULL}
        closings: timelineItems(last: 5, itemTypes: [CLOSED_EVENT]) {
          nodes { __typename ... on ClosedEvent { closer { __typename ... on Commit { ${COMMIT} } } } }
        }
        mentions: timelineItems(last: 20, itemTypes: [REFERENCED_EVENT]) {
          nodes { __typename ... on ReferencedEvent { commit { ${COMMIT} } } }
        }
      }
    }
  }
}`;

async function ask(query, variables, token) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'user-agent': 'landed' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) {
    const error = new Error(`GitHub answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    if (res.status >= 500) error.timeout = true;
    throw error;
  }
  const { data, errors } = await res.json();
  if (errors) throw new Error(`GitHub said: ${errors[0].message}`);
  return data;
}

async function all(query, login, token, size) {
  const pulls = [];
  let after = null;
  let waited = false;
  for (;;) {
    let page;
    try {
      page = (await ask(query, { login, after, size }, token)).user.pullRequests;
    } catch (error) {
      // GitHub answers 502 or 504 when a page of pull requests takes it too long.
      if (!error.timeout || (size === 1 && waited)) throw error;
      if (size > 1) {
        size = Math.ceil(size / 2);
      } else {
        waited = true;
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      continue;
    }
    waited = false;
    pulls.push(...page.nodes);
    if (!page.pageInfo.hasNextPage) return pulls;
    after = page.pageInfo.endCursor;
  }
}

export async function fetchPulls(login, token) {
  return [...(await all(MERGED, login, token, 100)), ...(await all(CLOSED, login, token, 10))];
}

// GitHub blocks pictures loaded from inside an SVG, so avatars are built in.
export async function fetchAvatar(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`avatar ${url} answered ${res.status}`);
  const type = res.headers.get('content-type') ?? 'image/png';
  return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
}
