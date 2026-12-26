const WIDTH = 480;
const PAD = 24;
const ROW = 64;
const TOP = 88;
const TEXT_X = PAD + 40 + 14;
const STARS = 56;

const THEMES = {
  light: { bg: '#ffffff', line: '#d1d9e0', text: '#1f2328', muted: '#59636e', landed: '#8250df' },
  dark: { bg: '#0d1117', line: '#3d444d', text: '#f0f6fc', muted: '#9198a1', landed: '#ab7df8' },
};

const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif`;
const MERGE = 'M5.45 5.154A4.25 4.25 0 0 0 9.25 7.5h1.378a2.251 2.251 0 1 1 0 1.5H9.25A5.734 5.734 0 0 1 5 7.123v3.505a2.25 2.25 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.95-.218ZM4.25 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm8.5-4.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM5 3.25a.75.75 0 1 0 0 .005V3.25Z';
const STAR = 'M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z';

const escape = (s) => String(s)
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Every value goes through here, so a pull request title can't add markup.
const el = (tag, attrs, ...inside) =>
  `<${tag}${Object.entries(attrs).map(([k, v]) => ` ${k}="${escape(v)}"`).join('')}>${inside.join('')}</${tag}>\n`;

const text = (x, y, size, fill, value, more = {}) => el('text', { x, y, 'font-size': size, fill, ...more }, escape(value));

// SVG text can't wrap or measure itself, so widths are estimated a bit wide.
function widthOf(text, size) {
  let units = 0;
  for (const c of text) {
    if (c.codePointAt(0) > 0x2e7f) units += 1.05;
    else if (/[ilj.,:;'|!()[\]\/ ]/.test(c)) units += 0.32;
    else if (/[mwMW@%]/.test(c)) units += 0.92;
    else if (/[A-Z0-9]/.test(c)) units += 0.68;
    else units += 0.57;
  }
  return units * size;
}

function fit(text, size, room) {
  if (widthOf(text, size) <= room) return text;
  const chars = [...text];
  while (chars.length && widthOf(chars.join('') + '…', size) > room) chars.pop();
  return chars.join('').trimEnd() + '…';
}

export function short(n) {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return k < 99.95 ? `${k.toFixed(1).replace(/\.0$/, '')}k` : `${Math.round(k)}k`;
}

const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

function row(project, i, avatar, t) {
  const y = TOP + i * ROW;
  const right = WIDTH - PAD;
  const pulls = count(project.pulls.length, 'PR');
  const pullsWidth = widthOf(pulls, 13) + 6;
  const box = { x: PAD, y, width: 40, height: 40 };
  return [
    el('clipPath', { id: `a${i}` }, el('rect', { ...box, rx: 8 })),
    avatar ? el('image', { ...box, href: avatar, 'clip-path': `url(#a${i})` }) : el('rect', { ...box, rx: 8, fill: t.line }),
    text(TEXT_X, y + 16, 16, t.text, fit(project.name, 16, right - STARS - 12 - TEXT_X), { 'font-weight': 600 }),
    el('path', { d: STAR, fill: t.muted, transform: `translate(${right - STARS} ${y + 4}) scale(.875)` }),
    text(right, y + 16, 13, t.muted, short(project.stars), { 'text-anchor': 'end' }),
    text(TEXT_X, y + 36, 13, t.landed, pulls, { 'font-weight': 600 }),
    text(TEXT_X + pullsWidth, y + 36, 13, t.muted, fit(project.pulls[0].title, 13, right - TEXT_X - pullsWidth)),
  ].join('');
}

export function card(projects, { login, limit = 6, theme = 'light', avatars = {} }) {
  const t = THEMES[theme];
  const shown = projects.slice(0, limit);
  const more = projects.length - shown.length;
  const pulls = projects.reduce((sum, p) => sum + p.pulls.length, 0);

  const heading = projects.length ? `Code landed in ${count(projects.length, 'project')}` : 'Nothing landed yet';
  const sub = projects.length ? count(pulls, 'pull request') : 'merged pull requests will show up here';
  const height = projects.length ? TOP + shown.length * ROW - (ROW - 40) + PAD + (more ? 30 : 0) : TOP;
  const label = [heading, ...shown.map((p) => `${p.name}, ${count(p.pulls.length, 'PR')}`)].join('. ');

  return el(
    'svg',
    { xmlns: 'http://www.w3.org/2000/svg', width: WIDTH, height, viewBox: `0 0 ${WIDTH} ${height}`, role: 'img', 'aria-label': label, 'font-family': FONT },
    el('rect', { x: 0.5, y: 0.5, width: WIDTH - 1, height: height - 1, rx: 8, fill: t.bg, stroke: t.line }),
    el('path', { d: MERGE, fill: t.landed, transform: `translate(${PAD} 25) scale(1.25)` }),
    text(PAD + 30, 42, 20, t.text, heading, { 'font-weight': 600 }),
    text(PAD + 30, 63, 13, t.muted, `@${login} · ${sub}`),
    ...shown.map((p, i) => row(p, i, avatars[p.name], t)),
    more ? text(TEXT_X, height - PAD, 13, t.muted, `and ${more} more`) : '',
  );
}
