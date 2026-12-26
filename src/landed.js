// Some projects never press GitHub's merge button. They push your commit
// themselves and the pull request ends up "closed", so it looks rejected.
// These are the lines PyTorch and Node.js leave in such a commit.
const TRAILER = /^(?:PR-URL|Pull[- ]Request[- ]resolved):\s*https:\/\/github\.com\/([^/\s]+\/[^/\s]+)\/pull\/(\d+)\s*$/gim;

const same = (a, b) => a?.toLowerCase() === b?.toLowerCase();

function namesPull(message, repo, number) {
  return [...message.matchAll(TRAILER)].some((m) => same(m[1], repo) && Number(m[2]) === number);
}

// The commit that carried a closed pull request into the project, or null.
export function landingCommit(pull, login) {
  const repo = pull.repository.nameWithOwner;
  // Node.js closes pull requests by hand, so there only a mention leads to the commit.
  for (const event of [...pull.closings.nodes, ...pull.mentions.nodes]) {
    let commit = null;
    if (event.__typename === 'ClosedEvent' && event.closer?.__typename === 'Commit') {
      commit = event.closer;
    } else if (event.__typename === 'ReferencedEvent' && event.commit && namesPull(event.commit.message, repo, pull.number)) {
      commit = event.commit;
    }
    if (!commit || !same(commit.repository.nameWithOwner, repo)) continue;
    // Someone else's commit can close your pull request too. That is not your code.
    if (!commit.authors.nodes.some((a) => same(a.user?.login, login))) continue;
    // The commit came in through another pull request of yours, which is counted already.
    // Other people's can hold it too, when they merge main into a side branch.
    const others = commit.associatedPullRequests.nodes;
    if (others.some((p) => p.merged && same(p.author?.login, login) && !(p.number === pull.number && same(p.repository.nameWithOwner, repo)))) continue;
    return commit;
  }
  return null;
}

// Pull requests in, one entry per project out, most starred first.
export function projects(pulls, login, { minStars = 0, exclude = [] } = {}) {
  const skip = new Set(exclude.map((name) => name.toLowerCase()));
  const commits = new Set();
  const found = new Map();
  for (const pull of pulls) {
    const { repository: repo } = pull;
    const name = repo.nameWithOwner.toLowerCase();
    const owner = repo.owner.login.toLowerCase();
    if (repo.isPrivate || owner === login.toLowerCase()) continue;
    if (repo.stargazerCount < minStars || skip.has(name) || skip.has(owner)) continue;

    const entry = found.get(name) ?? {
      name: repo.nameWithOwner,
      stars: repo.stargazerCount,
      avatar: repo.owner.avatarUrl,
      pulls: [],
    };
    const item = { number: pull.number, title: pull.title, date: pull.mergedAt };
    if (!pull.merged) {
      const commit = landingCommit(pull, login);
      if (!commit || commits.has(commit.oid)) continue;
      commits.add(commit.oid);
      item.date = pull.closedAt;
      item.commit = commit.oid;
    }
    entry.pulls.push(item);
    found.set(name, entry);
  }
  for (const entry of found.values()) entry.pulls.sort((a, b) => b.date.localeCompare(a.date));
  return [...found.values()].sort((a, b) => b.stars - a.stars || a.name.localeCompare(b.name));
}
