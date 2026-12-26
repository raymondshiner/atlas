import { useState, useEffect, useRef } from 'react'
import { api, safe, type Library } from './library'
import { DeleteAccount } from './DeleteAccount'
import { Rss, UserPlus, Trash2, ExternalLink, Link2 } from 'lucide-react'
type Props = {
  library: Library
  save: (data: Partial<Library>) => Promise<boolean>
  refresh: () => Promise<void>
  notify: (s: string) => void
}
export function Account({
  library,
  save,
  refresh,
  notify,
  google,
  close,
  guest,
}: { google: string; close: () => void; guest: Library } & Props) {
  const handle = useRef<HTMLInputElement>(null)
  const sign = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (library.handle || !google) return
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.onerror = () =>
      setError(
        'Google could not load. Check your connection or browser settings.',
      )
    script.onload = () => {
      if (!sign.current) return
      const id = (window as any).google.accounts.id
      id.initialize({
        client_id: google,
        callback: async ({ credential }: { credential: string }) => {
          try {
            await api('login', { credential, handle: handle.current?.value })
            await refresh()
            close()
            notify(
              'Signed in. Manage sharing and device imports under your profile.',
            )
          } catch (e) {
            setError((e as Error).message)
          }
        },
      })
      id.renderButton(sign.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
      })
    }
    document.head.append(script)
    return () => script.remove()
  }, [google, library.handle])
  if (!library.handle)
    return (
      <>
        <h2>Sign in to Atlas</h2>
        <p>
          Sync your library and connect with friends. New accounts need a
          handle. Returning users can leave it blank.
        </p>
        <input ref={handle} placeholder="Your handle" autoComplete="username" />
        <div ref={sign} />
        {!google && <p>Google sign-in unavailable. Try refreshing.</p>}
        <p>{error}</p>
        <small>
          Google test accounts only · Guest libraries stay on this device.{' '}
          <a href="/privacy/" target="_blank" rel="noopener noreferrer">
            Privacy policy
          </a>
        </small>
      </>
    )
  const url = location.origin + '/u/' + library.handle
  return (
    <>
      <h2>@{library.handle}</h2>
      <label className="inline">
        <input
          type="checkbox"
          checked={library.public}
          onChange={(e) => save({ public: e.target.checked })}
        />{' '}
        Public profile and RSS
      </label>
      <p>
        Share titles, covers, statuses, hearts and ratings. Progress, ownership,
        subscriptions and notes stay private.
      </p>
      {library.public && (
        <div className="row">
          <a href={url}>View profile</a>
          <button
            onClick={() =>
              navigator.clipboard
                .writeText(url)
                .then(() => notify('Profile link copied'))
            }
          >
            <Link2 /> Copy link
          </button>
        </div>
      )}
      {(guest.items.length > 0 || guest.feeds.length > 0) && (
        <button
          onClick={() =>
            save({
              items: [
                ...library.items,
                ...guest.items.filter(
                  (e) => !library.items.some((x) => x.id === e.id),
                ),
              ],
              feeds: [...new Set([...library.feeds, ...guest.feeds])],
            }).then((ok) => ok && notify('Missing guest items imported'))
          }
        >
          Import missing guest titles and feeds
        </button>
      )}
      <button
        onClick={async () => {
          await api('logout', {})
          location.assign('/')
        }}
      >
        Sign out
      </button>
      <DeleteAccount handle={library.handle} />
    </>
  )
}
export function People({
  library,
  refresh,
  notify,
  login,
}: Pick<Props, 'library' | 'refresh' | 'notify'> & { login: () => void }) {
  const [term, set] = useState(''),
    [people, list] = useState<{ handle: string }[]>([])
  useEffect(() => {
    let current = true
    const timer = setTimeout(
      () =>
        api('people?q=' + encodeURIComponent(term))
          .then((p) => {
            if (current) list(p)
          })
          .catch((e) => notify(e.message)),
      250,
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [term])
  const friends = library.connections || []
  const act = async (target: string, action: string) => {
    try {
      await api('friend', { target, action })
      await refresh()
    } catch (e) {
      notify((e as Error).message)
    }
  }
  return (
    <section className="narrow">
      <h1>Friends</h1>
      {!library.handle ? (
        <button onClick={login}>Sign in to add friends</button>
      ) : (
        <p>
          {library.public
            ? 'Your profile is discoverable.'
            : 'Your profile is private. Enable sharing in your account to be discoverable.'}
        </p>
      )}
      {friends.map((f) => {
        const incoming = f.recipient === library.handle,
          name = incoming ? f.sender : f.recipient
        return (
          <div className="person" key={name}>
            <a href={'/u/' + name}>@{name}</a>
            <small>
              {f.accepted ? 'Friends' : incoming ? 'Request' : 'Sent'}
            </small>
            {!f.accepted && incoming && (
              <button className="primary" onClick={() => act(name, 'accept')}>
                Accept
              </button>
            )}
            <button onClick={() => act(name, 'remove')}>
              {f.accepted ? 'Remove' : incoming ? 'Decline' : 'Cancel'}
            </button>
          </div>
        )
      })}
      <h2>Public profiles</h2>
      <input
        placeholder="Search by handle"
        value={term}
        onChange={(e) => set(e.target.value)}
      />
      {!people.length && <p>No public profiles found.</p>}
      {people.map(({ handle }) => (
        <div className="person" key={handle}>
          <a href={'/u/' + handle}>@{handle}</a>
          {handle !== library.handle &&
            !friends.some(
              (x) => x.sender === handle || x.recipient === handle,
            ) && (
              <button
                onClick={() => (library.handle ? act(handle, 'add') : login())}
              >
                <UserPlus /> Add friend
              </button>
            )}
        </div>
      ))}
    </section>
  )
}
async function readFeed(url: string) {
  const dest = new URL(url)
  const xml =
    dest.origin === location.origin && dest.pathname === '/api/rss'
      ? await (await fetch(url)).text()
      : (await api('feed?q=' + encodeURIComponent(url))).xml
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (
    doc.querySelector('parsererror') ||
    !doc.querySelector('rss,feed,channel')
  )
    throw Error('Could not read this feed')
  return {
    name: doc.querySelector('title')?.textContent || dest.hostname,
    posts: Array.from(doc.querySelectorAll('item,entry'))
      .slice(0, 10)
      .map((el) => ({
        title: el.querySelector('title')?.textContent,
        href: safe(
          el.querySelector('link')?.getAttribute('href') ||
            el.querySelector('link')?.textContent ||
            '',
        ),
      })),
  }
}
function Feed({ url, remove }: { url: string; remove: () => void }) {
  const [feed, set] = useState<Awaited<ReturnType<typeof readFeed>>>(),
    [err, error] = useState('')
  useEffect(() => {
    readFeed(url)
      .then(set)
      .catch((e) => error(e.message))
  }, [url])
  return (
    <section>
      <div className="between">
        <h3>{feed?.name || url}</h3>
        <button aria-label="Unsubscribe" onClick={remove}>
          <Trash2 />
        </button>
      </div>
      {err && <p>{err}</p>}
      {feed?.posts.map((post, i) => (
        <a
          className="person"
          key={i}
          target="_blank"
          rel="noreferrer"
          href={post.href}
        >
          {post.title}
          <ExternalLink />
        </a>
      ))}
    </section>
  )
}
export function Feeds({
  library,
  save,
  notify,
}: Pick<Props, 'library' | 'save' | 'notify'>) {
  const [url, set] = useState(''),
    [busy, loading] = useState(false)
  return (
    <section className="narrow">
      <h1>Feeds</h1>
      <p>
        Follow public RSS and Atom feeds. Articles refresh when you open this
        page.
      </p>
      <form
        className="row"
        onSubmit={async (e) => {
          e.preventDefault()
          loading(true)
          try {
            await readFeed(url)
            if (await save({ feeds: [...new Set([url, ...library.feeds])] }))
              set('')
          } catch (e) {
            notify((e as Error).message)
          } finally {
            loading(false)
          }
        }}
      >
        <input
          required
          type="url"
          pattern="https://.+"
          maxLength={200}
          value={url}
          onChange={(e) => set(e.target.value)}
          placeholder="https://example.com/feed.xml"
        />
        <button disabled={busy} className="primary">
          <Rss />
          {busy ? 'Checking…' : 'Subscribe'}
        </button>
      </form>
      {!library.feeds.length && (
        <button onClick={() => set('https://www.theverge.com/rss/index.xml')}>
          Try The Verge
        </button>
      )}
      {library.feeds.map((u) => (
        <Feed
          key={u}
          url={u}
          remove={() => save({ feeds: library.feeds.filter((v) => u !== v) })}
        />
      ))}
    </section>
  )
}
