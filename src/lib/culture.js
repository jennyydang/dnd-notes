import { TAG_GROUPS, matchKind } from './tags.js'
import { indexLetter } from './wiki.js'

// A place's Local flavor: the foods, slang, customs and goods the party
// comes across, each found in one or more places (Maps & Places).

export const CULTURE_KINDS = TAG_GROUPS.culture.kinds

// How a place page groups its entries, and the filters on All culture.
export const CULTURE_SECTIONS = [
  { id: 'food', label: 'Food & drink', icon: 'utensils', kinds: ['Food', 'Drink'] },
  { id: 'slang', label: 'Slang & sayings', icon: 'quote', kinds: ['Slang', 'Saying'] },
  { id: 'customs', label: 'Customs & festivals', icon: 'party', kinds: ['Custom', 'Festival'] },
  { id: 'goods', label: 'Crafts & goods', icon: 'bag', kinds: ['Goods'] },
  { id: 'other', label: 'Other', icon: 'star', kinds: ['Other'] },
]

export const cultureFromRow = (r) => ({
  id: r.id,
  name: r.name || '',
  kind: matchKind('culture', r.kind) || 'Other',
  price: r.price || '',
  notes: r.notes || '',
  placeIds: Array.isArray(r.place_ids) ? r.place_ids : [],
  createdAt: r.created_at,
})

export const sectionOf = (kind) =>
  CULTURE_SECTIONS.find((s) => s.kinds.includes(kind)) || CULTURE_SECTIONS[CULTURE_SECTIONS.length - 1]

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })

export const entriesForPlace = (entries, placeId) => entries.filter((e) => e.placeIds.includes(placeId))

// [{ ...section, entries }] for the sections that have any, A–Z inside.
export function flavorSections(entries) {
  return CULTURE_SECTIONS.map((section) => ({
    ...section,
    entries: entries.filter((e) => sectionOf(e.kind).id === section.id).sort(byName),
  })).filter((s) => s.entries.length > 0)
}

// placeId → how many entries are found there.
export function countByPlace(entries) {
  const counts = new Map()
  for (const e of entries) for (const id of e.placeIds) counts.set(id, (counts.get(id) || 0) + 1)
  return counts
}

const fold = (s) => (s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

// Section filter ('all' or a section id) and a search over name, notes,
// kind and the names of the places it's found in.
export function filterCulture(entries, { section = 'all', query = '', placeName = () => '' } = {}) {
  const needle = fold(query.trim())
  return entries.filter((e) => {
    if (section !== 'all' && sectionOf(e.kind).id !== section) return false
    if (!needle) return true
    const haystack = [e.name, e.kind, e.price, e.notes.replace(/<[^>]+>/g, ' '), ...e.placeIds.map(placeName)]
    return haystack.some((text) => fold(text).includes(needle))
  })
}

// Headed groups for the All culture list: [{ heading, entries }].
//   'az'     — by first letter
//   'place'  — under each place it's found in (so it can appear twice);
//              entries with no place go last under "No place yet"
//   'newest' — one group, newest first
export function groupCulture(entries, sort = 'az', placeName = () => '') {
  if (sort === 'newest') {
    const sorted = [...entries].sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0))
    return sorted.length ? [{ heading: 'Newest first', entries: sorted }] : []
  }
  const groups = new Map()
  const add = (heading, e) => {
    if (!groups.has(heading)) groups.set(heading, [])
    groups.get(heading).push(e)
  }
  for (const e of entries) {
    if (sort === 'place') {
      const names = e.placeIds.map(placeName).filter(Boolean)
      if (names.length === 0) add('No place yet', e)
      for (const name of new Set(names)) add(name, e)
    } else {
      add(indexLetter(fold(e.name)), e)
    }
  }
  const last = sort === 'place' ? 'No place yet' : '#'
  return [...groups.entries()]
    .sort(([a], [b]) => (a === last) - (b === last) || a.localeCompare(b, undefined, { sensitivity: 'base' }))
    .map(([heading, list]) => ({ heading, entries: list.sort(byName) }))
}
