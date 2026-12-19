import { useMemo, useState } from 'react'
import { useSupabaseTable } from '../hooks/useSupabaseTable.js'
import { CULTURE_SECTIONS, cultureFromRow, filterCulture, groupCulture, sectionOf } from '../lib/culture.js'
import { notesToPlainText } from '../lib/richNotes.js'
import { confirmDelete } from '../lib/confirm.js'
import CultureForm from './CultureForm.jsx'
import Icon from './Icon.jsx'
import './PlacesSection.scss'

const placeFromRow = (r) => ({ id: r.id, name: r.name, kind: r.kind })
const SORTS = [
  ['az', 'A–Z'],
  ['place', 'By place'],
  ['newest', 'Newest'],
]

// Maps & Places → All culture: every place's Local flavor in one
// encyclopedia — filter by type, search, A–Z or by place.
function CultureView({ campaignId, onOpenPlace }) {
  const filters = { campaign_id: campaignId }
  const culture = useSupabaseTable('culture_entries', { fromRow: cultureFromRow, orderBy: 'name', filters })
  const { items: places } = useSupabaseTable('places', { fromRow: placeFromRow, orderBy: 'name', filters })
  const [section, setSection] = useState('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('az')
  const [editing, setEditing] = useState(null) // an entry, 'new' or null

  const placeNames = useMemo(() => new Map(places.map((p) => [p.id, p.name])), [places])
  const placeName = (id) => placeNames.get(id) || ''
  const searched = filterCulture(culture.items, { query, placeName })
  const groups = groupCulture(filterCulture(searched, { section }), sort, placeName)
  const countFor = (id) => (id === 'all' ? searched.length : searched.filter((e) => sectionOf(e.kind).id === id).length)
  const missing = culture.error && /culture_entries/.test(culture.error)

  async function save(payload) {
    if (editing && editing !== 'new') await culture.updateItem(editing.id, payload)
    else await culture.addItem({ ...payload, campaign_id: campaignId })
  }
  async function remove() {
    if (!editing || editing === 'new' || !confirmDelete(`“${editing.name}”`)) return
    await culture.removeItem(editing.id)
    setEditing(null)
  }

  return (
    <section className="culture-view">
      <div className="culture-view__toolbar">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search foods, slang, customs…"
          aria-label="Search culture"
        />
        <div className="culture-view__chips" role="group" aria-label="Type">
          {[{ id: 'all', label: 'All' }, ...CULTURE_SECTIONS].map((s) => (
            <button
              key={s.id}
              type="button"
              className={`culture-chip${section === s.id ? ' culture-chip--on' : ''}`}
              aria-pressed={section === s.id}
              onClick={() => setSection(s.id)}
            >
              {s.label} · {countFor(s.id)}
            </button>
          ))}
        </div>
        <label className="culture-view__sort">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn--primary" onClick={() => setEditing('new')} disabled={missing}>
          + Add
        </button>
      </div>

      {editing && (
        <CultureForm
          entry={editing === 'new' ? null : editing}
          places={places}
          onSave={save}
          onDelete={remove}
          onClose={() => setEditing(null)}
        />
      )}

      {culture.loading && <p className="empty-state">Loading…</p>}
      {missing ? (
        <p className="empty-state empty-state--error">Run the latest supabase/schema.sql first (it adds Local flavor).</p>
      ) : (
        culture.error && <p className="empty-state empty-state--error">{culture.error}</p>
      )}

      {!culture.loading && !culture.error && culture.items.length === 0 && (
        <p className="empty-state">
          No culture yet. Add the foods, slang, customs and goods you come across — or tag them in your session notes with{' '}
          <strong>^food</strong>, <strong>^drink</strong>, <strong>^slang</strong>, <strong>^custom</strong>,{' '}
          <strong>^festival</strong> or <strong>^goods</strong>.
        </p>
      )}
      {!culture.loading && !culture.error && culture.items.length > 0 && groups.length === 0 && (
        <p className="empty-state">Nothing matches.</p>
      )}

      {groups.length > 0 && (
        <div className="culture-view__list panel">
          {groups.map((g) => (
            <section key={g.heading} className="culture-view__group">
              <h3 className="culture-view__heading">{g.heading}</h3>
              {g.entries.map((e) => (
                <div key={e.id} className="culture-row">
                  <button type="button" className="culture-row__name" onClick={() => setEditing(e)}>
                    {e.name}
                    {e.price && <span className="culture-row__price"> · {e.price}</span>}
                  </button>
                  <span className="tag-badge tag-badge--culture culture-row__kind">{e.kind}</span>
                  <p className="culture-row__notes">{notesToPlainText(e.notes)}</p>
                  <span className="culture-row__places">
                    <Icon name="pin" />
                    {e.placeIds.filter((id) => placeNames.has(id)).length === 0 ? (
                      <span className="culture-row__none">No place yet</span>
                    ) : (
                      e.placeIds
                        .filter((id) => placeNames.has(id))
                        .map((id) => (
                          <button key={id} type="button" className="culture-row__place" onClick={() => onOpenPlace?.(id)}>
                            {placeNames.get(id)}
                          </button>
                        ))
                    )}
                  </span>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}
    </section>
  )
}

export default CultureView
