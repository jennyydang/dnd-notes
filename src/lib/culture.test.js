import { describe, expect, it } from 'vitest'
import { countByPlace, cultureFromRow, filterCulture, flavorSections, groupCulture, sectionOf } from './culture.js'

const row = (name, kind, place_ids = [], extra = {}) => cultureFromRow({ id: name, name, kind, place_ids, notes: '', ...extra })
const pie = row('Fishcake Pie', 'Food', ['wd'], { created_at: '2026-01-01' })
const zzar = row('Zzar', 'drink', ['wd', 'bg'], { created_at: '2026-03-01' })
const gutter = row('Gutter-gold', 'Slang', ['wd'], { notes: '<p>Fake coins</p>', created_at: '2026-02-01' })
const fest = row('Highharvestide', 'Festival', [], { created_at: '2026-04-01' })
const all = [pie, zzar, gutter, fest]
const names = { wd: 'Waterdeep', bg: 'Baldur’s Gate' }
const placeName = (id) => names[id] || ''

describe('culture', () => {
  it('reads rows, matching the kind to a tag kind', () => {
    expect(zzar.kind).toBe('Drink')
    expect(row('x', 'nonsense').kind).toBe('Other')
    expect(cultureFromRow({ id: 1, name: 'x' }).placeIds).toEqual([])
  })

  it('groups a place’s entries into Local flavor sections', () => {
    const sections = flavorSections([gutter, zzar, pie])
    expect(sections.map((s) => s.id)).toEqual(['food', 'slang'])
    expect(sections[0].entries.map((e) => e.name)).toEqual(['Fishcake Pie', 'Zzar'])
    expect(sectionOf('Festival').id).toBe('customs')
  })

  it('counts entries per place', () => {
    const counts = countByPlace(all)
    expect(counts.get('wd')).toBe(3)
    expect(counts.get('bg')).toBe(1)
  })

  it('filters by section and searches names, notes and places', () => {
    expect(filterCulture(all, { section: 'food' }).map((e) => e.name)).toEqual(['Fishcake Pie', 'Zzar'])
    expect(filterCulture(all, { query: 'fake' }).map((e) => e.name)).toEqual(['Gutter-gold'])
    expect(filterCulture(all, { query: 'baldur', placeName }).map((e) => e.name)).toEqual(['Zzar'])
  })

  it('groups the list A–Z, by place or newest first', () => {
    expect(groupCulture(all, 'az').map((g) => g.heading)).toEqual(['F', 'G', 'H', 'Z'])
    const byPlace = groupCulture(all, 'place', placeName)
    expect(byPlace.map((g) => g.heading)).toEqual(['Baldur’s Gate', 'Waterdeep', 'No place yet'])
    expect(byPlace[1].entries.map((e) => e.name)).toEqual(['Fishcake Pie', 'Gutter-gold', 'Zzar'])
    expect(groupCulture(all, 'newest')[0].entries[0].name).toBe('Highharvestide')
  })
})
