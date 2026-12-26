const json = async (url: string) => {
  const response = await fetch(url, {
    cf: { cacheTtl: 1800, cacheEverything: true },
    signal: AbortSignal.timeout(9000),
    headers: {
      'User-Agent': 'AtlasMediaTracker/1.0 (https://atlas.shiner.app)',
    },
  } as RequestInit)
  if (!response.ok) throw Error('Catalog unavailable')
  return response.json() as Promise<any>
}
export async function search(kind: string, term: string) {
  const q = encodeURIComponent(term)
  const spotify = term.match(
    /^https:\/\/open\.spotify\.com\/(?:intl-[a-z]+\/)?(album|track|playlist)\/([a-zA-Z0-9]{22})/,
  )
  if (spotify) {
    if (kind !== 'Music') return []
    const path = spotify[1] + '/' + spotify[2]
    const m = await json(
      'https://open.spotify.com/oembed?url=' +
        encodeURIComponent('https://open.spotify.com/' + path),
    )
    return [
      {
        id: 'spotify/' + path,
        title: m.title,
        kind,
        cover: m.thumbnail_url,
        by: 'Spotify',
      },
    ]
  }
  if (kind === 'Movies' || kind === 'TV Shows') {
    const type = kind === 'Movies' ? 'movie' : 'series'
    const { metas } = await json(
      'https://v3-cinemeta.strem.io/catalog/' +
        type +
        '/top/search=' +
        q +
        '.json',
    )
    return metas
      .slice(0, 24)
      .map((m: any) => ({
        id: m.id,
        title: m.name,
        year: m.releaseInfo,
        cover: m.poster,
        back: m.background,
        kind,
      }))
  }
  if (kind === 'Video Games') {
    const { items } = await json(
      'https://store.steampowered.com/api/storesearch/?term=' +
        q +
        '&l=en&cc=US',
    )
    return items.map((m: any) => ({
      id: 'steam' + m.id,
      title: m.name,
      kind,
      by: 'Steam',
      cover:
        'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/' +
        m.id +
        '/library_600x900.jpg',
      fallback: m.tiny_image,
    }))
  }
  if (kind === 'Books') {
    try {
      const { docs } = await json(
        'https://openlibrary.org/search.json?q=' +
          q +
          '&limit=18&fields=key,title,cover_i,author_name,first_publish_year',
      )
      return docs.map((m: any) => ({
        id: m.key,
        title: m.title,
        kind,
        year: m.first_publish_year,
        by: m.author_name?.[0],
        cover: m.cover_i
          ? 'https://covers.openlibrary.org/b/id/' + m.cover_i + '-L.jpg'
          : '',
      }))
    } catch {
      const { results } = await json(
        'https://itunes.apple.com/search?term=' + q + '&media=ebook&limit=18',
      )
      return results.map((m: any) => ({
        id: 'book' + m.trackId,
        title: m.trackName,
        by: m.artistName,
        year: m.releaseDate?.slice(0, 4),
        kind,
        cover: m.artworkUrl100?.replace('100x100', '600x600'),
      }))
    }
  }
  try {
    const { results } = await json(
      'https://itunes.apple.com/search?term=' +
        q +
        '&media=music&limit=24&country=us',
    )
    return results.map((m: any) => ({
      id: 'apple' + (m.trackId || m.collectionId),
      title: m.trackName || m.collectionName,
      by: m.artistName,
      year: m.releaseDate?.slice(0, 4),
      kind: 'Music',
      cover: m.artworkUrl100?.replace('100x100', '600x600'),
    }))
  } catch {
    const { data } = await json('https://api.deezer.com/search?q=' + q)
    return data.map((m: any) => ({
      id: 'deezer' + m.id,
      title: m.title,
      by: m.artist.name,
      kind: 'Music',
      cover: m.album.cover_big,
    }))
  }
}
export async function details(id: string, kind: string) {
  if (!/^tt\d+$/.test(id)) return {}
  const { meta: m } = await json(
    'https://v3-cinemeta.strem.io/meta/' +
      (kind === 'Movies' ? 'movie' : 'series') +
      '/' +
      id +
      '.json',
  )
  return {
    by: m.director?.[0] || m.genre?.join(' · '),
    genre: m.genre?.join(' · '),
    duration: m.runtime,
    description: m.description,
    cover: m.poster,
  }
}
