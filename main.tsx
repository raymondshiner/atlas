import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Compass,
  LibraryBig,
  UsersRound,
  Rss,
  Search,
  Plus,
  Check,
  Heart,
  ChevronLeft,
  ChevronRight,
  X,
  UserRound,
  Star,
  Info,
  Bookmark,
  ArrowUpRight,
} from 'lucide-react'
import {
  api,
  catalog,
  categories,
  icons,
  featured,
  type Library,
  type Entry,
} from './library'
import { Editor, Cover } from './Editor'
import { Account, Feeds, People } from './Community'
import './style.css'
const nav = ['Discover', 'Library', 'Friends', 'Feeds']
const navIcons = [Compass, LibraryBig, UsersRound, Rss]
const profile = location.pathname.match(/^\/u\/([a-z0-9_]+)$/)?.[1]
const initial: Library = { items: [], feeds: [], public: false }
function readLocal() {
  try {
    return JSON.parse(localStorage.getItem('atlas') || 'null') || initial
  } catch {
    return initial
  }
}
function App() {
  const [guest, setGuest] = useState<Library>(readLocal),
    [user, setUser] = useState<Library>(),
    [google, setGoogle] = useState('')
  const library = user || guest
  const [page, go] = useState(profile ? 'Profile' : 'Discover'),
    [kind, filter] = useState('All'),
    [term, query] = useState(''),
    [slide, show] = useState(0)
  const [modal, open] = useState<Entry | 'login'>(),
    [message, notify] = useState(''),
    [busy, setBusy] = useState(false)
  const [publicItems, setProfile] = useState<Entry[]>([]),
    [status, setStatus] = useState('All statuses'),
    [order, sort] = useState('Recently added')
  const [found, results] = useState<Entry[]>([]),
    [loading, pending] = useState(false),
    [notice, warn] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const refresh = async () => {
    const data = await api('me')
    setGoogle(data.google)
    setUser(data.user)
  }
  useEffect(() => {
    try {
      if (sessionStorage.getItem('atlas-confirm-deletion')) {
        sessionStorage.removeItem('atlas-confirm-deletion')
        notify('Account deleted. You’re now browsing as a guest.')
      }
    } catch {
      // Session storage can be disabled by browser privacy settings.
    }
    const onDeletion = (event: StorageEvent) => {
      if (event.key === 'atlas-deleted' && event.newValue) location.replace('/')
    }
    window.addEventListener('storage', onDeletion)
    refresh().catch(() => notify('Using this device only'))
    if (profile)
      api('profile?q=' + profile)
        .then((p) => setProfile(p.items))
        .catch((e) => warn(e.message))
    return () => window.removeEventListener('storage', onDeletion)
  }, [])
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => notify(''), 4300)
    return () => clearTimeout(t)
  }, [message])
  useEffect(() => {
    if (modal) {
      dialog.current?.showModal()
      document.body.style.overflow = 'hidden'
    } else {
      dialog.current?.close()
      document.body.style.overflow = ''
    }
  }, [modal])
  const save = async (patch: Partial<Library>) => {
    if (busy) return false
    setBusy(true)
    try {
      const next = { ...library, ...patch }
      if (user) {
        const { revision } = await api('save', next)
        setUser({ ...next, revision })
      } else {
        localStorage.setItem('atlas', JSON.stringify(next))
        setGuest(next)
      }
      return true
    } catch (e) {
      notify((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  const navigate = (name: string) => {
    if (profile && page === 'Profile') history.replaceState({}, '', '/')
    go(name)
    query('')
    filter('All')
    setStatus('All statuses')
    warn('')
    window.scrollTo(0, 0)
  }
  const isDiscover = page === 'Discover',
    isPublic = page === 'Profile'
  const text = term.trim(),
    searching = isDiscover && !!text
  useEffect(() => {
    if (!searching) return
    let active = true
    pending(true)
    results([])
    warn('')
    const t = setTimeout(async () => {
      const types = kind === 'All' ? categories.slice(1) : [kind]
      let failed = 0
      await Promise.all(
        types.map(async (c) => {
          try {
            const hits = await api(
              'search?q=' +
                encodeURIComponent(text) +
                '&kind=' +
                encodeURIComponent(c),
            )
            if (active) results((list) => [...list, ...hits])
          } catch {
            failed++
          }
        }),
      )
      if (active) {
        pending(false)
        if (failed)
          warn(
            'Some catalogs could not be reached. Try again or add a title manually.',
          )
      }
    }, 420)
    return () => {
      active = false
      clearTimeout(t)
    }
  }, [text, kind, searching])
  const hero = featured[slide],
    own = (e: Entry) => library.items.find((x) => x.id === e.id)
  const edit = (e: Entry) => open(own(e) || e)
  const commit = async (e?: Entry) => {
    if (!modal || modal === 'login') return
    const items = library.items.filter((x) => x.id !== modal.id)
    if (e) items.unshift(e)
    if (await save({ items })) {
      open(undefined)
      notify(
        e
          ? user
            ? 'Saved to library'
            : 'Saved on this device'
          : 'Removed from library',
      )
    }
  }
  const control = { library, refresh, save, notify }
  const data = isPublic ? publicItems : isDiscover ? catalog : library.items
  const matches = data.filter(
    (x) =>
      (kind === 'All' || kind === x.kind) &&
      [x.title, x.by, isDiscover ? '' : x.platforms]
        .join(' ')
        .toLowerCase()
        .includes(text.toLowerCase()) &&
      (isDiscover ||
        status === 'All statuses' ||
        (status === 'Owned'
          ? x.owned
          : status === 'Hearted'
            ? x.heart
            : x.status === status)),
  )
  if (!isDiscover)
    matches.sort((a, b) =>
      order === 'Top rated'
        ? (b.score || 0) - (a.score || 0)
        : order === 'A–Z'
          ? a.title.localeCompare(b.title)
          : 0,
    )
  const combined = searching
    ? [...new Map([...matches, ...found].map((x) => [x.id, x])).values()].sort(
        (a, b) =>
          Number(b.title.toLowerCase() === text.toLowerCase()) -
          Number(a.title.toLowerCase() === text.toLowerCase()),
      )
    : matches
  const rows =
    isDiscover && !searching && kind === 'All'
      ? categories
          .slice(1)
          .map((c) => ({ name: c, items: catalog.filter((x) => x.kind === c) }))
      : [
          {
            name: searching ? 'Search results' : isDiscover ? kind : '',
            items: combined,
          },
        ]
  const manual = () =>
    open({
      id: crypto.randomUUID(),
      kind: kind === 'All' ? 'Movies' : kind,
      title: '',
      cover: '',
    })
  return (
    <>
      <header>
        <div className="shell top">
          <button className="brand" onClick={() => navigate('Discover')}>
            <img src="/icon.svg" alt="" />
            Atlas
          </button>
          <nav>
            {nav.map((name, i) => {
              const Icon = navIcons[i]
              return (
                <button
                  key={name}
                  className={page === name ? 'active' : ''}
                  onClick={() => navigate(name)}
                >
                  <Icon />
                  {name}
                </button>
              )
            })}
          </nav>
          <div className="spacer" />
          <div className="search">
            <Search />
            <input
              placeholder={
                page === 'Library'
                  ? 'Search your library'
                  : 'Search titles, artists…'
              }
              value={term}
              onChange={(e) => {
                if (!isDiscover && page !== 'Library') navigate('Discover')
                query(e.target.value)
              }}
            />
            {term && (
              <button aria-label="Clear search" onClick={() => query('')}>
                <X />
              </button>
            )}
          </div>
          <button className="signin" onClick={() => open('login')}>
            <UserRound />
            {user ? '@' + user.handle : 'Sign in'}
          </button>
        </div>
      </header>
      <main className="shell">
        {page === 'Friends' ? (
          <People {...control} login={() => open('login')} />
        ) : page === 'Feeds' ? (
          <Feeds {...control} />
        ) : (
          <>
            {isDiscover && !searching && (
              <section
                className="hero"
                style={{ backgroundImage: 'url(' + hero.back + ')' }}
              >
                <div className="heroText">
                  <div className="eyebrow">
                    <span />
                    SPOTLIGHT
                  </div>
                  <h1>{hero.title}</h1>
                  <div className="metadata">
                    {[
                      hero.kind === 'Movies' ? 'Movie' : 'TV Show',
                      hero.year,
                      hero.genre,
                      hero.duration,
                    ]
                      .filter(Boolean)
                      .join('   ·   ')}
                  </div>
                  <p>{hero.description}</p>
                  <div className="row">
                    <button className="primary" onClick={() => edit(hero)}>
                      {own(hero) ? <Check /> : <Plus />}
                      {own(hero) ? 'In library' : 'Add to library'}
                    </button>
                    <button className="glass" onClick={() => edit(hero)}>
                      <Info /> Details
                    </button>
                  </div>
                </div>
                <div className="dots">
                  {featured.map((x, i) => (
                    <button
                      key={x.id}
                      aria-label={'Feature ' + x.title}
                      className={i === slide ? 'on' : ''}
                      onClick={() => show(i)}
                    />
                  ))}
                </div>
                <div className="arrows">
                  <button
                    aria-label="Previous spotlight"
                    onClick={() => show((slide + 3) % 4)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    aria-label="Next spotlight"
                    onClick={() => show((slide + 1) % 4)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              </section>
            )}
            {!isDiscover && (
              <>
                <div className="between">
                  <h1>{isPublic ? '@' + profile : 'My library'}</h1>
                  {isPublic ? (
                    <a href={'/api/rss?q=' + profile}>
                      <Rss /> RSS
                    </a>
                  ) : (
                    <button
                      className="primary"
                      onClick={() => navigate('Discover')}
                    >
                      <Plus /> Add title
                    </button>
                  )}
                </div>
                <p>
                  {data.length} titles · {data.filter((x) => x.score).length}{' '}
                  rated · {data.filter((x) => x.heart).length} hearted{' '}
                  {!user && !isPublic && ' · Saved on this device'}
                </p>
              </>
            )}
            <div className="filters">
              {categories.map((name, i) => {
                const Icon = icons[i]
                return (
                  <button
                    key={name}
                    className={kind === name ? 'chosen' : ''}
                    onClick={() => filter(name)}
                  >
                    <Icon />
                    {name}
                  </button>
                )
              })}
            </div>
            {!isDiscover && (
              <div className="row sorts">
                <select
                  aria-label="Filter"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  {[
                    'All statuses',
                    'Planned',
                    'In progress',
                    'Completed',
                    'On hold',
                    'Dropped',
                    'Hearted',
                    ...(isPublic ? [] : ['Owned']),
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <select
                  aria-label="Sort"
                  value={order}
                  onChange={(e) => sort(e.target.value)}
                >
                  {['Recently added', 'Top rated', 'A–Z'].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
            )}
            {isDiscover && kind === 'Music' && !searching && (
              <p>
                Search music or paste a Spotify album, track or playlist link
                into the search bar.
              </p>
            )}
            {notice && <p>{notice}</p>}
            {rows.map(({ name, items }) => {
              const strip = isDiscover && !searching && kind === 'All'
              return (
                <section className="shelf" key={name}>
                  {name && (
                    <div className="between">
                      <h2>{name}</h2>
                      {strip ? (
                        <button className="plain" onClick={() => filter(name)}>
                          View all <ChevronRight />
                        </button>
                      ) : (
                        <button className="plain" onClick={manual}>
                          <Plus />
                          Add manually
                        </button>
                      )}
                    </div>
                  )}
                  <div className={strip ? 'grid strip' : 'grid'}>
                    {items.map((x) => {
                      const saved = own(x),
                        rating = isPublic ? x : saved
                      return (
                        <button
                          key={x.id}
                          className="card"
                          onClick={() =>
                            edit(
                              isPublic
                                ? {
                                    id: x.id,
                                    kind: x.kind,
                                    title: x.title,
                                    cover: x.cover,
                                    by: x.by,
                                    year: x.year,
                                  }
                                : x,
                            )
                          }
                        >
                          <div
                            className={
                              'poster ' + (x.kind === 'Music' ? 'album' : '')
                            }
                          >
                            <Cover item={x} />
                            <span className={'badge ' + (saved ? 'saved' : '')}>
                              {saved ? (
                                <Bookmark fill="currentColor" />
                              ) : (
                                <Plus />
                              )}
                            </span>
                          </div>
                          <strong>{x.title}</strong>
                          <small>
                            {[
                              searching || !isDiscover ? x.kind : '',
                              x.kind === 'Music' ? x.by : x.year,
                              !isDiscover ? x.status : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                          {rating && (
                            <small className="score">
                              {!!rating.score && (
                                <>
                                  <Star size={14} fill="currentColor" />
                                  {rating.score}
                                </>
                              )}
                              {rating.heart && (
                                <Heart
                                  className="pink"
                                  size={14}
                                  fill="currentColor"
                                />
                              )}
                              {!isPublic && rating.owned && 'Owned'}
                            </small>
                          )}
                        </button>
                      )
                    })}
                  </div>
                  {searching && loading ? (
                    <p>Searching catalogs…</p>
                  ) : (
                    !items.length &&
                    !notice && (
                      <p>
                        {data.length || isDiscover
                          ? 'No matching titles.'
                          : 'No titles yet.'}
                      </p>
                    )
                  )}
                </section>
              )
            })}
            {isDiscover && (
              <button onClick={manual}>
                <Plus /> Add manually
              </button>
            )}
          </>
        )}
        <footer>
          <a
            href="/privacy/"
            style={{ display: 'inline-flex', marginRight: 16 }}
          >
            Privacy policy
          </a>
          Atlas · Catalogs from Cinemeta, Steam, Apple and Open Library
        </footer>
      </main>
      <dialog
        ref={dialog}
        onCancel={() => open(undefined)}
        onClick={(e) => {
          if (e.target === dialog.current) open(undefined)
        }}
      >
        <div className="sheet">
          <button
            className="close"
            aria-label="Close"
            onClick={() => open(undefined)}
          >
            <X />
          </button>
          {modal === 'login' ? (
            <Account
              {...control}
              google={google}
              close={() => open(undefined)}
              guest={guest}
            />
          ) : (
            modal && (
              <Editor entry={modal} exists={!!own(modal)} commit={commit} />
            )
          )}
          {message && <div className="toast">{message}</div>}
        </div>
      </dialog>
      {message && !modal && <div className="toast">{message}</div>}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
