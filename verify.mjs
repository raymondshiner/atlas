import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import worker from './worker.mjs'
const db = new DatabaseSync(':memory:')
db.exec(readFileSync('schema.sql', 'utf8'))
const DB = {
  batch(statements) {
    db.exec('BEGIN')
    try {
      const results = statements.map((statement) => statement.run())
      db.exec('COMMIT')
      return results
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  },
  prepare(sql) {
    const query = db.prepare(sql)
    return {
      bind(...args) {
        return {
          first: () => query.get(...args),
          all: () => ({ results: query.all(...args) }),
          run: () => ({ meta: query.run(...args) }),
        }
      },
    }
  },
}
const origin = 'https://atlas.shiner.app'
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
const limits = Object.fromEntries(
  config.ratelimits.map(({ name }) => [
    name,
    { limit: async () => ({ success: true }) },
  ]),
)
const call = async (path, name = '', data) => {
  const request = new Request(origin + '/api/' + path, {
    headers: {
      'Content-Type': 'application/json',
      Origin: origin,
      Cookie: '__Host-atlas=' + name,
    },
    ...(data ? { method: 'POST', body: JSON.stringify(data) } : {}),
  })
  return worker.fetch(request, { DB, GOOGLE: 'test', ...limits })
}
for (const name of ['alice', 'bob']) {
  const token = Buffer.from(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name)),
  ).toString('hex')
  db.prepare('insert into profiles(id,handle) values (?,?)').run(name, name)
  db.prepare('insert into sessions values (?,?,?)').run(
    token,
    name,
    Date.now() + 500000,
  )
}
const patch = {
  items: [
    {
      id: 'film',
      title: 'A & B',
      score: 2,
      heart: true,
      platforms: 'private',
      owned: true,
      sections: [{ name: 'secret' }],
    },
  ],
  feeds: ['https://example.org/private'],
  revision: 0,
  public: true,
}
assert.equal((await call('save', '', patch)).status, 401)
assert.equal(
  (await call('save', 'alice', { ...patch, public: 'false' })).status,
  400,
)
assert.equal(
  (await call('login', '', { credential: 'x'.repeat(17000) })).status,
  413,
)
assert.equal((await call('feed?q=invalid')).status, 400)
for (const [binding, path, payload] of [
  ['API_LIMIT', 'me'],
  ['LOGIN_LIMIT', 'login', {}],
  ['FEED_LIMIT', 'feed'],
  ['WRITE_LIMIT', 'save', patch],
  ['DELETE_LIMIT', 'account/delete', { confirmation: '@alice' }],
]) {
  const previous = limits[binding]
  let key
  limits[binding] = {
    limit: async (input) => {
      key = input.key
      return { success: false }
    },
  }
  const blocked = await call(path, 'alice', payload)
  assert.equal(blocked.status, 429)
  assert.equal(blocked.headers.get('Retry-After'), '60')
  assert.match(key, /^atlas:[a-f0-9]{64}$/)
  limits[binding] = previous
}
const homepage = await worker.fetch(new Request(origin), {})
assert.match(
  homepage.headers.get('Content-Security-Policy'),
  /frame-ancestors 'none'/,
)
console.log('Passed rate limit, input validation and security header checks')
assert.equal((await call('profile?q=alice')).status, 404)
assert.equal((await call('save', 'alice', patch)).status, 200)
assert.equal((await call('save', 'alice', patch)).status, 409)
const profile = await (await call('profile?q=alice')).json()
assert.deepEqual(profile.items, [
  { id: 'film', title: 'A & B', score: 2, heart: true },
])
assert.match(await (await call('rss?q=alice')).text(), /A &amp; B/)
await call('friend', 'bob', { target: 'alice', action: 'add' })
const connections = async () =>
  (await (await call('me', 'alice')).json()).user.connections
assert.equal((await connections())[0].accepted, 0)
await call('friend', 'alice', { target: 'bob', action: 'accept' })
assert.equal((await connections())[0].accepted, 1)
await call('friend', 'bob', { target: 'alice', action: 'remove' })
assert.equal((await connections()).length, 0)
await call('logout', 'alice', {})
assert.equal((await (await call('me', 'alice')).json()).user, null)
console.log('Passed session, privacy, RSS, conflict and friendship tests')

const deletion = 'account/delete'
const confirmation = { confirmation: '@bob' }
assert.equal((await call(deletion, 'alice', confirmation)).status, 401)
assert.equal((await call(deletion, 'bob')).status, 403)
assert.equal(
  (await call(deletion, 'bob', { confirmation: '@alice' })).status,
  400,
)
assert.equal((await call('save', 'bob', patch)).status, 200)
const second = Buffer.from(
  await crypto.subtle.digest('SHA-256', new TextEncoder().encode('second')),
).toString('hex')
db.prepare('insert into sessions values (?,?,?)').run(
  second,
  'bob',
  Date.now() + 500000,
)
db.exec(`INSERT INTO sessions VALUES ('expired','bob',0),('other','alice',0);
  INSERT INTO profiles (id,handle) VALUES ('cam','cam'),('dan','dan');
  INSERT INTO friends VALUES ('alice','bob',1),('bob','cam',0),('dan','bob',0),('alice','cam',1);
  CREATE TRIGGER fail_cleanup BEFORE DELETE ON sessions BEGIN SELECT RAISE(ABORT,'test rollback'); END;`)
assert.equal((await call(deletion, 'bob', confirmation)).status, 502)
assert.equal((await call('profile?q=bob')).status, 200)
assert.equal(db.prepare('select count(*) n from friends').get().n, 4)
db.exec('DROP TRIGGER fail_cleanup')
const deleted = await call(deletion, 'bob', confirmation)
assert.equal(deleted.status, 200)
assert.match(deleted.headers.get('set-cookie'), /Max-Age=0/)
assert.equal((await call(deletion, 'bob', confirmation)).status, 401)
assert.equal((await (await call('me', 'second')).json()).user, null)
assert.equal((await call('profile?q=bob')).status, 404)
assert.equal((await call('rss?q=bob')).status, 404)
assert.deepEqual(await (await call('people?q=bob')).json(), [])
assert.equal(
  db.prepare("SELECT count(*) n FROM profiles WHERE id='bob'").get().n,
  0,
)
assert.equal(
  db.prepare("SELECT count(*) n FROM sessions WHERE owner='bob'").get().n,
  0,
)
assert.equal(
  db.prepare("SELECT count(*) n FROM sessions WHERE owner='alice'").get().n,
  1,
)
assert.deepEqual(
  db
    .prepare('SELECT sender,recipient FROM friends')
    .all()
    .map((row) => ({ ...row })),
  [{ sender: 'alice', recipient: 'cam' }],
)
assert.deepEqual(await (await call('profile?q=alice')).json(), profile)
console.log(
  'Passed deletion, rollback, other-device revocation and account isolation tests',
)
