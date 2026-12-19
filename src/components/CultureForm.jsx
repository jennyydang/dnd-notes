import { useState } from 'react'
import Modal from './Modal.jsx'
import { RichTextEditor } from './RichText.jsx'
import { CULTURE_KINDS } from '../lib/culture.js'
import { tagText } from '../lib/tags.js'

// Add or edit one Local flavor entry: its type, name, price, the places
// it's found in and a description. `entry` null = a new one (found in
// `placeId`, when added from a place's page).
function CultureForm({ entry, placeId, places, onSave, onDelete, onClose }) {
  const [form, setForm] = useState(() => ({
    kind: entry?.kind || 'Food',
    name: entry?.name || '',
    price: entry?.price || '',
    notes: entry?.notes || '',
    placeIds: entry ? entry.placeIds : placeId ? [placeId] : [],
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const placeById = new Map(places.map((p) => [p.id, p]))
  const otherPlaces = places.filter((p) => !form.placeIds.includes(p.id))
  const firstPlace = placeById.get(form.placeIds[0])?.name

  async function submit(event) {
    event.preventDefault()
    if (!form.name.trim() || saving) return
    setSaving(true)
    setError(null)
    try {
      await onSave({
        kind: form.kind,
        name: form.name.trim(),
        price: form.price.trim(),
        notes: form.notes,
        // Places deleted since keep no ghost ids.
        place_ids: form.placeIds.filter((id) => placeById.has(id)),
      })
      onClose()
    } catch (err) {
      setError(/culture_entries/.test(err.message) ? 'Run the latest supabase/schema.sql first (it adds Local flavor).' : err.message)
      setSaving(false)
    }
  }

  const title = entry ? `Edit ${entry.name}` : firstPlace && placeId ? `Add to ${firstPlace}’s Local flavor` : 'Add to Local flavor'

  return (
    <Modal onClose={onClose} label={title}>
      <form className="culture-form" onSubmit={submit}>
        <h3 className="culture-form__title">{title}</h3>
        <fieldset className="culture-form__kinds">
          <legend>Type</legend>
          {CULTURE_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              className={`culture-chip${form.kind === kind ? ' culture-chip--on' : ''}`}
              aria-pressed={form.kind === kind}
              title={tagText('culture', kind)}
              onClick={() => setForm({ ...form, kind })}
            >
              {kind}
            </button>
          ))}
        </fieldset>
        <div className="culture-form__grid">
          <div className="field">
            <label htmlFor="culture-name">Name</label>
            <input
              id="culture-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={form.kind === 'Slang' || form.kind === 'Saying' ? '“Gutter-gold”' : 'Fishcake Pie'}
              required
              autoFocus={!entry}
            />
          </div>
          <div className="field">
            <label htmlFor="culture-price">Price (optional)</label>
            <input
              id="culture-price"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              placeholder="2 cp a bowl"
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="culture-place">Found in</label>
          <div className="culture-form__places">
            {form.placeIds.map((id) => (
              <span key={id} className="culture-form__place">
                {placeById.get(id)?.name || 'A deleted place'}
                <button
                  type="button"
                  aria-label={`Remove ${placeById.get(id)?.name || 'place'}`}
                  onClick={() => setForm({ ...form, placeIds: form.placeIds.filter((p) => p !== id) })}
                >
                  ×
                </button>
              </span>
            ))}
            {otherPlaces.length > 0 && (
              <select
                id="culture-place"
                value=""
                onChange={(e) => e.target.value && setForm({ ...form, placeIds: [...form.placeIds, e.target.value] })}
              >
                <option value="">{form.placeIds.length ? '+ another place…' : '+ add a place…'}</option>
                {otherPlaces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            {places.length === 0 && <span className="culture-form__hint">No places yet — add one under Places.</span>}
          </div>
        </div>
        <div className="field">
          <label htmlFor="culture-notes">Description</label>
          <RichTextEditor
            id="culture-notes"
            value={form.notes}
            onChange={(html) => setForm((prev) => ({ ...prev, notes: html }))}
            ariaLabel="Description"
            placeholder="Dockside staple, served in a bread bowl…"
          />
        </div>
        {error && <p className="empty-state empty-state--error">{error}</p>}
        <div className="culture-form__actions">
          {entry && onDelete && (
            <button type="button" className="btn btn--danger form-delete" onClick={onDelete}>
              Delete
            </button>
          )}
          <button type="button" className="btn btn--text" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Saving…' : entry ? 'Save Changes' : 'Add'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export default CultureForm
