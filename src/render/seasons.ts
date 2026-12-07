import type { Palette } from './palette.ts';
import { circle, ellipse, rect } from './svg.ts';
import { fallingParticles, leafShape, scatter } from './holidays.ts';
import type { Rng } from '../util/rng.ts';
import { parseDateString } from '../util/date.ts';

/**
 * Seasons.
 *
 * Holidays last a few days a year; seasons are always on. A season tints the
 * meadow and the foliage, scatters a little ground cover, and adds a light
 * particle layer. Like holidays, the season comes from the last day of the
 * contribution window, never from the wall clock. When a holiday theme is
 * active it takes precedence and the season layer is skipped.
 */

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

/**
 * `auto` uses northern-hemisphere months, `south` flips them, `none` disables
 * seasons, and an id forces that season.
 */
export type SeasonOption = SeasonId | 'auto' | 'south' | 'none';

export interface SeasonDefinition {
  id: SeasonId;
  name: string;
}

export const SEASONS: readonly SeasonDefinition[] = [
  { id: 'spring', name: 'Spring' },
  { id: 'summer', name: 'Summer' },
  { id: 'autumn', name: 'Autumn' },
  { id: 'winter', name: 'Winter' },
];

export const SEASON_IDS: readonly SeasonId[] = SEASONS.map((season) => season.id);

export function isSeasonId(value: string): value is SeasonId {
  return (SEASON_IDS as readonly string[]).includes(value);
}

/** Parse a CLI/action value into a season option. */
export function parseSeasonOption(value: string): SeasonOption {
  const normalized = value.trim().toLowerCase();
  if (normalized === '' || normalized === 'auto' || normalized === 'north') return 'auto';
  if (normalized === 'south') return 'south';
  if (normalized === 'none' || normalized === 'off') return 'none';
  if (normalized === 'fall') return 'autumn';
  if (isSeasonId(normalized)) return normalized;
  throw new Error(
    `Unknown season "${value}". Use auto, south, none, or one of: ${SEASON_IDS.join(', ')}.`,
  );
}

/** Meteorological season for a `YYYY-MM-DD` date. */
export function seasonFor(dateString: string, southern = false): SeasonDefinition | null {
  const date = parseDateString(dateString);
  if (Number.isNaN(date.getTime())) return null;
  const month = date.getUTCMonth(); // 0 = January
  const order: SeasonId[] = ['winter', 'spring', 'summer', 'autumn'];
  let index = Math.floor(((month + 1) % 12) / 3);
  if (southern) index = (index + 2) % 4;
  const id = order[index] ?? 'winter';
  return SEASONS.find((season) => season.id === id) ?? null;
}

