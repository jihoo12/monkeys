import type { CivilizationState } from '../types.ts';
import type { Palette } from './palette.ts';
import { banana } from './art.ts';
import { circle, ellipse, poly, rect } from './svg.ts';

/**
 * Golden Banana Monuments: the endgame banana sink.
 *
 * Each monument is a gold banana on a floating rock, hung in an arc across the
 * empty middle of the sky so it never fights the buildings for space.
 */

const GOLD: Pick<Palette, 'banana' | 'bananaDark' | 'bananaLight' | 'woodDark' | 'woodLight'> = {
  banana: '#ffcf33',
  bananaDark: '#b8860b',
  bananaLight: '#fff3a6',
  woodDark: '#8a5a12',
  woodLight: '#e0b04a',
};

/** Arc slots, left to right, filled from the centre outwards. */
const SLOTS: ReadonlyArray<[number, number]> = [
  [512, 138],
  [472, 144],
  [552, 144],
  [432, 156],
  [592, 156],
  [394, 174],
  [630, 174],
  [356, 190],
  [668, 188],
];

const SCALE = 1.7;

export function renderMonuments(state: CivilizationState, p: Palette): string {
  if (state.monuments <= 0) return '';
  const gold = { ...p, ...GOLD };
  const parts: string[] = [];
  for (let i = 0; i < Math.min(state.monuments, SLOTS.length); i += 1) {
    const [x, y] = SLOTS[i] ?? [512, 150];
    parts.push(
      `<g transform="translate(${x} ${y}) scale(${SCALE})"><g class="monument" style="animation-delay:-${((i * 1.7) % 6).toFixed(1)}s">${monument(gold, p, i)}</g></g>`,
    );
  }
  return `<g class="monuments">${parts.join('')}</g>`;
}

function monument(gold: Palette, p: Palette, index: number): string {
  // Glow, floating rock, plinth, banana, and a sparkle.
  const rockTop = poly(
    [
      [-9, 6],
      [9, 6],
      [6, 10],
      [2, 13],
      [-3, 12],
      [-7, 9],
    ],
    p.stoneDark,
  );
  const rockLight = poly(
    [
      [-9, 6],
      [9, 6],
      [7, 8],
      [-8, 8],
    ],
    p.stoneLight,
  );
  const sparkleX = index % 2 === 0 ? 8 : -9;
  return [
    circle(0, 0, 15, GOLD.banana, 'opacity="0.10"'),
    circle(0, 0, 10, GOLD.banana, 'opacity="0.14"'),
    rockTop,
    rockLight,
    rect(-5, 3, 10, 3, GOLD.bananaDark),
    rect(-5, 3, 10, 1, GOLD.bananaLight),
    banana(-7.5, -6, 1.5, gold),
    ellipse(0, 14, 5, 1.2, GOLD.banana, 'opacity="0.25"'),
    `<g class="sparkle" style="animation-delay:-${(index * 0.6).toFixed(1)}s">${rect(sparkleX - 0.5, -9, 1, 5, '#fffbe0')}${rect(sparkleX - 2.5, -7, 5, 1, '#fffbe0')}</g>`,
  ].join('');
}
