// Draws dist/stats-wide.svg and dist/stats-narrow.svg from the GitHub API.
// Run: GITHUB_TOKEN=... node scripts/stats.mjs <login>
import { mkdirSync, writeFileSync } from 'node:fs';

const login = process.argv[2];
const query = `query($login: String!) {
	user(login: $login) {
		contributionsCollection {
			contributionCalendar { totalContributions weeks { contributionDays { contributionCount } } }
		}
		repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) {
			totalCount
			nodes { primaryLanguage { name } }
		}
	}
}`;

const response = await fetch('https://api.github.com/graphql', {
	method: 'POST',
	headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'profile-stats' },
	body: JSON.stringify({ query, variables: { login } }),
});
const { data, errors } = await response.json();
if (!response.ok || errors || !data?.user) {
	throw new Error(`GitHub API ${response.status}: ${JSON.stringify(errors ?? data)}`);
}

const { contributionCalendar: calendar } = data.user.contributionsCollection;
const days = calendar.weeks.flatMap((week) => week.contributionDays);
const activeDays = days.filter((day) => day.contributionCount > 0).length;

const tally = new Map();
for (const { primaryLanguage } of data.user.repositories.nodes) {
	if (primaryLanguage) tally.set(primaryLanguage.name, (tally.get(primaryLanguage.name) ?? 0) + 1);
}
const languages = [...tally].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6);
const most = languages[0]?.[1] ?? 1;

const FONT = `Inter, -apple-system, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif`;
const escape = (text) => String(text).replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
const text = (x, y, size, content, { fill = '#fafafa', weight = 500, anchor = 'start' } = {}) =>
	`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${escape(content)}</text>`;

const MUTED = '#c4c8d4';

const bars = ({ x, y, width, step, size, labelWidth }) =>
	languages
		.map(([language, repos], i) => {
			const top = y + i * step;
			const left = x + labelWidth;
			const length = Math.max(8, ((width - labelWidth - size * 1.8) * repos) / most);
			const middle = top + 10;
			return (
				text(left - 16, middle + size * 0.35, size, language, { anchor: 'end' }) +
				`<path class="bar" style="--i:${i};transform-origin:${left}px 0" fill="#818cf8" d="M${left} ${top}h${(length - 4).toFixed(1)}q4 0 4 4v12q0 4-4 4h${(4 - length).toFixed(1)}z"/>` +
				text((left + length + 12).toFixed(1), middle + size * 0.35, size, repos, { weight: 600 })
			);
		})
		.join('\n');

const summary =
	`${calendar.totalContributions} contributions on ${activeDays} days in the last year. ` +
	`Main language by public repository: ${languages.map(([l, n]) => `${l} ${n}`).join(', ')}.`;

const frame = (width, height, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="t" font-family="${FONT}"><title id="t">${escape(summary)}</title>
<style>
.bar{animation:grow .7s cubic-bezier(.2,.8,.2,1) backwards;animation-delay:calc(var(--i)*50ms + 150ms)}
@keyframes grow{from{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){.bar{animation:none}}
</style>
<rect width="${width}" height="${height}" rx="28" fill="#111322"/>
${body}
</svg>
`;

const total = calendar.totalContributions.toLocaleString('en');
const repos = data.user.repositories.totalCount;

const wide = frame(1200, 400, [
	text(56, 168, 136, total, { weight: 700 }),
	text(56, 216, 26, 'contributions in the last year', { fill: MUTED }),
	text(56, 312, 44, activeDays, { weight: 600 }),
	text(56, 348, 22, 'active days', { fill: MUTED }),
	text(256, 312, 44, repos, { weight: 600 }),
	text(256, 348, 22, 'public repositories', { fill: MUTED }),
	text(560, 78, 24, 'Public repositories by main language', { weight: 600 }),
	bars({ x: 560, y: 112, width: 584, step: 44, size: 22, labelWidth: 150 }),
].join('\n'));

const narrow = frame(600, 800, [
	text(34, 150, 132, total, { weight: 700 }),
	text(34, 200, 30, 'contributions in the last year', { fill: MUTED }),
	text(34, 296, 52, activeDays, { weight: 600 }),
	text(34, 336, 28, 'active days', { fill: MUTED }),
	text(250, 296, 52, repos, { weight: 600 }),
	text(250, 336, 28, 'public repositories', { fill: MUTED }),
	text(34, 436, 28, 'Public repositories by main language', { weight: 600 }),
	bars({ x: 34, y: 474, width: 532, step: 50, size: 28, labelWidth: 176 }),
].join('\n'));

mkdirSync('dist', { recursive: true });
writeFileSync('dist/stats-wide.svg', wide);
writeFileSync('dist/stats-narrow.svg', narrow);
console.log(summary);
