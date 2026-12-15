import test from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../lib/state.js';
import { createDesktopBridge } from '../lib/desktop-bridge.js';

async function setup() {
  const player = new Player();
  player.setQueue([
    { id: 1, name: 'A', artists: ['X'], duration: 2000 },
    { id: 2, name: 'B', artists: ['Y'], duration: 2000 },
  ], { play: true });
  const features = {
    async lyric({ id }) {
      if (id === 1) return { lyrics: { lines: [{ t: 0, end: 1000, text: '第一行' }], wordLevel: false } };
      throw new Error('no lyric');
    },
  };
  const bridge = await createDesktopBridge({ player, features });
  return { player, bridge };
}

test('bridge serves state, lyric and control behind its own token', async (t) => {
  const { player, bridge } = await setup();
  t.after(() => bridge.close());
  assert.match(bridge.url, /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{24}\/music$/);

  let res = await fetch(`${bridge.url}/api/state`);
  assert.equal(res.status, 200);
  let state = await res.json();
  assert.equal(state.current.id, 1);
  assert.equal(state.playing, true);

  res = await fetch(`${bridge.url}/api/lyric?id=1`);
  assert.equal(res.status, 200);
  const lyric = await res.json();
  assert.equal(lyric.lyrics.lines[0].text, '第一行');

  res = await fetch(`${bridge.url}/api/lyric?id=2`);
  assert.equal(res.status, 404);

  res = await fetch(`${bridge.url}/api/control`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'toggle' }),
  });
  assert.equal(res.status, 200);
  state = await res.json();
  assert.equal(state.playing, false);
  assert.equal(player.playing, false);

  res = await fetch(`${bridge.url}/api/control`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'next' }),
  });
  assert.equal((await res.json()).current.id, 2);

  res = await fetch(`${bridge.url}/api/control`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'seek', value: 9999 }),
  });
  assert.equal(res.status, 400, 'desktop widget only needs transport buttons');
});

test('bridge rejects requests without the token', async (t) => {
  const { bridge } = await setup();
  t.after(() => bridge.close());
  const origin = new URL(bridge.url).origin;
  const res = await fetch(`${origin}/music/api/state`);
  assert.equal(res.status, 404);
  const res2 = await fetch(`${origin}/wrongtoken/music/api/state`);
  assert.equal(res2.status, 404);
});
