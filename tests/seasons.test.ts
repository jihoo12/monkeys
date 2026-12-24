import assert from 'node:assert/strict';
import test from 'node:test';
import { demoHistory } from '../src/data/demo.ts';
import { simulateCivilization } from '../src/sim/engine.ts';
import { checkSvgCompatibility } from '../src/compat.ts';
import { renderCivilization } from '../src/render/render.ts';
import { paletteFor } from '../src/render/palette.ts';
import {
  SEASON_IDS,
  SEASON_WEATHER_CYCLE_SECONDS,
  applySeasonPalette,
  parseSeasonOption,
  planSeasonWeather,
  resolveSeason,
  seasonFor,
} from '../src/render/seasons.ts';
import { createRng } from '../src/util/rng.ts';

const history = demoHistory('medieval');
const state = simulateCivilization(history);

test('seasons follow meteorological months in both hemispheres', () => {
  assert.equal(seasonFor('2026-01-15')?.id, 'winter');
  assert.equal(seasonFor('2026-03-01')?.id, 'spring');
  assert.equal(seasonFor('2026-05-31')?.id, 'spring');
  assert.equal(seasonFor('2026-06-01')?.id, 'summer');
  assert.equal(seasonFor('2026-10-26')?.id, 'autumn');
  assert.equal(seasonFor('2026-12-07')?.id, 'winter');
  assert.equal(seasonFor('2026-12-07', true)?.id, 'summer');
  assert.equal(seasonFor('2026-07-04', true)?.id, 'winter');
  assert.equal(seasonFor('not-a-date'), null);
});

test('season options parse and resolve', () => {
  assert.equal(parseSeasonOption(''), 'auto');
  assert.equal(parseSeasonOption('North'), 'auto');
  assert.equal(parseSeasonOption('south'), 'south');
  assert.equal(parseSeasonOption('off'), 'none');
  assert.equal(parseSeasonOption('fall'), 'autumn');
  assert.equal(parseSeasonOption('WINTER'), 'winter');
  assert.throws(() => parseSeasonOption('monsoon'), /Unknown season/);
  assert.equal(resolveSeason('none', '2026-12-07'), null);
  assert.equal(resolveSeason('spring', '2026-12-07')?.id, 'spring');
  assert.equal(resolveSeason('south', '2026-12-07')?.id, 'summer');
});

test('every season tints the meadow and renders deterministically', () => {
  const base = paletteFor(state.age);
  const svgs = SEASON_IDS.map((season) => {
    assert.notEqual(applySeasonPalette(base, { id: season, name: season }).grass, undefined);
    const svg = renderCivilization(state, history, { holiday: 'none', season });
    assert.equal(svg, renderCivilization(state, history, { holiday: 'none', season }));
    assert.ok(svg.includes(`season-${season}`));
    assert.ok(svg.includes('class="season-wear"'), `${season} should dress monkeys for the season`);
    assert.ok(!svg.includes('class="costume"'), `${season} should not use holiday costume class`);
    const report = checkSvgCompatibility(svg);
    assert.ok(report.ok, `${season}: ${JSON.stringify(report.issues)}`);
    assert.ok(report.stats.bytes < 500_000, `${season} SVG is unexpectedly large (${report.stats.bytes} bytes)`);
    return svg;
  });
  assert.equal(new Set(svgs).size, SEASON_IDS.length);
  assert.notEqual(applySeasonPalette(base, { id: 'autumn', name: 'Autumn' }).grass, base.grass);
  assert.notEqual(applySeasonPalette(base, { id: 'winter', name: 'Winter' }).grass, base.grass);
  assert.notEqual(applySeasonPalette(base, { id: 'winter', name: 'Winter' }).skyTop, base.skyTop);
  assert.notEqual(applySeasonPalette(base, { id: 'autumn', name: 'Autumn' }).mountainFar, base.mountainFar);
});

