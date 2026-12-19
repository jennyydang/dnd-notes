import { useContext, useEffect, useRef, useState } from 'react'
import { useSupabaseTable } from '../hooks/useSupabaseTable.js'
import { getPublicUrl, removeImage, uploadImage } from '../lib/storage.js'
import WorldMapViewer from './WorldMapViewer.jsx'
import PlacesSection from './PlacesSection.jsx'
import CultureView from './CultureView.jsx'
import Icon from './Icon.jsx'
import './MapsTab.scss'
import { confirmDelete } from '../lib/confirm.js'
import { onMapFocus, takeMapFocus } from '../lib/mapFocus.js'
import { CampaignDataContext } from '../hooks/useCampaignData.js'

const BUCKET = 'maps'

// Maps | Places | All culture — remembered on this device.
const VIEW_KEY = 'dnd-notes-maps-view'
const VIEWS = [
  ['maps', 'map', 'Maps'],
  ['places', 'pin', 'Places'],
  ['culture', 'utensils', 'All culture'],
]
function readView() {
  try {
    const stored = localStorage.getItem(VIEW_KEY)
    return VIEWS.some(([id]) => id === stored) ? stored : 'maps'
  } catch {
    return 'maps'
  }
}

const fromRow = (r) => ({
  id: r.id,
  imagePath: r.image_path,
  caption: r.caption,
  src: getPublicUrl(BUCKET, r.image_path),
  isWorldMap: r.is_world_map,
  pinX: r.pin_x,
  pinY: r.pin_y,
  sourceMarkerId: r.source_marker_id,
})

