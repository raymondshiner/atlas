import { useState, useEffect } from 'react'
import {
  Heart,
  Check,
  Plus,
  Trash2,
  ArrowUpRight,
  ImagePlus,
} from 'lucide-react'
import { api, categories, ratings, safe, service, type Entry } from './library'
export function Cover({ item }: { item: Entry }) {
  const [failed, setFailed] = useState('')
  const src =
    safe(item.cover) !== failed ? safe(item.cover) : safe(item.fallback)
  return src && src !== failed ? (
    <img
      referrerPolicy="no-referrer"
      src={src}
      alt=""
      onError={() => setFailed(src)}
    />
  ) : (
    <div className="fallback">{item.title}</div>
  )
}
export function Editor({
  entry,
  exists,
  commit,
}: {
  entry: Entry
  exists: boolean
  commit: (item?: Entry) => void
}) {
  const [x, set] = useState<Entry>({ status: 'Planned', ...entry })
  const edit = (patch: Partial<Entry>) => set((prev) => ({ ...prev, ...patch }))
  const sections = x.sections || []
  const [art, setArt] = useState(false)
  const [label, url] = service(x)
  useEffect(() => {
    if (!/^tt\d+$/.test(entry.id) || entry.description) return
    api('details?kind=' + encodeURIComponent(entry.kind) + '&q=' + entry.id)
      .then(({ cover, ...data }) =>
        set((prev) => ({ ...prev, ...data, cover: prev.cover || cover })),
      )
      .catch(() => {})
  }, [entry.id])
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (x.title.trim()) commit({ ...x, title: x.title.trim() })
      }}
    >
      <div className="intro">
        <div className="thumb">
          <Cover item={x} />
        </div>
        <div>
          <small>
            {x.kind} {x.year && ' · ' + x.year}
          </small>
          <h2>{x.title || 'New title'}</h2>
          <p>{[x.by, x.duration].filter(Boolean).join(' · ')}</p>
          <a target="_blank" rel="noreferrer" href={url}>
            {label} <ArrowUpRight size={15} />
          </a>
        </div>
      </div>
      {x.description && <p className="description">{x.description}</p>}
      {entry.title === '' && (
        <div className="row">
          <input
            required
            placeholder="Title"
            value={x.title}
            onChange={(e) => edit({ title: e.target.value })}
          />
          <select
            value={x.kind}
            onChange={(e) => edit({ kind: e.target.value })}
          >
            {categories.slice(1).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      )}
      <button className="plain" type="button" onClick={() => setArt(!art)}>
        <ImagePlus /> Customize cover
      </button>
      {art && (
        <div className="row">
          <input
            aria-label="Cover URL"
            type="url"
            pattern="https://.+"
            placeholder="https://… image URL"
            value={x.cover}
            onChange={(e) =>
              edit({
                original: x.original ?? entry.cover,
                cover: e.target.value,
              })
            }
          />
          <button
            type="button"
            onClick={() => edit({ cover: x.original ?? entry.cover })}
          >
            Reset
          </button>
        </div>
      )}
      <div className="row">
        <label>
          Status
          <select
            value={x.status}
            onChange={(e) => edit({ status: e.target.value })}
          >
            {['Planned', 'In progress', 'Completed', 'On hold', 'Dropped'].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
        </label>
        <label>
          Progress
          <input
            placeholder={
              (
                {
                  Books: 'Page 72',
                  Music: 'Track 3',
                  'TV Shows': 'S2 E4',
                  'Video Games': '18 hours',
                } as Record<string, string>
              )[x.kind] || '42 minutes'
            }
            value={x.progress || ''}
            onChange={(e) => edit({ progress: e.target.value })}
          />
        </label>
      </div>
      <div className="between">
        <strong>My rating</strong>
        <b>{x.score ? ratings[x.score * 2 - 1] : 'Unrated'}</b>
      </div>
      <div className="ratings">
        {ratings.map((r, i) => (
          <button
            key={r}
            type="button"
            title={r}
            aria-label={r}
            className={x.score === (i + 1) / 2 ? 'primary' : ''}
            onClick={() =>
              edit({ score: x.score === (i + 1) / 2 ? 0 : (i + 1) / 2 })
            }
          >
            {(i + 1) / 2}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-pressed={!!x.heart}
        className={'plain ' + (x.heart ? 'pink' : '')}
        onClick={() => edit({ heart: !x.heart })}
      >
        <Heart fill={x.heart ? 'currentColor' : 'none'} /> Something positive
        stands out
      </button>
      <hr />
      <div className="between">
        <strong>Private details</strong>
        <label className="inline">
          <input
            type="checkbox"
            checked={!!x.owned}
            onChange={(e) => edit({ owned: e.target.checked })}
          />{' '}
          I own this
        </label>
      </div>
      {x.owned && (
        <label>
          Platforms or formats (comma-separated)
          <input
            placeholder="Blu-ray, Apple TV, Prime Video"
            value={x.platforms || ''}
            onChange={(e) => edit({ platforms: e.target.value })}
          />
        </label>
      )}
      {sections.map((s, i) => (
        <div key={i}>
          <div className="row">
            <input
              aria-label="Section name"
              placeholder="Section name, e.g. Favorite scenes"
              value={s.name}
              onChange={(e) =>
                edit({
                  sections: sections.map((o, j) =>
                    i === j ? { ...s, name: e.target.value } : o,
                  ),
                })
              }
            />
            <button
              type="button"
              aria-label="Remove section"
              onClick={() =>
                edit({ sections: sections.filter((_, j) => i !== j) })
              }
            >
              <Trash2 />
            </button>
          </div>
          <textarea
            placeholder="Write a note…"
            value={s.text}
            onChange={(e) =>
              edit({
                sections: sections.map((o, j) =>
                  i === j ? { ...s, text: e.target.value } : o,
                ),
              })
            }
          />
        </div>
      ))}
      <button
        className="plain"
        type="button"
        onClick={() =>
          edit({ sections: [...sections, { name: '', text: '' }] })
        }
      >
        <Plus /> Add section
      </button>
      <div className="actions">
        {exists && (
          <button
            type="button"
            aria-label="Remove from library"
            onClick={() => {
              if (confirm('Remove this title and its notes?')) commit()
            }}
          >
            <Trash2 />
          </button>
        )}
        <button className="primary">
          <Check />
          {exists ? 'Save changes' : 'Add to library'}
        </button>
      </div>
    </form>
  )
}