export function resolveSeason(
  option: SeasonOption | undefined,
  dateString: string,
): SeasonDefinition | null {
  if (!option || option === 'auto') return seasonFor(dateString);
  if (option === 'south') return seasonFor(dateString, true);
  if (option === 'none') return null;
  return SEASONS.find((season) => season.id === option) ?? null;
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------

type Tint = Partial<Record<keyof Palette, [string, number]>>;

const TINTS: Record<SeasonId, Tint> = {
  spring: {
    grassLight: ['#c8f5a8', 0.3],
    jungleLight: ['#b8f0a0', 0.25],
  },
  summer: {
    grass: ['#3aa64a', 0.18],
    jungle: ['#2f8f3a', 0.15],
  },
  autumn: {
    grass: ['#b98a2f', 0.62],
    grassLight: ['#e0b050', 0.62],
    grassDark: ['#7a5420', 0.58],
    jungle: ['#b0542a', 0.38],
    jungleLight: ['#e0a030', 0.4],
    jungleDark: ['#6a3418', 0.32],
    leaf: ['#d9822b', 0.45],
    leafDark: ['#a0451c', 0.4],
  },
  winter: {
    grass: ['#dbe7ee', 0.55],
    grassLight: ['#ffffff', 0.6],
    grassDark: ['#9fb3c0', 0.5],
    jungle: ['#4a6a60', 0.3],
    jungleLight: ['#dfeaf0', 0.35],
    jungleDark: ['#2f4a48', 0.25],
  },
};

/** Blend the season's tints into an age palette. */
export function applySeasonPalette(palette: Palette, season: SeasonDefinition | null): Palette {
  if (!season) return palette;
  const result: Palette = { ...palette };
  for (const [key, tint] of Object.entries(TINTS[season.id]) as Array<[keyof Palette, [string, number]]>) {
    const base = palette[key];
    if (typeof base === 'string') (result as unknown as Record<string, unknown>)[key] = mix(base, tint[0], tint[1]);
  }
  return result;
}

function mix(from: string, to: string, t: number): string {
  const a = parseHex(from);
  const b = parseHex(to);
  if (!a || !b) return from;
  const channel = (i: number): string =>
    Math.round((a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

function parseHex(hex: string): [number, number, number] | null {
  const value = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return null;
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

// ---------------------------------------------------------------------------
// Art
// ---------------------------------------------------------------------------

const BLOSSOM = ['#ffc2d4', '#ffe4ec', '#ff9fbf'] as const;
const WILDFLOWER = ['#ffe066', '#ffffff', '#ff8fb0', '#b388ff'] as const;
const AUTUMN = ['#c0561f', '#e0a020', '#a86a2a', '#d9822b'] as const;
const BUTTERFLY = ['#ffd93d', '#6ee7f9', '#ff8fb0', '#ffffff'] as const;

/** Ground cover drawn over the meadow, beneath buildings and monkeys. */
export function renderSeasonTerrain(season: SeasonDefinition, rng: Rng): string {
  switch (season.id) {
    case 'spring':
      return scatter(rng, 56, 390, 466, (x, y, i) => {
        const color = BLOSSOM[i % BLOSSOM.length] ?? '#ffc2d4';
        return `${rect(x, y + 1, 1, 3, '#4f9a3a')}${circle(x + 0.5, y, 2.2, color)}${circle(x + 0.5, y, 0.8, '#ffe066')}`;
      });
    case 'summer':
      return scatter(rng, 22, 394, 466, (x, y, i) =>
        circle(x, y, 1.2, WILDFLOWER[i % WILDFLOWER.length] ?? '#ffe066', 'opacity="0.85"'),
      );
    case 'autumn':
      return scatter(rng, 40, 390, 468, (x, y, i) =>
        leafShape(x, y, 0.4 + (i % 3) * 0.12, AUTUMN[i % AUTUMN.length] ?? '#c0561f', i % 2 === 0),
      );
    case 'winter': {
      const parts: string[] = [];
      for (let i = 0; i < 22; i += 1) {
        const x = 10 + rng() * 940;
        const y = 394 + rng() * 66;
        parts.push(ellipse(x, y, 8 + rng() * 14, 1.6 + rng() * 2, '#ffffff', 'opacity="0.55"'));
      }
      return parts.join('');
    }
  }
  return '';
}

/** Light particle layer drawn above the village. */
export function renderSeasonOverlay(season: SeasonDefinition, rng: Rng): string {
  switch (season.id) {
    case 'spring':
      return fallingParticles(rng, 26, 'season-petal', BLOSSOM, (color, i) =>
        i % 2 === 0 ? ellipse(0, 0, 2.2, 1.3, color, 'opacity="0.9"') : rect(-1, -1, 2, 2, color, 'opacity="0.9"'),
      );
    case 'summer':
      return butterflies(rng);
    case 'autumn':
      return fallingParticles(rng, 16, 'season-leaf', AUTUMN, (color, i) => leafShape(0, 0, 0.9, color, i % 2 === 0));
    case 'winter':
      return fallingParticles(rng, 36, 'season-snow', ['#ffffff', '#eaf6ff'], (color, i) =>
        rect(-(i % 2) * 0.5, -(i % 2) * 0.5, 1.5 + (i % 2), 1.5 + (i % 2), color, 'opacity="0.85"'),
      );
  }
  return '';
}

function butterflies(rng: Rng): string {
  const parts: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const x = 40 + rng() * 880;
    const y = 360 + rng() * 80;
    const color = BUTTERFLY[i % BUTTERFLY.length] ?? '#ffd93d';
    parts.push(
      `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="season-flutter" style="animation-delay:-${(i * 0.9).toFixed(1)}s"><g class="season-wing">${rect(-3, -2, 3, 3, color)}${rect(1, -2, 3, 3, color)}${rect(-2, 1, 2, 2, color, 'opacity="0.8"')}${rect(1, 1, 2, 2, color, 'opacity="0.8"')}</g>${rect(0, -2, 1, 5, '#2a1a10')}</g></g>`,
    );
  }
  return parts.join('');
}

export const SEASON_CSS = `
.season-petal{animation:season-petal 10s linear infinite}
.season-leaf{animation:season-leaf 11s linear infinite}
.season-snow{animation:season-snow 9s linear infinite}
.season-flutter{animation:season-flutter 7s ease-in-out infinite alternate}
.season-wing{transform-box:fill-box;transform-origin:center;animation:season-wing .35s steps(2) infinite}
@keyframes season-petal{0%{transform:translate(0,-10px) rotate(0);opacity:0}10%{opacity:.9}100%{transform:translate(-30px,540px) rotate(300deg);opacity:0}}
@keyframes season-leaf{0%{transform:translate(0,-10px) rotate(0);opacity:0}10%{opacity:.9}100%{transform:translate(34px,540px) rotate(260deg);opacity:0}}
@keyframes season-snow{0%{transform:translateY(-12px);opacity:0}8%{opacity:.9}100%{transform:translateY(540px);opacity:0}}
@keyframes season-flutter{0%{transform:translate(0,0)}33%{transform:translate(14px,-10px)}66%{transform:translate(-8px,-16px)}100%{transform:translate(18px,-4px)}}
@keyframes season-wing{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.35)}}
@media (prefers-reduced-motion: reduce){.season-petal,.season-leaf,.season-snow,.season-flutter,.season-wing{animation:none!important}}
`;
