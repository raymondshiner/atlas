import fs from 'node:fs'
const ids = [
  'tt15239678',
  'tt0816692',
  'tt0133093',
  'tt0245429',
  'tt6751668',
  'tt1856101',
  'tt1375666',
  'tt15398776',
  'tt1160419',
  'tt0110912',
  'tt2543164',
  'tt2879552',
  'tt0944947',
  'tt0903747',
  'tt11280740',
  'tt4574334',
  'tt13406094',
  'tt3581920',
  'tt5753856',
  'tt14452776',
  'tt0386676',
  'tt1475582',
  'tt0407362',
  'tt2467372',
]
let items = []
for (let i = 0; i < ids.length; i += 4)
  items.push(
    ...(await Promise.all(
      ids.slice(i, i + 4).map(async (id) => {
        let kind = i < 12 ? 'Movies' : 'TV Shows'
        let { meta: m } = await (
          await fetch(
            'https://v3-cinemeta.strem.io/meta/' +
              (i < 12 ? 'movie' : 'series') +
              '/' +
              id +
              '.json',
          )
        ).json()
        return {
          id,
          title: m.name,
          kind,
          year: String(m.year || m.releaseInfo).slice(0, 4),
          by: m.director?.[0] || m.genre?.join(' · '),
          genre: m.genre?.slice(0, 2).join(' · '),
          duration: m.runtime,
          cover: m.poster,
          back: m.background,
          description: m.description?.split('. ')[0] + '.',
        }
      }),
    )),
  )
console.log(
  items[0],
  items.map((x) => x.title),
)
fs.writeFileSync('seed.json', JSON.stringify(items))
