import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { D1Database } from '@cloudflare/workers-types'
import { search, details } from './catalog'
import { limitRequest, limitChange, type Limits } from './limits'
const keys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/oauth2/v3/certs'),
)
const digest = async (s: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)),
    ),
    (n) => n.toString(16).padStart(2, '0'),
  ).join('')
const token = () => crypto.randomUUID() + crypto.randomUUID()
type Env = Limits & { DB: D1Database; GOOGLE: string }
const json = (data: unknown, status = 200, cookie = '') =>
  Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      ...(cookie
        ? {
            'Set-Cookie':
              '__Host-atlas=' +
              cookie +
              '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' +
              (cookie === 'out' ? 0 : 2592000),
          }
        : {}),
    },
  })
const error = (message: string, status = 400) =>
  json({ error: message }, status)
const clean = (x: any) => ({
  id: x.id,
  title: x.title,
  kind: x.kind,
  year: x.year,
  by: x.by,
  cover: x.cover,
  score: x.score,
  heart: x.heart,
  status: x.status,
})
async function api(r: Request, env: Env) {
  const u = new URL(r.url),
    p = u.pathname,
    q = u.searchParams.get('q')?.trim().slice(0, 200) || '',
    kind = u.searchParams.get('kind') || ''
  const sql = (s: string, ...v: unknown[]) => env.DB.prepare(s).bind(...v)
  if (r.method === 'GET') {
    if (p === '/api/feed') {
      if (!URL.canParse(q)) return error('Use a public HTTPS feed')
      const target = new URL(q)
      if (
        target.protocol !== 'https:' ||
        target.port ||
        target.username ||
        target.password ||
        !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(target.hostname) ||
        /\.(local|internal|localhost|home|lan)$/.test(target.hostname)
      )
        return error('Use a public HTTPS feed')
      if (target.origin === u.origin && target.pathname === '/api/rss')
        return api(new Request(target), env)
      if (target.hostname.endsWith('atlas.shiner.app'))
        return error('Use a profile RSS link')
      const res = await fetch(target, {
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: {
          Accept:
            'application/rss+xml, application/atom+xml, application/xml, text/xml',
        },
      })
      if (!res.ok || !res.body)
        return error('Feed unavailable. Use its final URL.')
      const reader = res.body.getReader(),
        decoder = new TextDecoder()
      let xml = ''
      while (true) {
        const chunk = await reader.read()
        if (chunk.done) break
        xml += decoder.decode(chunk.value, { stream: true })
        if (xml.length > 2000000) {
          await reader.cancel()
          return error('Feed exceeds 2 MB')
        }
      }
      if (!/<(rss|feed|rdf:RDF)\b/i.test(xml) || /<!ENTITY/i.test(xml))
        return error('Expected RSS or Atom')
      return json({ xml })
    }
    if (p === '/api/search') return json(q ? await search(kind, q) : [])
    if (p === '/api/details') return json(await details(q, kind))
    if (p === '/api/profile' || p === '/api/rss') {
      const row = await sql(
        'SELECT handle,items FROM profiles WHERE handle=? AND public=1',
        q,
      ).first<any>()
      if (!row) return error('Public profile not found', 404)
      const items = JSON.parse(row.items).map(clean)
      if (p === '/api/profile') return json({ handle: q, items })
      const esc = (x: string) =>
        String(x)
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
      return new Response(
        '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Atlas · ' +
          q +
          '</title><link>' +
          u.origin +
          '/u/' +
          q +
          '</link><description>Public library</description>' +
          items
            .map(
              (x: any) =>
                '<item><guid isPermaLink="false">' +
                esc(x.id) +
                '</guid><title>' +
                esc(x.title) +
                '</title><description>' +
                esc(x.status) +
                ' ' +
                (Number(x.score) || '') +
                '</description><link>' +
                u.origin +
                '/u/' +
                q +
                '</link></item>',
            )
            .join('') +
          '</channel></rss>',
        {
          headers: {
            'content-type': 'application/rss+xml; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        },
      )
    }
    if (p === '/api/people')
      return json(
        (
          await sql(
            'SELECT handle FROM profiles WHERE public=1 AND instr(handle,?)>0 ORDER BY handle LIMIT 40',
            q.toLowerCase(),
          ).all()
        ).results,
      )
  }
  const hash = await digest(
    r.headers.get('Cookie')?.match(/(?:^|; )__Host-atlas=([^;]+)/)?.[1] || '',
  )
  const me = await sql(
    'SELECT profiles.* FROM sessions JOIN profiles ON profiles.id=sessions.owner WHERE token=? AND expires>?',
    hash,
    Date.now(),
  ).first<any>()
  if (r.method === 'GET' && p === '/api/me') {
    const connections = me
      ? (
          await sql(
            'SELECT sender,recipient,accepted FROM friends WHERE sender=? OR recipient=?',
            me.handle,
            me.handle,
          ).all()
        ).results
      : []
    return json({
      google: env.GOOGLE,
      user: me
        ? {
            handle: me.handle,
            public: !!me.public,
            revision: me.revision,
            items: JSON.parse(me.items),
            feeds: JSON.parse(me.feeds),
            connections,
          }
        : null,
    })
  }
  if (
    r.method !== 'POST' ||
    r.headers.get('Origin') !== u.origin ||
    r.headers.get('Content-Type') !== 'application/json'
  )
    return error('Invalid request', 403)
  if (p !== '/api/login' && !me) return error('Sign in again', 401)
  if (me && p !== '/api/login' && p !== '/api/logout') {
    const blocked = await limitChange(env, p, await digest(me.id))
    if (blocked) return blocked
  }
  const maxBytes = p === '/api/save' ? 3600000 : 16384
  if (Number(r.headers.get('content-length')) > maxBytes)
    return error('Request too large', 413)
  if (!r.body) return error('Expected JSON')
  const reader = r.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0,
    body = ''
  while (true) {
    const chunk = await reader.read()
    if (chunk.done) break
    bytes += chunk.value.byteLength
    if (bytes > maxBytes) {
      await reader.cancel()
      return error('Request too large', 413)
    }
    body += decoder.decode(chunk.value, { stream: true })
  }
  body += decoder.decode()
  if (body.length > 900000) return error('Library size limit reached', 413)
  let b
  try {
    b = JSON.parse(body)
  } catch {
    return error('Invalid JSON')
  }
  if (!b || typeof b !== 'object' || Array.isArray(b))
    return error('Expected a JSON object')
  if (p === '/api/login') {
    let id = ''
    if (b.credential && env.GOOGLE) {
      try {
        const { payload } = await jwtVerify(b.credential, keys, {
          audience: env.GOOGLE,
          issuer: ['accounts.google.com', 'https://accounts.google.com'],
          algorithms: ['RS256'],
        })
        if (!payload.sub) throw Error()
        id = 'google:' + payload.sub
      } catch {
        return error('Google verification failed', 401)
      }
    } else return error('Google login required', 401)
    if (!(await sql('SELECT id FROM profiles WHERE id=?', id).first())) {
      const name = String(b.handle || '').toLowerCase()
      if (!/^[a-z0-9_]{3,24}$/.test(name))
        return error(
          'Choose a handle with 3–24 letters, numbers or underscores',
        )
      if (
        !(
          await sql(
            'INSERT OR IGNORE INTO profiles(id,handle) VALUES(?,?)',
            id,
            name,
          ).run()
        ).meta.changes
      )
        return error('Handle already taken')
    }
    const t = token()
    const now = Date.now()
    await env.DB.batch([
      sql('DELETE FROM sessions WHERE expires <= ? OR token = ?', now, hash),
      sql(
        'INSERT INTO sessions SELECT ?, id, ? FROM profiles WHERE id=?',
        await digest(t),
        now + 2592000000,
        id,
      ),
    ])
    return json({}, 200, t)
  }
  if (p === '/api/account/delete') {
    if (b?.confirmation !== '@' + me.handle)
      return error('Enter your exact @handle to confirm deletion.')

    // Recheck the session inside the transaction in case the user signed
    // out or another request deleted the account after the initial read.
    const authorized =
      'EXISTS (SELECT 1 FROM sessions WHERE owner=? AND token=? AND expires>?)'
    const session = [me.id, hash, Date.now()]
    const [, profile] = await env.DB.batch([
      sql(
        `DELETE FROM friends WHERE (sender=? OR recipient=?) AND ${authorized}`,
        me.handle,
        me.handle,
        ...session,
      ),
      sql(
        `DELETE FROM profiles WHERE id=? AND handle=? AND ${authorized}`,
        me.id,
        me.handle,
        ...session,
      ),
      sql(
        'DELETE FROM sessions WHERE owner=? AND NOT EXISTS (SELECT 1 FROM profiles WHERE id=?)',
        me.id,
        me.id,
      ),
    ])
    if (!profile.meta.changes)
      return error('Session changed. Sign in again.', 401)
    return json({ deleted: true }, 200, 'out')
  }
  if (p === '/api/logout') {
    await sql('DELETE FROM sessions WHERE token=?', hash).run()
    return json({}, 200, 'out')
  }
  if (p === '/api/save') {
    if (
      typeof b.public !== 'boolean' ||
      !Number.isSafeInteger(b.revision) ||
      !Array.isArray(b.items) ||
      !Array.isArray(b.feeds) ||
      !b.feeds.every(
        (x: any) => typeof x === 'string' && x.startsWith('https://'),
      ) ||
      b.items.some(
        (x: any) =>
          !x ||
          typeof x.title !== 'string' ||
          typeof x.id !== 'string' ||
          (x.cover != null && typeof x.cover !== 'string') ||
          (x.score != null &&
            (!Number.isInteger(x.score * 2) ||
              typeof x.score !== 'number' ||
              x.score < 0 ||
              x.score > 5)) ||
          (x.heart != null && typeof x.heart !== 'boolean') ||
          Object.values(clean(x)).some(
            (y) => y != null && typeof y === 'object',
          ),
      )
    )
      return error('Invalid entry')
    const saved = await sql(
      'UPDATE profiles SET items=?,feeds=?,public=?,revision=revision+1 WHERE id=? AND revision=?',
      JSON.stringify(b.items),
      JSON.stringify(b.feeds),
      b.public ? 1 : 0,
      me.id,
      b.revision,
    ).run()
    return saved.meta.changes
      ? json({ revision: me.revision + 1 })
      : error('Library changed in another tab. Refresh before saving.', 409)
  }
  if (p === '/api/friend') {
    const h = me.handle,
      t = b.target
    if (
      typeof t !== 'string' ||
      !/^[a-z0-9_]{3,24}$/.test(t) ||
      !['add', 'remove', 'accept'].includes(b.action)
    )
      return error('Invalid friend request')
    if (t === h) return error('Choose another profile')
    if (b.action === 'remove')
      await sql(
        'DELETE FROM friends WHERE (sender=? AND recipient=?) OR (recipient=? AND sender=?)',
        h,
        t,
        h,
        t,
      ).run()
    else if (b.action === 'accept')
      await sql(
        'UPDATE friends SET accepted=1 WHERE sender=? AND recipient=?',
        t,
        h,
      ).run()
    else
      await sql(
        'INSERT OR IGNORE INTO friends(sender,recipient) SELECT ?,handle FROM profiles WHERE handle=? AND public=1 AND NOT EXISTS(SELECT 1 FROM friends WHERE sender=? AND recipient=?) AND EXISTS(SELECT 1 FROM profiles WHERE id=? AND handle=?)',
        h,
        t,
        t,
        h,
        me.id,
        h,
      ).run()
    return json({})
  }
  return error('Unknown request', 404)
}
export default {
  async fetch(r: Request, env: Env) {
    try {
      const path = new URL(r.url).pathname
      if (path.startsWith('/api/')) {
        const ipHash = await digest(
          r.headers.get('CF-Connecting-IP') || 'unknown',
        )
        const blocked = await limitRequest(env, path, ipHash)
        return blocked ?? (await api(r, env))
      }
      return serve(r)
    } catch {
      return error('Service unavailable. Try again shortly.', 502)
    }
  },
}
declare function serve(r: Request): Response
