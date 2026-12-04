import test from 'node:test';
import assert from 'node:assert/strict';
import { titleFromFile, sortVideos } from '../app/videos.js';

test('strips leading number and extension', () => {
  assert.equal(titleFromFile('01 Keluarga Pak Long.mp4'), 'Keluarga Pak Long');
});
test('dash prefix and underscores become spaces', () => {
  assert.equal(titleFromFile('02-Mak_Ngah.MOV'), 'Mak Ngah');
});
test('keeps a trailing number', () => {
  assert.equal(titleFromFile('Keluarga 2026.mp4'), 'Keluarga 2026');
});
test('empty name falls back to Video', () => {
  assert.equal(titleFromFile('.mp4'), 'Video');
  assert.equal(titleFromFile('03 .mp4'), 'Video');
});
test('sortVideos orders naturally and adds titles', () => {
  const out = sortVideos([{ file: '10 B.mp4', url: '/videos/10%20B.mp4' }, { file: '2 A.mp4', url: '/videos/2%20A.mp4' }]);
  assert.deepEqual(out.map(v => v.title), ['A', 'B']);
  assert.equal(out[0].url, '/videos/2%20A.mp4');
});