test('each season adds its sky weather phenomena and skips daytime sky effects in space', () => {
  const expected: Record<(typeof SEASON_IDS)[number], string[]> = {
    spring: ['season-overcast', 'season-precip', 'season-rainbow', 'season-rain', 'season-petal'],
    summer: ['season-sunbeams', 'season-mote', 'season-flutter'],
    autumn: ['season-flock', 'season-wind', 'season-leaf'],
    winter: ['season-overcast', 'season-precip', 'season-frost-glow', 'season-snow-far', 'season-snow'],
  };
  for (const season of SEASON_IDS) {
    const svg = renderCivilization(state, history, { holiday: 'none', season });
    for (const marker of expected[season]) {
      assert.ok(svg.includes(`class="${marker}"`), `${season} missing element class="${marker}"`);
    }
  }

  // Summer butterflies and spring petals sit before the night veil so they dim after sunset.
  const summerSvg = renderCivilization(state, history, { holiday: 'none', season: 'summer' });
  const butterflyIndex = summerSvg.indexOf('class="season-flutter"');
  const nightIndex = summerSvg.indexOf('<rect class="night"');
  assert.ok(butterflyIndex > 0 && nightIndex > butterflyIndex, 'summer butterflies should render before the night veil');

  // Spring petals hide during rain showers via an inverse schedule track.
  const springSvg = renderCivilization(state, history, { holiday: 'none', season: 'spring' });
  const petalIndex = springSvg.indexOf('class="season-petals-wrap"');
  const springNightIndex = springSvg.indexOf('<rect class="night"');
  assert.ok(petalIndex > 0 && springNightIndex > petalIndex, 'spring petals should render before the night veil');
  assert.ok(springSvg.includes('@keyframes season-petals-wrap{0%{opacity:1}'));
  assert.ok(springSvg.includes('{opacity:0}') && springSvg.includes('100%{opacity:1}}'));

  // Spring and winter overcast clouds and precipitation start hidden on static
  // clear frames and cycle on a seeded multi-day schedule when animated.
  for (const season of ['spring', 'winter'] as const) {
    const svg = renderCivilization(state, history, { holiday: 'none', season });
    assert.ok(svg.includes('<g class="season-overcast" opacity="0">'), `${season} overcast should start hidden`);
    assert.ok(svg.includes('cloud-overcast-0'), `${season} should render foreground overcast cloud deck`);
    assert.ok(svg.includes('<g class="season-precip" opacity="0">'), `${season} precip should start hidden`);
    for (const track of ['season-overcast', 'season-precip']) {
      const match = svg.match(new RegExp(`@keyframes ${track}\\{([^}]+(?:\\}[^}]+)*)\\}`));
      assert.ok(match, `${season} missing @keyframes ${track}`);
      const stops = [...match[1]!.matchAll(/([0-9]+(?:\.[0-9]+)?)%\{/g)].map((m) => Number(m[1]));
      assert.ok(stops.length >= 6, `${season} ${track} should contain scheduled stops`);
      assert.equal(stops[0], 0);
      assert.equal(stops[stops.length - 1], 100);
      for (let i = 1; i < stops.length; i += 1) {
        assert.ok(stops[i]! > stops[i - 1]!, `${season} ${track} stops must strictly increase`);
      }
    }
  }

  const spaceHistory = demoHistory('space');
  const spaceState = simulateCivilization(spaceHistory);
  const spaceBase = paletteFor(spaceState.age);
  assert.equal(applySeasonPalette(spaceBase, { id: 'winter', name: 'Winter' }).skyTop, spaceBase.skyTop);

  for (const season of SEASON_IDS) {
    const svg = renderCivilization(spaceState, spaceHistory, { holiday: 'none', season });
    assert.ok(!svg.includes('class="season-overcast"'));
    assert.ok(!svg.includes('class="season-rainbow"'));
    assert.ok(!svg.includes('class="season-sunbeams"'));
    assert.ok(!svg.includes('class="season-flock"'));
    assert.ok(!svg.includes('class="season-rain"'));
    assert.ok(!svg.includes('class="season-petals-wrap"'));
    assert.ok(svg.includes('class="season-wear"'), `space ${season} should include seasonal wear/toppers`);
    const report = checkSvgCompatibility(svg);
    assert.ok(report.ok, `space ${season}: ${JSON.stringify(report.issues)}`);
  }
});

test('intermittent weather schedules are seeded, multi-day, and non-overlapping', () => {
  assert.equal(planSeasonWeather({ id: 'summer', name: 'Summer' }, createRng('a')), null);
  assert.equal(planSeasonWeather({ id: 'autumn', name: 'Autumn' }, createRng('a')), null);

  for (const season of [
    { id: 'spring' as const, name: 'Spring' },
    { id: 'winter' as const, name: 'Winter' },
  ]) {
    const first = planSeasonWeather(season, createRng('seed-1'));
    const repeat = planSeasonWeather(season, createRng('seed-1'));
    const other = planSeasonWeather(season, createRng('seed-2'));
    assert.ok(first);
    assert.deepEqual(first, repeat);
    assert.notDeepEqual(first, other);
    assert.equal(first.cycleSeconds, SEASON_WEATHER_CYCLE_SECONDS);
    assert.ok(first.events.length === 2 || first.events.length === 3);

    let prevEnd = 0;
    for (const event of first.events) {
      assert.ok(event.cloudStart > prevEnd, 'events must not overlap');
      assert.ok(event.precipStart > event.cloudStart, 'clouds must roll in before precipitation');
      assert.ok(event.precipEnd - event.precipStart >= 16, 'precipitation duration must be >= 16s');
      assert.ok(event.cloudEnd > event.precipEnd, 'clouds must clear after precipitation');
      if (season.id === 'spring') {
        assert.ok(event.rainbowStart !== undefined && event.rainbowEnd !== undefined);
        assert.ok(event.rainbowStart > event.precipEnd);
        assert.ok(event.rainbowEnd > event.cloudEnd);
        assert.ok(event.rainbowEnd < first.cycleSeconds);
        prevEnd = event.rainbowEnd;
      } else {
        assert.equal(event.rainbowStart, undefined);
        assert.ok(event.cloudEnd < first.cycleSeconds);
        prevEnd = event.cloudEnd;
      }
    }
  }
});

test('a holiday theme takes precedence over the season', () => {
  const svg = renderCivilization(state, history, { holiday: 'halloween', season: 'winter' });
  assert.ok(svg.includes('holiday-halloween'));
  assert.ok(!svg.includes('season-winter'));
  assert.ok(!svg.includes('season-snow'));
  assert.ok(!svg.includes('class="season-wear"'));
});

test('season none leaves the scene unchanged and static mode preserves seasonal art', () => {
  const plain = renderCivilization(state, history, { holiday: 'none', season: 'none' });
  assert.ok(!/season-/.test(plain));

  const staticWinter = renderCivilization(state, history, {
    holiday: 'none',
    season: 'winter',
    animation: false,
  });
  assert.ok(staticWinter.includes('season-winter'));
  assert.ok(staticWinter.includes('season-wear'));
  assert.ok(staticWinter.includes('season-snow-far'));
  assert.ok(!staticWinter.includes('@keyframes'));
  assert.ok(!staticWinter.includes('animation:'));
});
