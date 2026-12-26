import seed from './seed.json'
import {
  Clapperboard,
  Tv,
  Gamepad2,
  Music2,
  BookOpen,
  LayoutGrid,
} from 'lucide-react'
export const categories = [
  'All',
  'Movies',
  'TV Shows',
  'Video Games',
  'Music',
  'Books',
]
export const icons = [LayoutGrid, Clapperboard, Tv, Gamepad2, Music2, BookOpen]
export const ratings = [
  'Horrible/Offensive',
  'Bad',
  'Disappointing',
  'Underwhelming',
  'Neutral',
  'Decent',
  'Good',
  'Great',
  'Amazing',
  'Masterpiece',
]
export type Entry = {
  id: string
  title: string
  kind: string
  cover: string
  year?: string | number
  by?: string
  description?: string
  duration?: string
  genre?: string
  back?: string
  fallback?: string
  original?: string
  status?: string
  score?: number
  heart?: boolean
  owned?: boolean
  platforms?: string
  sections?: { name: string; text: string }[]
  progress?: string
}
export type Library = {
  items: Entry[]
  feeds: string[]
  public: boolean
  handle?: string
  revision?: number
  connections?: { sender: string; recipient: string; accepted: number }[]
}
const games = [
  ['Elden Ring', 1245620],
  ['Hades', 1145360],
  ['Hollow Knight', 367520],
  ['Stardew Valley', 413150],
  ['Baldur’s Gate 3', 1086940],
  ['Cyberpunk 2077', 1091500],
].map(([title, id]) => ({
  title: String(title),
  id: 'steam' + id,
  kind: 'Video Games',
  cover:
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/' +
    id +
    '/library_600x900.jpg',
  by: 'Steam',
}))
const books = [
  ['Dune', 'Frank Herbert', '9780441172719'],
  ['The Hobbit', 'J.R.R. Tolkien', '9780547928227'],
  ['1984', 'George Orwell', '9780451524935'],
  ['The Martian', 'Andy Weir', '9780553418026'],
  ['The Great Gatsby', 'F. Scott Fitzgerald', '9780743273565'],
  ['Fahrenheit 451', 'Ray Bradbury', '9781451673319'],
].map(([title, by, id]) => ({
  title,
  by,
  id,
  kind: 'Books',
  cover: 'https://covers.openlibrary.org/b/isbn/' + id + '-L.jpg',
}))
import albums from './albums.json'
export const catalog: Entry[] = [...seed, ...games, ...albums, ...books]
export const featured = [seed[0], seed[14], seed[1], seed[17]]
export async function api(path: string, data?: unknown) {
  const res = await fetch(
    '/api/' + path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {},
  )
  if (!res.headers.get('content-type')?.includes('json'))
    throw Error('Account services unavailable')
  const result = await res.json()
  if (!res.ok) throw Error(result.error || 'Request failed')
  return result
}
export const safe = (url?: string) =>
  typeof url === 'string' && url.startsWith('https://') ? url : undefined
export function service(x: Entry) {
  if (/^spotify\/(album|track|playlist)\/[a-zA-Z0-9]{22}$/.test(x.id))
    return ['Open in Spotify', 'https://open.spotify.com/' + x.id.slice(8)]
  const term = encodeURIComponent(
    x.title + (x.kind === 'Music' ? ' ' + (x.by || '') : ''),
  )
  switch (x.kind) {
    case 'Music':
      return ['Open in Spotify', 'https://open.spotify.com/search/' + term]
    case 'Video Games':
      return [
        'Find on Steam',
        /^steam\d+$/.test(x.id)
          ? 'https://store.steampowered.com/app/' + x.id.slice(5)
          : 'https://store.steampowered.com/search/?term=' + term,
      ]
    case 'Books':
      return ['Open Library', 'https://openlibrary.org/search?q=' + term]
    default:
      return [
        'Where to watch · JustWatch',
        'https://www.justwatch.com/us/search?q=' + term,
      ]
  }
}
