import { useMemo, useState } from 'react'
import { useSupabaseTable } from '../hooks/useSupabaseTable.js'
import { useCampaignData, useCampaignNav } from '../hooks/useCampaignData.js'
import { TAG_GROUPS, tagText } from '../lib/tags.js'
import { buildWiki } from '../lib/wiki.js'
import { entityKey } from '../lib/entities.js'
import { countByPlace, cultureFromRow, entriesForPlace, flavorSections } from '../lib/culture.js'
import { formatSessionDate } from '../lib/sessionNotes.js'
import Modal from './Modal.jsx'
import TagBadge from './TagBadge.jsx'
import Icon from './Icon.jsx'
import CultureForm from './CultureForm.jsx'
import './PlacesSection.scss'
import { confirmDelete } from '../lib/confirm.js'
import { RichText, RichTextEditor } from './RichText.jsx'

const PLACE_KINDS = TAG_GROUPS.place.kinds
const KIND_ORDER = ['City', 'Region', 'Location', 'Dungeon', 'Campsite'].filter((k) => PLACE_KINDS.includes(k))

const emptyForm = { name: '', kind: PLACE_KINDS[0], notes: '' }

const fromRow = (r) => ({ id: r.id, name: r.name, kind: r.kind, notes: r.notes })

// Maps & Places → Places: a gazetteer. Places (mostly made by tagging
// "#city Waterdeep" in session notes) are listed by kind on the left; the
// chosen one's page shows what it's like — its Local flavor (foods,
// slang, customs, goods), who's there and the sessions it came up in.
function PlacesSection({ campaignId, placeId, onSelectPlace }) {
  const { items: places, loading, error, addItem, updateItem, removeItem } = useSupabaseTable(
    'places',
    { fromRow, orderBy: 'name', filters: { campaign_id: campaignId } },
  )
  const culture = useSupabaseTable('culture_entries', {
    fromRow: cultureFromRow,
    orderBy: 'name',
    filters: { campaign_id: campaignId },
  })
  const data = useCampaignData()
  const nav = useCampaignNav()
  const [query, setQuery] = useState('')
  // The Local flavor entry being edited: an entry, 'new', or null.
  const [flavor, setFlavor] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState(null)

  function startAdding() {
    setForm(emptyForm)
    setEditingId(null)
    setFormError(null)
    setFormOpen(true)
  }

  function startEditing(place) {
    setForm({ name: place.name, kind: place.kind, notes: place.notes })
    setEditingId(place.id)
    setFormError(null)
    setFormOpen(true)
  }

  function closeForm() {
    setFormOpen(false)
    setEditingId(null)
    setForm(emptyForm)
    setFormError(null)
  }

  async function submitForm(event) {
    event.preventDefault()
    if (!form.name.trim()) return
    const payload = { name: form.name, kind: form.kind, notes: form.notes }
    try {
      if (editingId) {
        await updateItem(editingId, payload)
      } else {
        const created = await addItem(payload)
        if (created?.id) onSelectPlace?.(created.id)
      }
      closeForm()
    } catch (err) {
      setFormError(err.message)
    }
  }

  async function removePlace(id) {
    const target = places.find((x) => x.id === id)
    if (!confirmDelete(target?.name ? `“${target.name}”` : 'this place')) return
    await removeItem(id)
    if (editingId === id) closeForm()
  }

  const counts = useMemo(() => countByPlace(culture.items), [culture.items])
  const wiki = useMemo(() => buildWiki(data?.entities || []), [data?.entities])
  const needle = query.trim().toLowerCase()
  const shown = places.filter((p) => !needle || p.name.toLowerCase().includes(needle))
  // Grouped by kind, biggest first (City, Region…), anything else last.
  const groups = [...KIND_ORDER, ...new Set(shown.map((p) => p.kind).filter((k) => !KIND_ORDER.includes(k)))]
    .map((kind) => ({ kind, places: shown.filter((p) => p.kind === kind) }))
    .filter((g) => g.places.length > 0)
  const place = places.find((p) => p.id === placeId) || places[0] || null

  const article = place ? wiki.byKey.get(entityKey('place', place.id)) : null
  // People here: NPCs met there, or written about alongside it.
  const people = useMemo(() => {
    if (!place) return []
    const npcs = data?.tables?.npc?.items || []
    const ids = new Set((article?.alongside || []).filter((a) => a.key.startsWith('npc:')).map((a) => a.key.slice(4)))
    const name = place.name.trim().toLowerCase()
    for (const n of npcs) if (name && (n.met_at || '').toLowerCase().includes(name)) ids.add(n.id)
    return npcs.filter((n) => ids.has(n.id)).sort((a, b) => a.name.localeCompare(b.name))
  }, [place, article, data?.tables?.npc?.items])
  const notedIn = article?.notedIn || []
  const sections = place ? flavorSections(entriesForPlace(culture.items, place.id)) : []
  const missingCulture = culture.error && /culture_entries/.test(culture.error)

  async function saveFlavor(payload) {
    if (flavor && flavor !== 'new') await culture.updateItem(flavor.id, payload)
    else await culture.addItem({ ...payload, campaign_id: campaignId })
  }
  async function deleteFlavor() {
    if (!flavor || flavor === 'new' || !confirmDelete(`“${flavor.name}”`)) return
    await culture.removeItem(flavor.id)
    setFlavor(null)
  }

  return (
    <section className="places-section">
      {formOpen && (
        <Modal onClose={closeForm} label={editingId ? 'Edit Place' : 'Add Place'}>
          <form className="place-form" onSubmit={submitForm}>
            <div className="place-form__grid">
              <div className="field">
                <label htmlFor="place-name">Name</label>
                <input
                  id="place-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Waterdeep"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="place-kind">Tag</label>
                <select
                  id="place-kind"
                  value={form.kind}
                  onChange={(e) => setForm({ ...form, kind: e.target.value })}
                >
                  {PLACE_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {tagText('place', kind)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="place-notes">Notes</label>
              <RichTextEditor
                id="place-notes"
                value={form.notes}
                onChange={(html) => setForm((prev) => ({ ...prev, notes: html }))}
                ariaLabel="Notes"
                placeholder="Walled port city, the harbour district smells of fish and trouble..."
              />
            </div>
            {formError && <p className="empty-state empty-state--error">{formError}</p>}
            <div className="place-form__actions">
              {/* Delete lives here, away from Save — not on the card. */}
              {editingId && (
                <button type="button" className="btn btn--danger form-delete" onClick={() => removePlace(editingId)}>
                  Delete
                </button>
              )}
              <button type="button" className="btn btn--text" onClick={closeForm}>
                Cancel
              </button>
              <button type="submit" className="btn btn--primary">
                {editingId ? 'Save Changes' : 'Add Place'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {flavor && (
        <CultureForm
          entry={flavor === 'new' ? null : flavor}
          placeId={place?.id}
          places={places}
          onSave={saveFlavor}
          onDelete={deleteFlavor}
          onClose={() => setFlavor(null)}
        />
      )}

      {loading && <p className="empty-state">Loading…</p>}
      {error && <p className="empty-state empty-state--error">{error}</p>}

      {!loading && !error && places.length === 0 && (
        <div className="empty-state">
          <p>
            No places yet. Tag one in your session notes with <strong>#city</strong>, <strong>#dungeon</strong>,{' '}
            <strong>#region</strong>, <strong>#campsite</strong> or <strong>#location</strong>, or add it here.
          </p>
          <button type="button" className="btn btn--primary" onClick={startAdding}>
            + Add Place
          </button>
        </div>
      )}

      {!loading && !error && place && (
        <div className="places-section__layout">
          <nav className="places-section__index panel" aria-label="Places">
            <div className="places-section__index-top">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search places…"
                aria-label="Search places"
              />
              <button type="button" className="btn" onClick={startAdding} aria-label="Add place" title="Add place">
                <Icon name="plus" />
              </button>
            </div>
            {groups.map((g) => (
              <div key={g.kind} className="places-section__group">
                <h4>{g.kind}</h4>
                {g.places.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`places-section__item${p.id === place.id ? ' places-section__item--on' : ''}`}
                    aria-current={p.id === place.id ? 'true' : undefined}
                    onClick={() => onSelectPlace?.(p.id)}
                  >
                    <span>{p.name}</span>
                    {counts.get(p.id) ? (
                      <span className="places-section__count" title="Local flavor entries">
                        {counts.get(p.id)}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            ))}
            {groups.length === 0 && <p className="places-section__none">No place matches “{query}”.</p>}
          </nav>

          <article className="place-page panel" aria-label={place.name}>
            <header className="place-page__header">
              <h2 className="place-page__name">{place.name}</h2>
              <TagBadge group="place" kind={place.kind} />
              <button type="button" className="btn place-page__edit" onClick={() => startEditing(place)}>
                <Icon name="edit" /> Edit
              </button>
            </header>
            {place.notes ? (
              <RichText className="place-page__about" value={place.notes} />
            ) : (
              <p className="place-page__empty">Nothing written about {place.name} yet — Edit to describe it.</p>
            )}

            <div className="place-page__section-head">
              <h3>Local flavor</h3>
              <button type="button" className="btn btn--primary" onClick={() => setFlavor('new')} disabled={missingCulture}>
                + Add
              </button>
            </div>
            {missingCulture ? (
              <p className="empty-state empty-state--error">Run the latest supabase/schema.sql first (it adds Local flavor).</p>
            ) : sections.length === 0 ? (
              <p className="place-page__empty">
                What do they eat and drink here, how do people talk, what do they celebrate or sell? Add it here, or tag it in
                your notes: <kbd>^food Fishcake Pie</kbd> in the same paragraph as <kbd>#{place.name}</kbd>.
              </p>
            ) : (
              <div className="place-page__flavor">
                {sections.map((section) => (
                  <section key={section.id} className="flavor-box">
                    <h4>
                      <Icon name={section.icon} /> {section.label}
                    </h4>
                    {section.entries.map((e) => (
                      <button key={e.id} type="button" className="flavor-box__entry" onClick={() => setFlavor(e)}>
                        <span className="flavor-box__name">{e.name}</span>
                        {(section.kinds.length > 1 || e.price) && (
                          <span className="flavor-box__meta">
                            {[section.kinds.length > 1 && e.kind, e.price].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        {e.notes && <RichText className="flavor-box__notes" value={e.notes} />}
                      </button>
                    ))}
                  </section>
                ))}
              </div>
            )}

            {(people.length > 0 || notedIn.length > 0) && (
              <div className="place-page__footer">
                {people.length > 0 && (
                  <div>
                    <h3>People here</h3>
                    <div className="place-page__chips">
                      {people.map((n) => (
                        <button key={n.id} type="button" className="mention mention--person" onClick={() => nav.openEntity('npc', n.id)}>
                          {n.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {notedIn.length > 0 && (
                  <div>
                    <h3>Noted in</h3>
                    <ul className="place-page__noted">
                      {notedIn.map((n) => (
                        <li key={`${n.source.type}:${n.source.id}`}>
                          <button type="button" className="btn btn--text" onClick={() => nav.openEntity(n.source.type, n.source.id)}>
                            {n.source.type === 'session' ? n.source.title : 'Quick note'}
                          </button>
                          {n.source.type === 'session' && n.source.raw.session_date && (
                            <span>{formatSessionDate(n.source.raw.session_date)}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </article>
        </div>
      )}
    </section>
  )
}

export default PlacesSection
