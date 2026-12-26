import fs from 'node:fs'
const list = []
for (const term of [
  'Random Access Memories Daft Punk',
  'Currents Tame Impala',
  'Rumours Fleetwood Mac',
  'Blonde Frank Ocean',
  'In Rainbows Radiohead',
  'Midnights Taylor Swift',
]) {
  const data = await (
    await fetch(
      'https://itunes.apple.com/search?term=' +
        encodeURIComponent(term) +
        '&entity=album&limit=2',
    )
  ).json()
  const m = data.results[0]
  if (m)
    list.push({
      id: 'apple' + m.collectionId,
      title: m.collectionName,
      by: m.artistName,
      year: m.releaseDate.slice(0, 4),
      kind: 'Music',
      cover: m.artworkUrl100.replace('100x100', '600x600'),
    })
}
fs.writeFileSync('albums.json', JSON.stringify(list))
console.log(list.map((x) => x.title))
