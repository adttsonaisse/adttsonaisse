// Generates play/: a Lights Out puzzle on my GitHub avatar (a 5x5 identicon).
// READMEs can't run JavaScript, so every reachable board is its own page and
// pressing a tile is just following a link. Only the inner 3x3 can be pressed,
// which keeps it to 2^9 = 512 boards.
//
// A board is named after the set of presses that still separate it from the
// avatar, written as three octal digits. 000 is the solved avatar.
//
// Run: node scripts/build-play.mjs
import { mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const AVATAR = ['01110', '11011', '01110', '00100', '11011'].join('');
const START = 0o214;
const SCRAMBLES = { Easy: 0o104, Medium: START, Hard: 0o573 };

const name = (state) => state.toString(8).padStart(3, '0');
const count = (state) => state.toString(2).replaceAll('0', '').length;

/** Bit for a pressable tile, or -1 when the tile is on the rim. */
const bitAt = (row, col) => (row % 4 && col % 4 ? (row - 1) * 3 + (col - 1) : -1);

const isOn = (state, row, col) => {
	let on = AVATAR[row * 5 + col] === '1';
	for (const [r, c] of [[row, col], [row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]]) {
		if (r < 0 || c < 0 || r > 4 || c > 4) continue;
		const bit = bitAt(r, c);
		if (bit >= 0 && state & (1 << bit)) on = !on;
	}
	return on;
};

const board = (state, { assets, play }) => {
	const rows = [];
	for (let row = 0; row < 5; row++) {
		let html = '';
		for (let col = 0; col < 5; col++) {
			const on = isOn(state, row, col);
			const bit = bitAt(row, col);
			const pressable = bit >= 0 && state !== 0;
			const colour = on ? 'teal' : 'grey';
			const alt = pressable ? `Press row ${row + 1}, column ${col + 1} (${colour})` : colour;
			const img = `<img src="${assets}/tile-${on ? 'on' : 'off'}${pressable ? '-press' : ''}.svg" width="48" height="48" align="top" alt="${alt}">`;
			// GitHub links every bare image to its own file. Inside <picture> it doesn't.
			html += pressable ? `<a href="${play}${name(state ^ (1 << bit))}.md">${img}</a>` : `<picture>${img}</picture>`;
		}
		rows.push(html);
	}
	return rows.join('<br>');
};

const scrambles = Object.entries(SCRAMBLES)
	.map(([label, state]) => `[${label}, ${count(state)} presses](${name(state)}.md)`)
	.join(' · ');

const page = (state) => {
	const grid = board(state, { assets: '../assets', play: '' });
	if (state === 0) {
		return `# Fixed. That's my avatar.

${grid}

Go again: ${scrambles}

[Back to my profile](https://github.com/adttsonaisse) · [See my portfolio](https://adttsonaisse.vercel.app)
`;
	}
	const left = count(state);
	const next = Math.log2(state & -state);
	return `# Fix my avatar

${grid}

**${left} ${left === 1 ? 'press' : 'presses'} left.** Press a dotted tile to flip it and the tiles touching its sides.

Goal: <picture><img src="../assets/avatar.svg" width="48" height="48" align="middle" alt="The avatar: teal pixels on grey, the same left and right"></picture>

<details>
<summary>Show me a right move</summary>

Press row ${Math.floor(next / 3) + 2}, column ${(next % 3) + 2}.

</details>

[Start over](${name(START)}.md) · [Back to my profile](https://github.com/adttsonaisse)
`;
};

const tile = (on, press) => {
	const dot = press ? `<circle cx="24" cy="24" r="5" fill="${on ? '#0b4f51' : '#6b7280'}"/>` : '';
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="${on ? '#6ad2d4' : '#f0f0f0'}"/><path d="M0 47.5h47.5V0" fill="none" stroke="${on ? '#4fb3b5' : '#d4d4d8'}"/>${dot}</svg>\n`;
};

const avatar = () => {
	const pixels = [...AVATAR]
		.map((v, i) => (v === '1' ? `<path d="M${i % 5} ${Math.floor(i / 5)}h1v1h-1z"/>` : ''))
		.join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 5" shape-rendering="crispEdges"><path fill="#f0f0f0" d="M0 0h5v5H0z"/><g fill="#6ad2d4">${pixels}</g></svg>\n`;
};

rmSync(new URL('play/', ROOT), { recursive: true, force: true });
mkdirSync(new URL('play/', ROOT), { recursive: true });
for (let state = 0; state < 512; state++) {
	writeFileSync(new URL(`play/${name(state)}.md`, ROOT), page(state));
}
for (const on of [true, false]) {
	for (const press of [true, false]) {
		writeFileSync(new URL(`assets/tile-${on ? 'on' : 'off'}${press ? '-press' : ''}.svg`, ROOT), tile(on, press));
	}
}
writeFileSync(new URL('assets/avatar.svg', ROOT), avatar());

const readme = new URL('README.md', ROOT);
const [before, , after] = readFileSync(readme, 'utf8').split(/<!-- board:(?:start|end) -->/);
writeFileSync(
	readme,
	`${before}<!-- board:start -->\n${board(START, { assets: 'assets', play: 'play/' })}\n<!-- board:end -->${after}`,
);
