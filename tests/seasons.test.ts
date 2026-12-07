import assert from 'node:assert/strict';
import test from 'node:test';
import { demoHistory } from '../src/data/demo.ts';
import { simulateCivilization } from '../src/sim/engine.ts';
import { checkSvgCompatibility } from '../src/compat.ts';
import { renderCivilization } from '../src/render/render.ts';
import { paletteFor } from '../src/render/palette.ts';
import {
  SEASON_IDS,
  applySeasonPalette,
  parseSeasonOption,
  resolveSeason,
  seasonFor,
} from '../src/render/seasons.ts';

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
    const report = checkSvgCompatibility(svg);
    assert.ok(report.ok, `${season}: ${JSON.stringify(report.issues)}`);
    return svg;
  });
  assert.equal(new Set(svgs).size, SEASON_IDS.length);
  assert.notEqual(applySeasonPalette(base, { id: 'autumn', name: 'Autumn' }).grass, base.grass);
  assert.notEqual(applySeasonPalette(base, { id: 'winter', name: 'Winter' }).grass, base.grass);
});

test('a holiday theme takes precedence over the season', () => {
  const svg = renderCivilization(state, history, { holiday: 'halloween', season: 'winter' });
  assert.ok(svg.includes('holiday-halloween'));
  assert.ok(!svg.includes('season-winter'));
  assert.ok(!svg.includes('season-snow'));
});

test('season none leaves the scene unchanged', () => {
  const plain = renderCivilization(state, history, { holiday: 'none', season: 'none' });
  assert.ok(!/season-/.test(plain));
});
