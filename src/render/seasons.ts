import type { CivilizationState } from '../types.ts';
import type { Palette } from './palette.ts';
import { circle, ellipse, line, poly, rect } from './svg.ts';
import { fallingParticles, leafShape, scatter } from './holidays.ts';
import type { Rng } from '../util/rng.ts';
import { parseDateString } from '../util/date.ts';

/**
 * Seasons.
 *
 * Holidays last a few days a year; seasons are always on. A season tints the
 * landscape and foliage, shapes sky weather and horizon atmosphere, scatters
 * seasonal ground cover, and dresses the monkeys in everyday weather gear.
 * Like holidays, the season comes from the last day of the contribution window,
 * never from the wall clock. When a holiday theme is active it takes precedence
 * and the season layer is skipped.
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

/**
 * Total multi-day cycle duration for intermittent seasonal weather fronts:
 * 6 in-scene days (each 120s day/night cycle = 720s = 12 minutes).
 */
export const SEASON_WEATHER_CYCLE_SECONDS = 720;

export interface SeasonWeatherEvent {
  /** Clouds begin rolling in (seconds from cycle start). */
  cloudStart: number;
  /** Overcast reaches full cover and precipitation begins. */
  precipStart: number;
  /** Precipitation ends and clouds begin parting. */
  precipEnd: number;
  /** Sky returns to clear. */
  cloudEnd: number;
  /** Post-shower rainbow window (spring only). */
  rainbowStart?: number;
  rainbowEnd?: number;
}

export interface SeasonWeatherSchedule {
  cycleSeconds: number;
  events: readonly SeasonWeatherEvent[];
}

/**
 * Deterministically plans 2–3 unevenly spaced passing weather fronts across
 * 6 in-scene days (~once every 2–3 in-scene days), each lasting a random
 * 16–42 seconds with cloud build-up before and clearing afterward.
 */
