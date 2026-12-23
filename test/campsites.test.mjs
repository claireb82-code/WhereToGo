import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPSITES, confirmed } from '../lib/campsites.mjs';
import { CAMPSITE } from '../lib/config.mjs';

const DAY = /^20\d\d-\d\d-\d\d$/;
const site = { drive_min: 60, dogs: 'yes', open: 'all-year', checked: '2026-12-23' };
const weekend = ['2026-12-26', '2026-12-27'];

test('every campsite has complete, believable fields', () => {
  assert.ok(CAMPSITES.length >= 20 && CAMPSITES.length <= 30);
  assert.equal(new Set(CAMPSITES.map((s) => s.id)).size, CAMPSITES.length);
  for (const s of CAMPSITES) {
    assert.ok(s.name && s.listing.startsWith('https://'), s.id);
    assert.ok(s.website === null || s.website.startsWith('https://'), s.id);
    assert.ok(s.lat > 45.5 && s.lat < 48.5 && s.lon > 7 && s.lon < 10.5, s.id);
    assert.ok(['yes', 'unknown'].includes(s.dogs), s.id);
    assert.ok(s.drive_min > 0 && s.drive_min <= CAMPSITE.maxDriveMinutes, s.id);
    assert.match(s.checked, DAY);
    if (typeof s.open === 'string') assert.ok(['all-year', 'unknown'].includes(s.open), s.id);
    else for (const [from, to] of s.open) { assert.match(from, DAY); assert.match(to, DAY); assert.ok(from < to, s.id); }
  }
});

test('unknown dog rules or opening dates are never treated as a yes', () => {
  assert.equal(confirmed(site, weekend).ok, true);
  assert.equal(confirmed({ ...site, dogs: 'unknown' }, weekend).ok, false);
  assert.equal(confirmed({ ...site, open: 'unknown' }, weekend).ok, false);
  assert.equal(confirmed({ ...site, drive_min: CAMPSITE.maxDriveMinutes + 1 }, weekend).ok, false);
});

test('an old check no longer counts', () => {
  assert.equal(confirmed({ ...site, checked: '2025-12-01' }, weekend).why, 'checked too long ago');
});

test('both days must fall in the confirmed season', () => {
  assert.equal(confirmed({ ...site, open: [['2026-12-01', '2026-12-26']] }, weekend).ok, false);
  assert.equal(confirmed({ ...site, open: [['2026-12-01', '2026-12-27']] }, weekend).ok, true);
});

test('a site that refuses dogs in summer is out only then', () => {
  const summer = { ...site, no_dogs: [['07-01', '08-31']] };
  assert.equal(confirmed(summer, ['2027-07-31', '2027-08-01']).ok, false);
  assert.equal(confirmed(summer, ['2027-06-26', '2027-06-27']).ok, true);
});
