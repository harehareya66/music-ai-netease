/**
 * Local loopback bridge for the desktop lyrics windows.
 *
 * The desktop widget (Electron main process or the WinForms pump) runs in its
 * own process and reads the player state over HTTP. It cannot use the host's
 * public base URL under DSH 0.3: the desktop host keeps its credential in the
 * main process and only attaches it to requests forwarded through
 * `dsh-app://`, so a bare `http://127.0.0.1:<port>/music/api/state` answers
 * 401. This bridge listens on an ephemeral loopback port with a random path
 * token and serves just what the widget needs, straight from the plugin's own
 * player and lyric service — no credential involved.
 */

import http from 'node:http';
import crypto from 'node:crypto';

/**
 * @param {object} options
 * @param {object} options.player   authoritative Player (snapshot/toggle/move…)
 * @param {object} options.features Features service (lyric({id}))
 * @param {string} [options.base]   route prefix, default `/music`
 * @returns {Promise<{url: string, close: () => void}>}
 */
export function createDesktopBridge({ player, features, base = '/music' }) {
  const token = crypto.randomBytes(12).toString('hex');
  const prefix = `/${token}${base}`;

  const send = (res, status, body) => {
    try {
      res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      });
      res.end(JSON.stringify(body));
    } catch { /* socket already closed */ }
  };

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (!url.pathname.startsWith(prefix)) return send(res, 404, { error: 'not found' });
      const route = url.pathname.slice(prefix.length) || '/';

      if (req.method === 'GET' && route === '/api/state') {
        return send(res, 200, player.snapshot());
      }
      if (req.method === 'GET' && route === '/api/lyric') {
        const id = Number(url.searchParams.get('id'));
        if (!Number.isFinite(id) || id <= 0) return send(res, 400, { error: 'missing id' });
        try {
          const out = await features.lyric({ id, mode: 'lrc' });
          return send(res, 200, { lyrics: out.lyrics });
        } catch (error) {
          return send(res, 404, { error: error?.message ?? 'no lyrics' });
        }
      }
      if (req.method === 'POST' && route === '/api/control') {
        let raw = '';
        for await (const chunk of req) raw += chunk;
        let body = {};
        try { body = JSON.parse(raw || '{}'); } catch { /* treat as empty */ }
        switch (body.action) {
          case 'play': player.setPlaying(true); break;
          case 'pause': player.setPlaying(false); break;
          case 'toggle': player.toggle(); break;
          case 'next': player.move(1); break;
          case 'previous': player.move(-1); break;
          default: return send(res, 400, { error: 'unknown action' });
        }
        return send(res, 200, player.snapshot());
      }
      return send(res, 404, { error: 'not found' });
    } catch (error) {
      send(res, 500, { error: String(error?.message ?? error) });
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({
        url: `http://127.0.0.1:${port}${prefix}`,
        close: () => {
          try { server.close(); } catch { /* already closed */ }
        },
      });
    });
  });
}