function MapsTab({ campaignId }) {
  const { items: maps, loading, error, addItem, updateItem, removeItem } =
    useSupabaseTable('maps', { fromRow, filters: { campaign_id: campaignId } })
  const [lightboxMap, setLightboxMap] = useState(null)
  const [activeWorldMapId, setActiveWorldMapId] = useState(null)
  const [uploadError, setUploadError] = useState(null)
  // Rename (from the open map): { id, value } while editing its name.
  const [renaming, setRenaming] = useState(null)
  const [renameError, setRenameError] = useState(null)
  const fileInputRef = useRef(null)
  const activeWorldMap = maps.find((m) => m.id === activeWorldMapId) || null
  // "Show on map" from a card: { mapId, markerId } until the maps load.
  const campaignData = useContext(CampaignDataContext)
  const [focus, setFocus] = useState(() => takeMapFocus())
  const [focusMarkerId, setFocusMarkerId] = useState(null)
  const [view, setViewState] = useState(() => (focus ? 'maps' : readView()))
  const [placeId, setPlaceId] = useState(null)
  function setView(next) {
    setViewState(next)
    try {
      localStorage.setItem(VIEW_KEY, next)
    } catch {
      // not remembered
    }
  }
  function openPlace(id) {
    setPlaceId(id)
    setView('places')
  }
  useEffect(() => onMapFocus(() => setFocus(takeMapFocus())), [])
  useEffect(() => {
    if (focus) setViewState('maps')
  }, [focus])
  useEffect(() => {
    if (!focus || loading) return
    // A pin on a zoom area's map: climb to the top-level map and fly to
    // the zoom area that leads there instead.
    const markersById = new Map((campaignData?.mapMarkers || []).map((m) => [m.id, m]))
    let mapRow = maps.find((m) => m.id === focus.mapId)
    let markerId = focus.markerId
    for (let guard = 0; mapRow?.sourceMarkerId && guard < 10; guard += 1) {
      const doorway = markersById.get(mapRow.sourceMarkerId)
      if (!doorway) break
      markerId = doorway.id
      mapRow = maps.find((m) => m.id === doorway.map_id)
    }
    setFocus(null)
    if (!mapRow) return
    setActiveWorldMapId(mapRow.id)
    setFocusMarkerId(markerId)
  }, [focus, loading, maps, campaignData?.mapMarkers])
  // Zoom-area maps (nested under a 'zoom' marker on another map) aren't
  // top-level campaign maps — they're only reachable by clicking that
  // marker, not from this flat grid.
  const topLevelMaps = maps.filter((m) => !m.sourceMarkerId)

  async function handleFilesSelected(event) {
    const files = Array.from(event.target.files || [])
    if (files.length === 0) return
    event.target.value = ''
    setUploadError(null)

    try {
      for (const file of files) {
        const imagePath = await uploadImage(BUCKET, file)
        await addItem({
          image_path: imagePath,
          caption: file.name.replace(/\.[^/.]+$/, ''),
        })
      }
    } catch (err) {
      setUploadError(err.message)
    }
  }

  function closeLightbox() {
    setLightboxMap(null)
    setRenaming(null)
  }

  function startRename(map) {
    setRenameError(null)
    setRenaming({ id: map.id, value: map.caption || '' })
  }

  async function renameMap(id, caption) {
    await updateItem(id, { caption: caption.trim() })
  }

  async function saveRename(event) {
    event.preventDefault()
    const map = maps.find((m) => m.id === renaming.id)
    if (!map) return setRenaming(null)
    if (renaming.value.trim() === (map.caption || '')) return setRenaming(null)
    try {
      await renameMap(map.id, renaming.value)
      setRenaming(null)
    } catch (err) {
      setRenameError(err.message)
    }
  }

  async function removeMap(map) {
    if (!confirmDelete(`the map “${map.caption || 'Untitled'}”`)) return
    await removeItem(map.id)
    await removeImage(BUCKET, map.imagePath)
    setLightboxMap((current) => (current?.id === map.id ? null : current))
    setActiveWorldMapId((current) => (current === map.id ? null : current))
  }

  function openMap(map) {
    if (map.isWorldMap) {
      setActiveWorldMapId(map.id)
    } else {
      setLightboxMap(map)
    }
  }

  // Any number of maps can be interactive (pins, markers, zoom areas).
  async function setWorldMap(map) {
    await updateItem(map.id, { is_world_map: true })
  }

  async function unsetWorldMap(map) {
    await updateItem(map.id, { is_world_map: false })
    setActiveWorldMapId((current) => (current === map.id ? null : current))
  }

  return (
    <section className="maps-tab">
      <div className="view-toggle maps-tab__switch" role="group" aria-label="Maps and places view">
        {VIEWS.map(([id, icon, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            className={`view-toggle__btn${view === id ? ' view-toggle__btn--active' : ''}`}
            onClick={() => setView(id)}
          >
            <Icon name={icon} /> <span className="view-toggle__label">{label}</span>
          </button>
        ))}
      </div>

      {view === 'places' && <PlacesSection campaignId={campaignId} placeId={placeId} onSelectPlace={setPlaceId} />}
      {view === 'culture' && <CultureView campaignId={campaignId} onOpenPlace={openPlace} />}

      {view === 'maps' && (
        <>
          <div className="maps-tab__toolbar">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => fileInputRef.current?.click()}
            >
              + Add Map Image
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={handleFilesSelected}
            />
          </div>

          {uploadError && <p className="empty-state empty-state--error">{uploadError}</p>}
          {loading && <p className="empty-state">Loading…</p>}
          {error && <p className="empty-state empty-state--error">{error}</p>}

          {!loading && !error && topLevelMaps.length === 0 && (
            <p className="empty-state">
              No maps yet. Add images your DM has shared to keep track of where
              your party has been.
            </p>
          )}

          {!loading && !error && topLevelMaps.length > 0 && (
            <div className="maps-tab__grid">
              {topLevelMaps.map((map) => (
                <figure className="map-card" key={map.id}>
                  <button
                    type="button"
                    className="map-card__image-btn"
                    onClick={() => openMap(map)}
                  >
                    <img src={map.src} alt={map.caption || 'Campaign map'} />
                  </button>
                  {map.isWorldMap && <span className="map-card__world-badge">Interactive</span>}
                  <div className="map-card__name-row">
                    <span className={`map-card__name${map.caption ? '' : ' map-card__name--empty'}`}>
                      {map.caption || 'Untitled map'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="map-card__world-toggle btn btn--text"
                    onClick={() => (map.isWorldMap ? unsetWorldMap(map) : setWorldMap(map))}
                  >
                    {map.isWorldMap ? 'Unset Interactive Map' : 'Set as Interactive Map'}
                  </button>
                  <button
                    type="button"
                    className="map-card__remove"
                    onClick={() => removeMap(map)}
                    aria-label={`Remove ${map.caption || 'map'}`}
                  >
                    &times;
                  </button>
                </figure>
              ))}
            </div>
          )}

        </>
      )}

      {lightboxMap && (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          onClick={() => closeLightbox()}
        >
          <img src={lightboxMap.src} alt={lightboxMap.caption} />
          {/* Rename lives here, on the open map (not on its card). */}
          {(() => {
            const current = maps.find((m) => m.id === lightboxMap.id) || lightboxMap
            return renaming?.id === current.id ? (
              <form className="lightbox__rename" onSubmit={saveRename} onClick={(e) => e.stopPropagation()}>
                <input
                  type="text"
                  value={renaming.value}
                  onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                  onKeyDown={(e) => e.key === 'Escape' && setRenaming(null)}
                  placeholder="Map name"
                  aria-label="Map name"
                  autoFocus
                />
                <button type="button" className="btn btn--text" onClick={() => setRenaming(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn--primary">
                  Save
                </button>
                {renameError && <p className="field-error">{renameError}</p>}
              </form>
            ) : (
              <div className="lightbox__caption-row" onClick={(e) => e.stopPropagation()}>
                <p className="lightbox__caption">{current.caption || 'Untitled map'}</p>
                <button type="button" className="btn btn--text" onClick={() => startRename(current)}>
                  <Icon name="edit" /> Rename Map
                </button>
              </div>
            )
          })()}
          <button
            type="button"
            className="lightbox__close"
            onClick={() => closeLightbox()}
            aria-label="Close"
          >
            &times;
          </button>
        </div>
      )}

      {activeWorldMap && (
        <WorldMapViewer
          map={activeWorldMap}
          campaignId={campaignId}
          focusMarkerId={focusMarkerId}
          onClose={() => {
            setActiveWorldMapId(null)
            setFocusMarkerId(null)
          }}
          onRenameMap={(caption) => renameMap(activeWorldMap.id, caption)}
        />
      )}
    </section>
  )
}

export default MapsTab
