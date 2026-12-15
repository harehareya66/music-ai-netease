import test from 'node:test';
import assert from 'node:assert/strict';
import { Player, MAX_CONSECUTIVE_FAILURES } from '../lib/state.js';

function queued(count = 6) {
  const player = new Player();
  const tracks = Array.from({ length: count }, (_, i) => ({
    id: 1000 + i, name: `Track ${i + 1}`, artists: ['Artist'], duration: 200_000,
  }));
  player.setQueue(tracks, { startIndex: 0, play: true });
  return player;
}

test('three consecutive load failures pause instead of racing through the queue', () => {
  const player = queued();
  assert.equal(player.playing, true);
  // First failure: advance to track 2.
  let out = player.report({ trackId: 1000, position: 0, error: 'HTTP 401' });
  assert.equal(out.advanced, true);
  assert.equal(player.index, 1);
  // Second: track 3.
  out = player.report({ trackId: 1001, position: 0, error: 'HTTP 401' });
  assert.equal(out.advanced, true);
  assert.equal(player.index, 2);
  // Third: circuit breaker trips — stop on track 3, keep it visible.
  out = player.report({ trackId: 1002, position: 0, error: 'HTTP 401' });
  assert.equal(out.advanced, false);
  assert.equal(out.failed, true);
  assert.equal(player.index, 2);
  assert.equal(player.playing, false);
  assert.match(player.lastError, /连续 3 首播放失败，已暂停自动跳歌/);
  assert.equal(player.playFailures, MAX_CONSECUTIVE_FAILURES);
});

test('pressing play again gives the failure budget a fresh start', () => {
  const player = queued();
  player.report({ trackId: 1000, position: 0, error: 'HTTP 401' });
  player.report({ trackId: 1001, position: 0, error: 'HTTP 401' });
  player.report({ trackId: 1002, position: 0, error: 'HTTP 401' });
  assert.equal(player.playing, false);
  player.setPlaying(true);
  assert.equal(player.playFailures, 0);
  const out = player.report({ trackId: 1002, position: 0, error: 'HTTP 401' });
  assert.equal(out.advanced, true);
  assert.equal(player.index, 3);
  assert.equal(player.playing, true);
});

test('manual next or jump also resets the streak', () => {
  const player = queued();
  player.report({ trackId: 1000, position: 0, error: 'e' });
  assert.equal(player.playFailures, 1);
  player.move(1);
  assert.equal(player.playFailures, 0);
  player.report({ trackId: 1002, position: 0, error: 'e' });
  player.jump(4);
  assert.equal(player.playFailures, 0);
});

test('real playback (playing with position > 0) clears the streak', () => {
  const player = queued();
  player.report({ trackId: 1000, position: 0, error: 'e' });
  player.report({ trackId: 1001, position: 0, error: 'e' });
  assert.equal(player.playFailures, 2);
  // Track 3 plays fine for a moment, then two later failures must not trip.
  player.report({ trackId: 1002, position: 4200, playing: true });
  assert.equal(player.playFailures, 0);
  assert.equal(player.lastFailureTrackId, null);
  player.report({ trackId: 1002, position: 0, error: 'e' });
  player.report({ trackId: 1003, position: 0, error: 'e' });
  assert.equal(player.playing, true);
  assert.equal(player.index, 4);
});

test('a stale report for an already-left track is ignored', () => {
  const player = queued();
  player.report({ trackId: 1000, position: 0, error: 'e' });
  const before = { index: player.index, failures: player.playFailures };
  const out = player.report({ trackId: 1000, position: 0, error: 'late error' });
  assert.equal(out.advanced, false);
  assert.equal(player.index, before.index);
  assert.equal(player.playFailures, before.failures);
});
