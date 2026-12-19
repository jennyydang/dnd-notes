import { describe, expect, it } from 'vitest'
import { newerScript } from './appUpdate.js'

const page = (name) => `<!doctype html><head><script type="module" crossorigin src="/assets/${name}"></script></head>`

describe('newerScript', () => {
  it('spots a newer release', () => {
    expect(newerScript(page('index-NEW.js'), '/assets/index-OLD.js')).toBe('/assets/index-NEW.js')
  })
  it('is quiet when the page is current or unreadable', () => {
    expect(newerScript(page('index-OLD.js'), '/assets/index-OLD.js')).toBeNull()
    expect(newerScript('<html>offline</html>', '/assets/index-OLD.js')).toBeNull()
    expect(newerScript(page('index-NEW.js'), undefined)).toBeNull()
  })
})