export function planSeasonWeather(
  season: SeasonDefinition,
  rng: Rng,
): SeasonWeatherSchedule | null {
  if (season.id !== 'spring' && season.id !== 'winter') return null;
  const cycleSeconds = SEASON_WEATHER_CYCLE_SECONDS;
  const count = rng() > 0.45 ? 3 : 2;
  const slotWidth = cycleSeconds / count;
  const events: SeasonWeatherEvent[] = [];

  for (let i = 0; i < count; i += 1) {
    const slotStart = i * slotWidth;
    const slotEnd = (i + 1) * slotWidth;
    const buildup = 6 + rng() * 5;
    const duration = 16 + rng() * 26;
    const clearing = 6 + rng() * 5;
    const rainbowTail = season.id === 'spring' ? 14 + rng() * 10 : 0;
    const span = buildup + duration + clearing + rainbowTail;
    const minStart = slotStart + (i === 0 ? 22 : 18);
    const maxStart = Math.max(minStart + 1, slotEnd - span - 18);
    const cloudStart = minStart + rng() * (maxStart - minStart);
    const precipStart = cloudStart + buildup;
    const precipEnd = precipStart + duration;
    const cloudEnd = precipEnd + clearing;
    if (season.id === 'spring') {
      events.push({
        cloudStart,
        precipStart,
        precipEnd,
        cloudEnd,
        rainbowStart: precipEnd + clearing * 0.35,
        rainbowEnd: cloudEnd + rainbowTail,
      });
    } else {
      events.push({ cloudStart, precipStart, precipEnd, cloudEnd });
    }
  }
  return { cycleSeconds, events };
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

/** Foliage and meadow tints applied across all ages (including space domes). */
const FOLIAGE_TINTS: Record<SeasonId, Tint> = {
  spring: {
    grass: ['#7bd868', 0.2],
    grassLight: ['#c8f5a8', 0.35],
    jungleLight: ['#b8f0a0', 0.28],
    leaf: ['#82df74', 0.2],
  },
  summer: {
    grass: ['#3aa64a', 0.22],
    grassDark: ['#2a7d3a', 0.16],
    jungle: ['#2f8f3a', 0.2],
    jungleLight: ['#54b858', 0.16],
  },
  autumn: {
    grass: ['#b98a2f', 0.62],
    grassLight: ['#e0b050', 0.62],
    grassDark: ['#7a5420', 0.58],
    jungle: ['#b0542a', 0.42],
    jungleLight: ['#e0a030', 0.44],
    jungleDark: ['#6a3418', 0.34],
    leaf: ['#d9822b', 0.48],
    leafDark: ['#a0451c', 0.42],
  },
  winter: {
    grass: ['#dbe7ee', 0.58],
    grassLight: ['#ffffff', 0.65],
    grassDark: ['#9fb3c0', 0.52],
    jungle: ['#4a6a60', 0.34],
    jungleLight: ['#dfeaf0', 0.42],
    jungleDark: ['#2f4a48', 0.28],
    leaf: ['#8ea8a6', 0.35],
    leafDark: ['#526b6c', 0.3],
  },
};

/** Sky, cloud, and mountain tints applied to non-space ages. */
const LANDSCAPE_TINTS: Record<SeasonId, Tint> = {
  spring: {
    skyTop: ['#78ccf2', 0.28],
    skyBottom: ['#ffe2ee', 0.34],
    haze: ['#e4f6e8', 0.32],
    cloud: ['#fff8fb', 0.42],
    mountainFar: ['#8ec49e', 0.3],
    mountainMid: ['#70ad84', 0.26],
    mountainNear: ['#56966a', 0.22],
  },
  summer: {
    skyTop: ['#2d8ae8', 0.34],
    skyBottom: ['#ffe492', 0.28],
    sun: ['#ffe659', 0.38],
    sunGlow: ['#ffaa14', 0.36],
    cloud: ['#ffffff', 0.45],
    mountainFar: ['#62a37a', 0.26],
    mountainMid: ['#4a8a62', 0.22],
  },
  autumn: {
    skyTop: ['#5d7ca4', 0.36],
    skyBottom: ['#ffba68', 0.52],
    haze: ['#f0b46a', 0.52],
    cloud: ['#ffebd0', 0.46],
    cloudShade: ['#d6ae86', 0.44],
    mountainFar: ['#a8805c', 0.48],
    mountainMid: ['#8e6442', 0.48],
    mountainNear: ['#724a2e', 0.44],
    silhouette: ['#6a4834', 0.38],
    silhouette2: ['#523424', 0.35],
  },
  winter: {
    skyTop: ['#86a7c4', 0.44],
    skyBottom: ['#ddeaf5', 0.5],
    haze: ['#e6f1f8', 0.58],
    cloud: ['#eef6fb', 0.5],
    cloudShade: ['#b4c8d8', 0.46],
    mountainFar: ['#a8bfd2', 0.54],
    mountainMid: ['#88a2b8', 0.52],
    mountainNear: ['#6a849c', 0.48],
    silhouette: ['#58728a', 0.44],
    silhouette2: ['#42586e', 0.4],
  },
};

/** Blend the season's tints into an age palette. */
export function applySeasonPalette(palette: Palette, season: SeasonDefinition | null): Palette {
  if (!season) return palette;
  const result: Palette = { ...palette };
  applyTintMap(result, palette, FOLIAGE_TINTS[season.id]);
  if (!palette.space) {
    applyTintMap(result, palette, LANDSCAPE_TINTS[season.id]);
  }
  return result;
}

function applyTintMap(target: Palette, source: Palette, tints: Tint): void {
  for (const [key, tint] of Object.entries(tints) as Array<[keyof Palette, [string, number]]>) {
    const base = source[key];
    if (typeof base === 'string') {
      (target as unknown as Record<string, unknown>)[key] = mix(base, tint[0], tint[1]);
    }
  }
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
// Sky and backdrop weather
// ---------------------------------------------------------------------------

const RAINBOW = ['#ff9eb5', '#ffd080', '#fff098', '#a6e4a2', '#8fd4f8', '#c6a8f0'] as const;
const BLOSSOM = ['#ffc2d4', '#ffe4ec', '#ff9fbf'] as const;
const WILDFLOWER = ['#ffe066', '#ffffff', '#ff8fb0', '#b388ff', '#ff9f43'] as const;
const AUTUMN = ['#c0561f', '#e0a020', '#a86a2a', '#d9822b', '#b83b2a'] as const;
const BUTTERFLY = ['#ffd93d', '#6ee7f9', '#ff8fb0', '#ffffff'] as const;

/**
 * Sky-level seasonal weather phenomena drawn behind clouds and mountains.
 * Daytime atmospheric effects skip the space age so its dark cosmos stays clean.
 */
export function renderSeasonSky(
  season: SeasonDefinition,
  rng: Rng,
  palette: Palette,
  state: CivilizationState,
): string {
  const isSpace = state.age.id === 'space';
  switch (season.id) {
    case 'spring': {
      if (isSpace) return '';
      // Overcast sky wash behind mountains/buildings during passing showers,
      // plus a pastel rainbow that emerges in daylight as clouds clear.
      const cx = 310;
      const cy = 398;
      const bands = RAINBOW.map((color, index) => {
        const r = 248 - index * 5;
        return `<path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="${color}" stroke-width="5" opacity="0.26"/>`;
      }).join('');
      const skyWash = `<g class="season-overcast" opacity="0">${rect(0, 0, 960, 386, '#7a90a6', 'opacity="0.62"')}${rect(
        0,
        240,
        960,
        146,
        '#9ab0c4',
        'opacity="0.35"',
      )}</g>`;
      const rainbow = `<g class="sun"><g class="season-rainbow-wrap" opacity="0"><g class="season-rainbow">${bands}</g></g></g>`;
      return `${skyWash}${rainbow}`;
    }
    case 'summer': {
      if (isSpace) return '';
      // Soft diagonal sunbeams radiating from the sun at (792, 110).
      const rays: Array<[number, number, number]> = [
        [752, 134, 610],
        [774, 146, 686],
        [798, 150, 768],
        [824, 142, 858],
        [734, 118, 535],
      ];
      const beams = rays
        .map(([sx, sy, bx], i) =>
          poly(
            [
              [sx - 5, sy],
              [sx + 5, sy],
              [bx + 26, 392],
              [bx - 26, 392],
            ],
            palette.sunGlow,
            `class="season-sunbeam" opacity="${(0.055 + (i % 2) * 0.02).toFixed(3)}" style="animation-delay:-${(
              i * 1.4
            ).toFixed(1)}s"`,
          ),
        )
        .join('');
      return `<g class="sun"><g class="season-sunbeams">${beams}</g></g>`;
    }
    case 'autumn': {
      if (isSpace) return '';
      // Distant V-formation of migrating birds gliding across the golden sky.
      const leadX = 430 + rng() * 90;
      const leadY = 124 + rng() * 24;
      const offsets: Array<[number, number, number]> = [
        [0, 0, 1],
        [-18, -9, 0.85],
        [-34, -17, 0.72],
        [-48, -23, 0.62],
        [-16, 11, 0.85],
        [-32, 20, 0.72],
        [-46, 27, 0.6],
      ];
      const flock = offsets
        .map(
          ([dx, dy, scale]) =>
            `<g transform="translate(${(leadX + dx).toFixed(1)} ${(leadY + dy).toFixed(
              1,
            )}) scale(${scale})"><path d="M-7 1 L-2 -3 L0 0 L2 -3 L7 1" fill="none" stroke="${
              palette.silhouette2
            }" stroke-width="1.8" stroke-linecap="square" opacity="0.72"/></g>`,
        )
        .join('');
      return `<g class="season-flock">${flock}</g>`;
    }
    case 'winter': {
      // Soft icy horizontal mist strata behind the snow-covered ridges, plus
      // a cloudy sky wash that fades in during passing snow squalls.
      const parts: string[] = [];
      if (!isSpace) {
        parts.push(
          `<g class="season-frost-glow">${rect(0, 268, 960, 18, '#eaf6ff', 'opacity="0.09"')}${rect(
            0,
            292,
            960,
            26,
            '#e2f2fc',
            'opacity="0.12"',
          )}${rect(0, 322, 960, 30, '#e6f3fc', 'opacity="0.14"')}</g>`,
        );
        parts.push(
          `<g class="season-overcast" opacity="0">${rect(0, 0, 960, 386, '#9cb2c6', 'opacity="0.58"')}${rect(
            0,
            230,
            960,
            156,
            '#c4d6e4',
            'opacity="0.36"',
          )}</g>`,
        );
      }
      parts.push(rect(0, 342, 960, 46, '#eaf5fc', `opacity="${isSpace ? '0.07' : '0.22'}"`));
      return parts.join('');
    }
  }
  return '';
}

/**
 * Mid-depth seasonal atmosphere drawn behind ground/buildings and in front of
 * mountains and silhouettes.
 */
export function renderSeasonBackdrop(
  season: SeasonDefinition,
  rng: Rng,
  palette: Palette,
  state: CivilizationState,
): string {
  const isSpace = state.age.id === 'space';
  switch (season.id) {
    case 'spring':
      if (isSpace) return '';
      // Soft fresh morning mist hugging the distant treeline.
      return `${rect(0, 362, 960, 22, '#fff5f8', 'opacity="0.16"')}${rect(
        0,
        374,
        960,
        12,
        palette.haze,
        'opacity="0.16"',
      )}`;
    case 'summer':
      if (isSpace) return '';
      // Warm golden shimmer along the far horizon.
      return rect(0, 358, 960, 26, palette.sunGlow, 'opacity="0.08"');
    case 'autumn': {
      // Delicate translucent wind-gust ribbons sweeping behind the village.
      const parts: string[] = [];
      const gusts: Array<[number, number, number]> = [
        [110, 224, 96],
        [490, 192, 110],
        [720, 258, 84],
      ];
      gusts.forEach(([x, y, w], index) => {
        const yJitter = y + (rng() - 0.5) * 20;
        const d = `M ${x} ${yJitter.toFixed(1)} Q ${(x + w * 0.45).toFixed(1)} ${(
          yJitter - 10
        ).toFixed(1)} ${(x + w).toFixed(1)} ${yJitter.toFixed(1)} Q ${(x + w + 10).toFixed(1)} ${(
          yJitter - 8
        ).toFixed(1)} ${(x + w - 4).toFixed(1)} ${(yJitter - 14).toFixed(1)}`;
        parts.push(
          `<g class="season-wind" style="animation-delay:-${(index * 2.6).toFixed(
            1,
          )}s"><path d="${d}" fill="none" stroke="${
            isSpace ? palette.accent2 : '#fff3dc'
          }" stroke-width="1.6" stroke-linecap="round" opacity="${isSpace ? '0.2' : '0.32'}"/></g>`,
        );
      });
      return parts.join('');
    }
    case 'winter': {
      // Far-depth snowfall drifting slowly behind buildings during passing
      // snow squalls + subtle frosty horizon haze.
      const farSnow = `<g class="season-precip" opacity="0">${fallingParticles(
        rng,
        22,
        'season-snow-far',
        ['#eaf6ff', '#ffffff'],
        (color) => rect(-0.5, -0.5, 1.2, 1.2, color, 'opacity="0.55"'),
        12,
        1.8,
      )}</g>`;
      const mist = rect(0, 360, 960, 26, '#edf6fc', `opacity="${isSpace ? '0.08' : '0.22'}"`);
      return `${mist}${farSnow}`;
    }
  }
  return '';
}

/**
 * Overcast cloud deck drawn above the sun, stars, and moon (below the header)
 * so passing spring showers and winter snow squalls roll in under a genuinely
 * cloudy sky both by day and by night.
 */
export function renderSeasonCloudDeck(
  season: SeasonDefinition,
  rng: Rng,
  palette: Palette,
  state: CivilizationState,
): string {
  if (state.age.id === 'space') return '';
  if (season.id !== 'spring' && season.id !== 'winter') return '';

  const isWinter = season.id === 'winter';
  const canopyTop = isWinter ? '#b8cad8' : '#7b91a6';
  const canopyMid = isWinter ? '#a3b8c9' : '#697f94';
  const canopyLow = isWinter ? '#94acc0' : '#5b7085';
  const cloudTop = isWinter ? '#e6f0f8' : '#9eb3c6';
  const cloudMid = isWinter ? '#c4d5e2' : '#7c92a7';
  const cloudUnder = isWinter ? '#91a8bc' : '#54687d';
  const dimFill = isWinter ? '#8aa4ba' : '#3a4e64';
  const dimOpacity = isWinter ? '0.14' : '0.16';

  const banks: Array<[number, number, number]> = [
    [68, 102, 2.2],
    [232, 92, 2.5],
    [408, 106, 2.3],
    [576, 94, 2.4],
    [736, 104, 2.5],
    [838, 114, 2.7],
    [936, 98, 2.1],
  ];
  const placedBanks = banks.map(([x, y, scale], index) => ({
    x: x + (rng() - 0.5) * 18,
    y: y + (rng() - 0.5) * 8,
    scale,
    index,
  }));

  const puffs = placedBanks
    .map(
      ({ x, y, scale, index }) =>
        `<g transform="translate(${x.toFixed(1)} ${y.toFixed(
          1,
        )}) scale(${scale})"><g class="cloud cloud-overcast-${index}" style="animation-delay:-${(
          index * 2.7
        ).toFixed(1)}s">${rect(-34, 4, 68, 10, cloudUnder)}${rect(-30, -3, 60, 10, cloudMid)}${rect(
          -22,
          -10,
          44,
          9,
          cloudMid,
        )}${rect(-14, -15, 28, 7, cloudTop)}${rect(-26, -4, 18, 4, cloudTop, 'opacity="0.7"')}${rect(
          4,
          -9,
          16,
          3,
          cloudTop,
          'opacity="0.6"',
        )}</g></g>`,
    )
    .join('');

  // Shade only the cloud canopy and puff silhouettes at night so empty sky
  // below the cloud deck is never double-darkened.
  const nightPuffs = placedBanks
    .map(
      ({ x, y, scale, index }) =>
        `<g transform="translate(${x.toFixed(1)} ${y.toFixed(
          1,
        )}) scale(${scale})"><g class="cloud cloud-overcast-${index}" style="animation-delay:-${(
          index * 2.7
        ).toFixed(1)}s">${rect(-34, 4, 68, 10, palette.night)}${rect(-30, -3, 60, 10, palette.night)}${rect(
          -22,
          -10,
          44,
          9,
          palette.night,
        )}${rect(-14, -15, 28, 7, palette.night)}</g></g>`,
    )
    .join('');

  const nightMatch = `<g class="night" opacity="0" style="--night-opacity:${palette.nightOpacity}">${rect(
    0,
    0,
    960,
    96,
    palette.night,
  )}${nightPuffs}</g>`;

  return `<g class="season-overcast" opacity="0">${rect(0, 0, 960, 500, dimFill, `opacity="${dimOpacity}"`)}${rect(
    0,
    0,
    960,
    72,
    canopyTop,
    'opacity="0.92"',
  )}${rect(0, 72, 960, 24, canopyMid, 'opacity="0.82"')}${rect(0, 96, 960, 24, canopyLow, 'opacity="0.52"')}${puffs}${nightMatch}</g>`;
}

// ---------------------------------------------------------------------------
// Ground cover and foreground particles
// ---------------------------------------------------------------------------

const TULIP = ['#ff7fa8', '#ffd954', '#c59eff', '#ff9e7a'] as const;

/** Ground cover drawn over the meadow, beneath buildings and monkeys. */
export function renderSeasonTerrain(season: SeasonDefinition, rng: Rng): string {
  switch (season.id) {
    case 'spring': {
      // Soft fresh-green sunlit meadow patches + dew puddles + tulips & blossoms.
      const dapples: string[] = [];
      for (let i = 0; i < 7; i += 1) {
        const x = 60 + i * 140 + (rng() - 0.5) * 40;
        const y = 398 + rng() * 44;
        dapples.push(ellipse(x, y, 28 + rng() * 24, 5 + rng() * 3, '#d8f9b8', 'opacity="0.22"'));
      }
      const puddles: string[] = [];
      for (let i = 0; i < 6; i += 1) {
        const x = 60 + rng() * 840;
        const y = 408 + rng() * 44;
        const rx = 7 + rng() * 6;
        puddles.push(
          `${ellipse(x, y, rx, 1.9, '#a6daf5', 'opacity="0.44"')}${rect(
            x - rx * 0.4,
            y - 0.5,
            rx * 0.7,
            0.8,
            '#ffffff',
            'opacity="0.6"',
          )}`,
        );
      }
      const flowers = scatter(rng, 68, 389, 466, (x, y, i) => {
        if (i % 4 === 0) {
          // Crisp pixel tulip cluster.
          const color = TULIP[Math.floor(i / 4) % TULIP.length] ?? '#ff7fa8';
          return `${rect(x, y - 1, 1, 5, '#3e8e38')}${rect(x - 1, y + 1, 1, 2, '#5cb54f')}${rect(
            x - 1,
            y - 4,
            3,
            3,
            color,
          )}${rect(x - 1, y - 5, 1, 1, color)}${rect(x + 1, y - 5, 1, 1, color)}`;
        }
        const color = BLOSSOM[i % BLOSSOM.length] ?? '#ffc2d4';
        return `${rect(x, y + 1, 1, 3, '#4f9a3a')}${circle(x + 0.5, y, 2.2, color)}${circle(x + 0.5, y, 0.8, '#ffe066')}`;
      });
      return `${dapples.join('')}${puddles.join('')}${flowers}`;
    }
    case 'summer': {
      // Warm sun-dappled patches across the lush meadow + tall pixel sunflowers & wildflowers.
      const dapples: string[] = [];
      for (let i = 0; i < 8; i += 1) {
        const x = 50 + i * 124 + (rng() - 0.5) * 36;
        const y = 398 + rng() * 46;
        dapples.push(ellipse(x, y, 30 + rng() * 24, 5 + rng() * 3, '#e8f48c', 'opacity="0.18"'));
      }
      const blooms = scatter(rng, 44, 391, 466, (x, y, i) => {
        if (i % 4 === 0) {
          // Tall pixel sunflower.
          return `${rect(x, y - 2, 1.5, 7, '#358435')}${rect(x - 2, y + 1, 2, 1.5, '#4aa844')}${rect(
            x + 1.5,
            y,
            2,
            1.5,
            '#4aa844',
          )}${circle(x + 0.7, y - 3, 2.9, '#ffd93d')}${circle(x + 0.7, y - 3, 1.3, '#6b3f1d')}`;
        }
        return circle(x, y, 1.5, WILDFLOWER[i % WILDFLOWER.length] ?? '#ffe066', 'opacity="0.9"');
      });
      return `${dapples.join('')}${blooms}`;
    }
    case 'autumn': {
      // Blown autumn leaf drifts + scattered leaves + tiny woodland mushrooms & acorns.
      const drifts: string[] = [];
      for (let i = 0; i < 9; i += 1) {
        const x = 40 + i * 110 + (rng() - 0.5) * 32;
        const y = 396 + rng() * 54;
        drifts.push(
          `${ellipse(x, y, 14 + rng() * 14, 2.4 + rng() * 1.4, '#c06824', 'opacity="0.34"')}${ellipse(
            x + 4,
            y - 0.5,
            8 + rng() * 8,
            1.6,
            '#e09a2c',
            'opacity="0.38"',
          )}`,
        );
      }
      const litter = scatter(rng, 58, 389, 468, (x, y, i) =>
        leafShape(x, y, 0.45 + (i % 3) * 0.14, AUTUMN[i % AUTUMN.length] ?? '#c0561f', i % 2 === 0),
      );
      const accents: string[] = [];
      for (let i = 0; i < 10; i += 1) {
        const x = 34 + rng() * 892;
        const y = 404 + rng() * 52;
        if (i % 2 === 0) {
          // Tiny red-capped autumn toadstool mushroom.
          accents.push(
            `${rect(x, y - 2, 2, 3, '#f2e8d4')}${rect(x - 2, y - 5, 6, 3, '#c8402e')}${rect(
              x - 1,
              y - 6,
              4,
              1,
              '#d8523c',
            )}${rect(x - 1, y - 4, 1, 1, '#fff6e4')}${rect(x + 2, y - 4, 1, 1, '#fff6e4')}`,
          );
        } else {
          // Tiny woodland acorn.
          accents.push(
            `${rect(x - 1, y - 3, 4, 2, '#6b3f1d')}${rect(x, y - 1, 2, 2, '#b0783c')}${rect(
              x + 0.5,
              y - 4,
              1,
              1,
              '#4a2b14',
            )}`,
          );
        }
      }
      return `${drifts.join('')}${litter}${accents.join('')}`;
    }
    case 'winter': {
      // Layered rolling snowdrifts, frozen ice-sheen patches, and crisp frost sparkles.
      const parts: string[] = [
        rect(0, 382, 960, 5, '#f4fafe', 'opacity="0.82"'),
      ];
      // Wide rolling snowbanks along the upper and mid meadow.
      for (let i = 0; i < 10; i += 1) {
        const x = 30 + i * 102 + (rng() - 0.5) * 34;
        const y = 392 + (i % 3) * 18 + rng() * 10;
        const rx = 34 + rng() * 26;
        parts.push(
          `${ellipse(x, y + 1.5, rx, 4.5, '#c6dbe8', 'opacity="0.45"')}${ellipse(
            x,
            y,
            rx * 0.92,
            3.6,
            '#ffffff',
            'opacity="0.68"',
          )}`,
        );
      }
      // Pale frozen ice-sheen patches reflecting the cool winter sky.
      for (let i = 0; i < 4; i += 1) {
        const x = 110 + i * 230 + (rng() - 0.5) * 60;
        const y = 416 + rng() * 30;
        const rx = 18 + rng() * 12;
        parts.push(
          `${ellipse(x, y, rx, 3.2, '#b2d8ee', 'opacity="0.52"')}${line(
            x - rx * 0.45,
            y - 0.8,
            x + rx * 0.15,
            y - 0.8,
            '#ffffff',
            1,
            'opacity="0.72"',
          )}${line(x - rx * 0.1, y + 1, x + rx * 0.4, y + 1, '#e8f6ff', 0.8, 'opacity="0.65"')}`,
        );
      }
      for (let i = 0; i < 20; i += 1) {
        const x = 14 + rng() * 932;
        const y = 394 + rng() * 64;
        parts.push(ellipse(x, y, 8 + rng() * 14, 1.6 + rng() * 2, '#ffffff', 'opacity="0.62"'));
      }
      // Crisp ice sparkles across the snow cover.
      for (let i = 0; i < 20; i += 1) {
        const x = 20 + rng() * 920;
        const y = 388 + rng() * 68;
        parts.push(rect(x, y, 1.6, 1.6, '#dff6ff', 'opacity="0.88"'));
      }
      return parts.join('');
    }
  }
  return '';
}

/**
 * Mid-foreground seasonal flora/wildlife drawn above monkeys/props and before
 * the night veil so it dims naturally with the village after sunset.
 */
export function renderSeasonForeground(
  season: SeasonDefinition,
  rng: Rng,
  state?: CivilizationState,
): string {
  const isSpace = state?.age.id === 'space';
  if (season.id === 'spring') {
    const petals = fallingParticles(
      rng,
      26,
      'season-petal',
      BLOSSOM,
      (color, i) => {
        const spinDur = (1.8 + (i % 5) * 0.3).toFixed(1);
        const spinDelay = ((i * 0.37) % 2.4).toFixed(2);
        const dir = i % 2 === 0 ? 'normal' : 'reverse';
        const scale = (0.85 + (i % 3) * 0.16).toFixed(2);
        return `<g transform="scale(${scale})"><g class="season-petal-spin" style="animation-duration:${spinDur}s;animation-delay:-${spinDelay}s;animation-direction:${dir}">${poly(
          [
            [-2.6, 0],
            [-1.1, -1.7],
            [1.4, -1.5],
            [2.7, -0.5],
            [1.7, 0.1],
            [2.5, 0.9],
            [1, 1.7],
            [-1.2, 1.5],
          ],
          color,
          'opacity="0.92"',
        )}${rect(-1, -0.5, 1.6, 1, '#fff6f9', 'opacity="0.65"')}</g></g>`;
      },
      9.5,
      1.4,
    );
    return isSpace ? petals : `<g class="season-petals-wrap">${petals}</g>`;
  }
  if (season.id === 'summer') {
    return butterflies(rng);
  }
  return '';
}

/** Weather particle layer drawn above the village. */
export function renderSeasonOverlay(
  season: SeasonDefinition,
  rng: Rng,
  state?: CivilizationState,
): string {
  const isSpace = state?.age.id === 'space';
  switch (season.id) {
    case 'spring': {
      if (isSpace) return '';
      // Brisk slanted spring rain streaks, active only while rainclouds pass.
      return `<g class="season-precip" opacity="0">${fallingParticles(
        rng,
        36,
        'season-rain',
        ['#d6f2ff', '#ffffff'],
        (color) => line(0, 0, -3, 12, color, 1.1, 'opacity="0.5"'),
        0.7,
        0.1,
      )}</g>`;
    }
    case 'summer': {
      if (isSpace) return '';
      // Warm drifting sunlit pollen/light motes (daytime only, synced with .sun).
      const motes: string[] = [];
      for (let i = 0; i < 12; i += 1) {
        const x = 30 + rng() * 900;
        const y = 160 + rng() * 280;
        motes.push(
          `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle class="season-mote" cx="0" cy="0" r="${
            i % 3 === 0 ? 1.5 : 1
          }" fill="#fff5b8" opacity="0.55" style="animation-delay:-${(i * 0.7).toFixed(1)}s"/></g>`,
        );
      }
      return `<g class="sun">${motes.join('')}</g>`;
    }
    case 'autumn': {
      const leaves = fallingParticles(rng, 20, 'season-leaf', AUTUMN, (color, i) =>
        leafShape(0, 0, 0.9, color, i % 2 === 0),
      );
      return leaves;
    }
    case 'winter':
      return `<g class="season-precip" opacity="0">${fallingParticles(
        rng,
        40,
        'season-snow',
        ['#ffffff', '#eaf6ff'],
        (color, i) =>
          rect(-(i % 2) * 0.5, -(i % 2) * 0.5, 1.5 + (i % 2), 1.5 + (i % 2), color, 'opacity="0.9"'),
      )}</g>`;
  }
  return '';
}

function butterflies(rng: Rng): string {
  const parts: string[] = [];
  for (let i = 0; i < 8; i += 1) {
    const x = 40 + rng() * 880;
    const y = 345 + rng() * 95;
    const color = BUTTERFLY[i % BUTTERFLY.length] ?? '#ffd93d';
    parts.push(
      `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="season-flutter" style="animation-delay:-${(i * 0.85).toFixed(1)}s"><g class="season-wing">${rect(-3, -2, 3, 3, color)}${rect(1, -2, 3, 3, color)}${rect(-2, 1, 2, 2, color, 'opacity="0.8"')}${rect(1, 1, 2, 2, color, 'opacity="0.8"')}</g>${rect(0, -2, 1, 5, '#2a1a10')}</g></g>`,
    );
  }
  return parts.join('');
}

const SEASON_CSS_MAP: Record<SeasonId, string> = {
  spring: `
.season-petal{animation:season-petal 11s linear infinite}
.season-petal-spin{transform-box:fill-box;transform-origin:center;animation:season-petal-spin 2.2s ease-in-out infinite}
.season-rain{animation:season-rain .9s linear infinite}
@keyframes season-petal{0%{transform:translate(-95px,-18px);opacity:0}9%{opacity:.94}26%{transform:translate(-8px,62px)}44%{transform:translate(56px,92px)}65%{transform:translate(136px,182px)}82%{transform:translate(188px,226px);opacity:.9}100%{transform:translate(268px,326px);opacity:0}}
@keyframes season-petal-spin{0%{transform:rotate(0deg) scale(1,1)}25%{transform:rotate(95deg) scale(.92,.22)}50%{transform:rotate(190deg) scale(.9,-.95)}75%{transform:rotate(280deg) scale(.96,.2)}100%{transform:rotate(360deg) scale(1,1)}}
@keyframes season-rain{0%{transform:translate(16px,-18px);opacity:0}12%{opacity:.85}88%{opacity:.85}100%{transform:translate(-64px,540px);opacity:0}}
@media (prefers-reduced-motion: reduce){.season-petal,.season-petal-spin,.season-rain{animation:none!important}}
`,
  summer: `
.season-flutter{animation:season-flutter 7s ease-in-out infinite alternate}
.season-wing{transform-box:fill-box;transform-origin:center;animation:season-wing .35s steps(2) infinite}
.season-sunbeam{animation:season-sunbeam 8s ease-in-out infinite alternate}
.season-mote{animation:season-mote 6s ease-in-out infinite alternate}
@keyframes season-flutter{0%{transform:translate(0,0)}33%{transform:translate(14px,-10px)}66%{transform:translate(-8px,-16px)}100%{transform:translate(18px,-4px)}}
@keyframes season-wing{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.35)}}
@keyframes season-sunbeam{from{opacity:.04}to{opacity:.1}}
@keyframes season-mote{from{transform:translate(0,0);opacity:.28}to{transform:translate(8px,-10px);opacity:.72}}
@media (prefers-reduced-motion: reduce){.season-flutter,.season-wing,.season-sunbeam,.season-mote{animation:none!important}}
`,
  autumn: `
.season-leaf{animation:season-leaf 10s linear infinite}
.season-wind{animation:season-wind 8s ease-in-out infinite}
.season-flock{animation:season-flock 18s ease-in-out infinite alternate}
@keyframes season-leaf{0%{transform:translate(-18px,-10px) rotate(0);opacity:0}10%{opacity:.92}100%{transform:translate(64px,540px) rotate(320deg);opacity:0}}
@keyframes season-wind{0%{transform:translateX(-28px);opacity:0}25%{opacity:.85}75%{opacity:.7}100%{transform:translateX(44px);opacity:0}}
@keyframes season-flock{from{transform:translate(-20px,3px)}to{transform:translate(28px,-6px)}}
@media (prefers-reduced-motion: reduce){.season-leaf,.season-wind,.season-flock{animation:none!important}}
`,
  winter: `
.season-snow{animation:season-snow 9s linear infinite}
.season-snow-far{animation:season-snow-far 15s linear infinite}
.season-frost-glow{animation:season-frost-glow 12s ease-in-out infinite alternate}
@keyframes season-snow{0%{transform:translate(0,-12px);opacity:0}8%{opacity:.9}50%{transform:translate(12px,264px);opacity:.9}100%{transform:translate(-8px,540px);opacity:0}}
@keyframes season-snow-far{0%{transform:translate(0,-10px);opacity:0}10%{opacity:.6}100%{transform:translate(-14px,520px);opacity:0}}
@keyframes season-frost-glow{from{opacity:.5}to{opacity:1}}
@media (prefers-reduced-motion: reduce){.season-snow,.season-snow-far,.season-frost-glow{animation:none!important}}
`,
};

function pct(seconds: number, total: number): string {
  return `${Math.max(0, Math.min(100, (seconds / total) * 100)).toFixed(2)}%`;
}

function buildWeatherScheduleCss(schedule: SeasonWeatherSchedule): string {
  const total = schedule.cycleSeconds;
  const cloudStops: string[] = ['0%{opacity:0}'];
  const precipStops: string[] = ['0%{opacity:0}'];
  const petalStops: string[] = ['0%{opacity:1}'];
  const rainbowStops: string[] = ['0%{opacity:0}'];
  let hasRainbow = false;

  for (const event of schedule.events) {
    cloudStops.push(
      `${pct(event.cloudStart, total)}{opacity:0}`,
      `${pct(event.precipStart, total)}{opacity:1}`,
      `${pct(event.precipEnd, total)}{opacity:1}`,
      `${pct(event.cloudEnd, total)}{opacity:0}`,
    );
    const fade = Math.min(2.5, (event.precipEnd - event.precipStart) * 0.25);
    precipStops.push(
      `${pct(event.precipStart, total)}{opacity:0}`,
      `${pct(event.precipStart + fade, total)}{opacity:1}`,
      `${pct(event.precipEnd - fade, total)}{opacity:1}`,
      `${pct(event.precipEnd, total)}{opacity:0}`,
    );
    if (event.rainbowStart !== undefined && event.rainbowEnd !== undefined) {
      hasRainbow = true;
      // Hide drifting petals while rain is falling; bring them back as it stops.
      petalStops.push(
        `${pct(event.precipStart, total)}{opacity:1}`,
        `${pct(event.precipStart + fade, total)}{opacity:0}`,
        `${pct(event.precipEnd - fade, total)}{opacity:0}`,
        `${pct(event.precipEnd, total)}{opacity:1}`,
      );
      const peakStart = Math.min(event.cloudEnd + 2, event.rainbowEnd - 4);
      const peakEnd = Math.max(peakStart + 1, event.rainbowEnd - 4);
      rainbowStops.push(
        `${pct(event.rainbowStart, total)}{opacity:0}`,
        `${pct(peakStart, total)}{opacity:1}`,
        `${pct(peakEnd, total)}{opacity:1}`,
        `${pct(event.rainbowEnd, total)}{opacity:0}`,
      );
    }
  }

  cloudStops.push('100%{opacity:0}');
  precipStops.push('100%{opacity:0}');
  petalStops.push('100%{opacity:1}');
  rainbowStops.push('100%{opacity:0}');

  const rules: string[] = [
    `.season-overcast{animation:season-overcast ${total}s linear infinite}`,
    `.season-precip{animation:season-precip ${total}s linear infinite}`,
    `@keyframes season-overcast{${cloudStops.join('')}}`,
    `@keyframes season-precip{${precipStops.join('')}}`,
  ];
  const reduced = ['.season-overcast', '.season-precip'];
  if (hasRainbow) {
    rules.push(`.season-petals-wrap{animation:season-petals-wrap ${total}s linear infinite}`);
    rules.push(`@keyframes season-petals-wrap{${petalStops.join('')}}`);
    rules.push(`.season-rainbow-wrap{animation:season-rainbow-wrap ${total}s linear infinite}`);
    rules.push(`@keyframes season-rainbow-wrap{${rainbowStops.join('')}}`);
    reduced.push('.season-petals-wrap', '.season-rainbow-wrap');
  }
  rules.push(`@media (prefers-reduced-motion: reduce){${reduced.join(',')}{animation:none!important}}`);
  return `\n${rules.join('\n')}\n`;
}

export function seasonCss(season: SeasonDefinition, schedule?: SeasonWeatherSchedule | null): string {
  const base = SEASON_CSS_MAP[season.id];
  return schedule ? `${base}${buildWeatherScheduleCss(schedule)}` : base;
}

export const SEASON_CSS = Object.values(SEASON_CSS_MAP).join('');
