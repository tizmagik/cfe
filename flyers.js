import { previewNamespace } from './preview.js';
// The only credential in the deployment is the SHA-256 verifier of a random
// 256-bit access code. Neither codes nor session cookies are stored in D1.
const SESSION = '__Host-flyer-session';
const LIFETIME = 12 * 60 * 60;
const MAX_IMAGE = 1_400_000;
const ROOT = '/api/flyers';

const json = (data, status = 200, headers = {}) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...headers },
});
const error = (message, status = 400) => json({ error: message }, status);
const ok = () => json({ ok: true });

async function sha256(value) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

function setSession(value, seconds) {
  return json({ ok: true }, 200, {
    'Set-Cookie': `${SESSION}=${value}; Max-Age=${seconds}; Path=/; HttpOnly; Secure; SameSite=Strict`,
  });
}

async function login(request, env) {
  const { success } = await env.FLYER_LOGIN_LIMITER.limit({
    key: request.headers.get('CF-Connecting-IP') || 'local',
  });
  if (!success) return error('Too many attempts. Try again in a minute.', 429);

  const { code } = await request.json().catch(() => null) ?? {};
  if (typeof code !== 'string' || !/^[\w-]{43}$/.test(code) ||
      await sha256(code) !== env.FLYER_CODE_SHA256) {
    return error('Check your access code and try again.', 401);
  }

  // Initialize on authenticated setup only. Never run DDL for public reads.
  const db = env.QA_DB;
  const token = crypto.randomUUID();
  const now = Date.now();
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS flyer_sessions (
      hash TEXT PRIMARY KEY, expires INTEGER NOT NULL, verifier TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS event_flyers (
      sequence INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
      details TEXT NOT NULL, signupUrl TEXT NOT NULL, pinned INTEGER NOT NULL DEFAULT 0,
      mime TEXT NOT NULL, image TEXT NOT NULL)`),
    db.prepare('DELETE FROM flyer_sessions WHERE expires <= ? OR verifier != ?').bind(now, env.FLYER_CODE_SHA256),
    db.prepare('INSERT INTO flyer_sessions (hash, expires, verifier) VALUES (?, ?, ?)')
      .bind(await sha256(token), now + LIFETIME * 1000, env.FLYER_CODE_SHA256),
  ]);
  return setSession(token, LIFETIME);
}

async function sessionHash(request, env) {
  const token = (request.headers.get('Cookie') || '').split(';').map(c => c.trim())
    .find(c => c.startsWith(SESSION + '='))?.slice(SESSION.length + 1);
  if (!token || !/^[\da-f-]{36}$/.test(token)) return null;
  const hash = await sha256(token);
  const valid = await env.QA_DB.prepare(
    'SELECT 1 FROM flyer_sessions WHERE hash = ? AND expires > ? AND verifier = ?'
  ).bind(hash, Date.now(), env.FLYER_CODE_SHA256).first();
  return valid ? hash : null;
}

async function list(db) {
  try {
    const { results } = await db.prepare(
      'SELECT id, title, details, signupUrl, pinned FROM event_flyers ORDER BY pinned DESC, sequence DESC'
    ).all();
    return json({ flyers: results.map(row => ({ ...row, src: ROOT + '/' + row.id, pinned: !!row.pinned })) });
  } catch (e) {
    // A fresh environment has no flyer tables until the first sign-in.
    if (e.message.includes('no such table: event_flyers')) return json({ flyers: [] });
    throw e;
  }
}

async function image(db, id) {
  const row = await db.prepare('SELECT mime, image FROM event_flyers WHERE id = ?').bind(id).first();
  if (!row) return error('Flyer not found.', 404);
  const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(row.image) : Uint8Array.from(atob(row.image), c => c.charCodeAt(0));
  return new Response(bytes, { headers: {
    'Content-Type': row.mime,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'public, max-age=300',
  } });
}

function imageType(bytes) {
  const starts = (...signature) => signature.every((b, i) => b === bytes[i]);
  if (starts(255, 216, 255)) return 'image/jpeg';
  if (starts(137, 80, 78, 71, 13, 10, 26, 10)) return 'image/png';
  if (starts(82, 73, 70, 70) && String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP') return 'image/webp';
}

// Node 24 does not yet implement the typed-array base64 methods.
function encode(data) {
  if (data.toBase64) return data.toBase64();
  let text = '';
  for (let i = 0; i < data.length; i += 16384) text += String.fromCharCode(...data.subarray(i, i + 16384));
  return btoa(text);
}

async function publish(request, db, preview) {
  const form = await request.formData().catch(() => null);
  if (!form) return error('Choose a flyer to upload.');
  const file = form.get('image');
  const title = form.get('title')?.trim?.();
  const details = form.get('details')?.trim?.() || '';
  const signup = form.get('signupUrl')?.trim?.() || '';
  if (!title || title.length > 100 || details.length > 180) return error('Check the title and event details.');
  if (signup && (signup.length > 500 || !URL.canParse(signup) || new URL(signup).protocol !== 'https:')) {
    return error('Use an https:// sign-up link.');
  }
  if (!(file instanceof File) || file.size > MAX_IMAGE) return error('Choose an image up to 1.4 MB.');
  const data = new Uint8Array(await file.arrayBuffer());
  const mime = imageType(data);
  if (!mime || mime !== file.type) return error('Choose a JPEG, PNG or WebP image.');
  // Base64 fits under D1's 2 MB row limit and avoids transporting large JSON arrays of bytes.
  const result = await db.prepare(`INSERT INTO event_flyers (id, title, details, signupUrl, mime, image)
    SELECT ?, ?, ?, ?, ?, ? WHERE ${preview ? '(SELECT count(*) FROM event_flyers) < 8' : '1'}`).bind(crypto.randomUUID(), title, details,
    signup ? new URL(signup).href : '', mime, encode(data)).run();
  if (!result.meta.changes) return error('Preview is limited to eight mock flyers. Remove one first.', 409);
  return ok();
}

async function pin(request, db) {
  const { id } = await request.json().catch(() => null) ?? {};
  if (id === null) {
    await db.prepare('UPDATE event_flyers SET pinned = 0 WHERE pinned = 1').run();
    return ok();
  }
  if (typeof id !== 'string') return error('Select a flyer.');
  // One update switches the pin without exposing a partially reordered list.
  const result = await db.prepare(`UPDATE event_flyers SET pinned = (id = ?)
    WHERE (pinned = 1 OR id = ?) AND EXISTS (SELECT 1 FROM event_flyers WHERE id = ?)`)
    .bind(id, id, id).run();
  return result.meta.changes ? ok() : error('Flyer not found.', 404);
}

export async function flyers(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.slice(ROOT.length);
  const id = path.match(/^\/([a-f0-9-]{36})$/)?.[1];
  const method = request.method;
  try {
    if (method === 'GET' && !path) return await list(env.QA_DB);
    if (method === 'GET' && id) return await image(env.QA_DB, id);

    // Preview sessions use a public demo verifier and scoped mock tables only.
    const local = ['localhost', '127.0.0.1'].includes(url.hostname);
    const preview = !!previewNamespace(request, env);
    if (!env.FLYER_CODE_SHA256 || (!preview && (env.QA_ENVIRONMENT !== 'production' ||
        (!local && url.origin !== 'https://www.christforeveryone.org')))) return error('Unavailable.', 403);
    if (method !== 'GET') {
      if (request.headers.get('Origin') !== url.origin || request.headers.get('X-Flyer-Admin') !== '1') {
        return error('Open the manager on this site and try again.', 403);
      }
      const max = path ? 1024 : MAX_IMAGE + 16384;
      if (Number(request.headers.get('Content-Length')) > max) return error('Upload is too large.', 413);
    }
    if (path === '/session' && method === 'POST') return await login(request, env);
    const hash = await sessionHash(request, env);
    if (path === '/session' && method === 'GET') return json({ authenticated: !!hash });
    if (path === '/session' && method === 'DELETE') {
      if (hash) await env.QA_DB.prepare('DELETE FROM flyer_sessions WHERE hash = ?').bind(hash).run();
      return setSession('', 0);
    }
    if (!hash) return error('Please sign in again.', 401);
    if (preview && method !== 'GET') {
      const limit = await env.FLYER_LOGIN_LIMITER.limit({key:env.PR_NAMESPACE + (request.headers.get('CF-Connecting-IP') || 'local')});
      if (!limit.success) return error('Preview rate limit. Try again in a minute.',429);
    }
    if (!path && method === 'POST') return await publish(request, env.QA_DB, preview);
    if (path === '/pin' && method === 'PUT') return await pin(request, env.QA_DB);
    if (id && method === 'DELETE') {
      await env.QA_DB.prepare('DELETE FROM event_flyers WHERE id = ?').bind(id).run();
      return ok();
    }
    return error('Not found.', 404);
  } catch (e) {
    console.error('Flyer request failed', { name: e.name, method, path });
    return error('Flyers are temporarily unavailable. Please try again.', 503);
  }
}
