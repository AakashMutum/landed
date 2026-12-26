import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { card } from './src/card.js';
import { fetchAvatar, fetchPulls } from './src/github.js';
import { projects } from './src/landed.js';

// Actions hands inputs over as INPUT_* variables.
const input = (name) => (process.env[`INPUT_${name.toUpperCase()}`] ?? '').trim();

function number(name, fallback) {
  const value = input(name) || String(fallback);
  if (!/^\d+$/.test(value)) throw new Error(`${name} must be a whole number, got "${value}"`);
  return Number(value);
}

async function main() {
  const login = input('user') || process.argv[2] || '';
  if (!/^[a-z\d](?:-?[a-z\d])*$/i.test(login)) throw new Error(`"${login}" is not a GitHub username`);
  const token = input('token') || process.env.GITHUB_TOKEN;
  if (!token) throw new Error('a GitHub token is needed, set GITHUB_TOKEN');

  const limit = number('limit', 6);
  const list = projects(await fetchPulls(login, token), login, {
    minStars: number('min-stars', 100),
    exclude: input('exclude').split(/[\s,]+/).filter(Boolean),
  });
  for (const p of list) {
    const pulls = p.pulls.map((x) => (x.commit ? `#${x.number} (closed, landed as ${x.commit.slice(0, 7)})` : `#${x.number}`));
    console.log(`${p.name}, ${p.stars} stars: ${pulls.join(', ')}`);
  }

  const avatars = {};
  for (const p of list.slice(0, limit)) avatars[p.name] = await fetchAvatar(p.avatar);

  const dir = input('dir') || '.';
  await mkdir(dir, { recursive: true });
  for (const theme of ['light', 'dark']) {
    await writeFile(join(dir, `landed-${theme}.svg`), card(list, { login, limit, theme, avatars }));
  }
}

main().catch((error) => {
  console.error(`landed: ${error.message}`);
  process.exitCode = 1;
});
