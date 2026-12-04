/**
 * A local stand-in for Supabase, for development and testing:   npm run backend
 * Real Postgres (PGlite) running the real schema.sql, with sign-up, log-in, database functions and video storage.
 * Not for production: no email, no rate limiting. Listens on this computer only.
 */
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { callRpc, openDatabase } from './pg.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, '.dev-backend');
mkdirSync(path.join(dir, 'videos'), { recursive: true });
const db = await openDatabase(process.argv.includes('--memory') ? undefined : path.join(dir, 'db'));
await db.exec('create table if not exists auth.dev_secret (s text)');
let secret = (await db.query('select s from auth.dev_secret')).rows[0]?.s;
if (!secret) {
  secret = randomBytes(32).toString('hex');
  await db.query('insert into auth.dev_secret values ($1)', [secret]);
}

const b64 = (x) => Buffer.from(x).toString('base64url');
const mac = (x) => createHmac('sha256', secret).update(x).digest('base64url');
function sign(payload) {
  const head = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify(payload))}`;
  return `${head}.${mac(head)}`;
}
function verify(token, kind = 'access') {
  const [h, p, s] = (token ?? '').split('.');
  if (!s) return null;
  const good = mac(`${h}.${p}`);
  if (good.length !== s.length || !timingSafeEqual(Buffer.from(good), Buffer.from(s))) return null;
  const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
  return claims.exp > Date.now() / 1000 && (claims.kind ?? 'access') === kind ? claims : null;
}
const userOf = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.created_at, created_at: u.created_at, app_metadata: {}, user_metadata: {}, identities: [] });
function session(u) {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: sign({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 3600 }),
    refresh_token: sign({ sub: u.id, kind: 'refresh', exp: now + 86400 * 60 }),
    token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user: userOf(u),
  };
}
const hash = (password, salt) => scryptSync(password, salt, 32).toString('hex');
const find = async (sql, v) => (await db.query(sql, [v])).rows[0];

async function handle(req, res, raw, send) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const body = () => JSON.parse(raw.toString() || '{}');
  const who = verify((req.headers.authorization ?? '').replace(/^Bearer /, ''));
  if (p === '/auth/v1/signup') {
    const { email = '', password = '' } = body();
    if (!/^\S+@\S+\.\S+$/.test(email)) return send(400, { code: 'validation_failed', msg: 'Enter a valid email address' });
    if (password.length < 8) return send(422, { code: 'weak_password', msg: 'Password should be at least 8 characters' });
    if (await find('select 1 from auth.users where email = $1', email.toLowerCase())) return send(422, { code: 'user_already_exists', msg: 'User already registered' });
    const salt = randomBytes(16).toString('hex');
    const { rows } = await db.query('insert into auth.users (email, password, salt) values ($1, $2, $3) returning *', [email.toLowerCase(), hash(password, salt), salt]);
    return send(200, session(rows[0]));
  }
  if (p === '/auth/v1/token') {
    const b = body();
    if (url.searchParams.get('grant_type') === 'refresh_token') {
      const c = verify(b.refresh_token, 'refresh');
      const u = c && (await find('select * from auth.users where id = $1', c.sub));
      return u ? send(200, session(u)) : send(400, { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
    }
    const u = await find('select * from auth.users where email = $1', (b.email ?? '').toLowerCase());
    return u && u.password === hash(b.password ?? '', u.salt) ? send(200, session(u)) : send(400, { code: 'invalid_credentials', msg: 'Invalid login credentials' });
  }
  if (p === '/auth/v1/user') {
    const u = who && (await find('select * from auth.users where id = $1', who.sub));
    return u ? send(200, userOf(u)) : send(401, { msg: 'Not signed in' });
  }
  if (p.startsWith('/auth/v1/')) return send(200, {});
  if (p.startsWith('/rest/v1/rpc/')) {
    try {
      return send(200, await callRpc(db, who?.sub ?? null, p.slice(13), req.method === 'GET' ? Object.fromEntries(url.searchParams) : body()));
    } catch (e) {
      return send(400, { message: e.message, code: e.code });
    }
  }
  if (p.startsWith('/storage/v1/object/')) {
    const name = decodeURIComponent(p.replace(/^\/storage\/v1\/object\/(authenticated\/)?videos\/?/, ''));
    const names = req.method === 'DELETE' && !name ? (body().prefixes ?? []) : [name];
    if (!who || names.some((n) => !n.startsWith(`${who.sub}/`) || n.includes('..'))) return send(403, { message: 'Not allowed' });
    const file = (n) => path.join(dir, 'videos', n.replace(/[/\\:]/g, '_'));
    if (req.method === 'DELETE') {
      names.forEach((n) => rmSync(file(n), { force: true }));
      return send(200, []);
    }
    if (req.method === 'GET') return existsSync(file(name)) ? createReadStream(file(name)).pipe(res) : send(404, { message: 'Object not found' });
    writeFileSync(file(name), raw);
    return send(200, { Key: `videos/${name}`, Id: name });
  }
  if (p === '/functions/v1/coach') return send(503, { error: 'The cloud coach is not set up on the server.' });
  return send(404, { message: 'Not found' });
}

http
  .createServer(async (req, res) => {
    for (const h of ['Origin', 'Headers', 'Methods']) res.setHeader(`Access-Control-Allow-${h}`, '*');
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] ?? '*');
      return res.end();
    }
    const send = (status, body) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(body));
    };
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      await handle(req, res, Buffer.concat(chunks), send);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) send(500, { message: 'Server error' });
    }
  })
  .listen(54321, '127.0.0.1', () => console.log('Local backend on http://localhost:54321'));
