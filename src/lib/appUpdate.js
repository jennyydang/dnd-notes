// Picks up a new release in a tab that has stayed open (Safari on an
// iPad keeps a tab, or a home-screen app, alive for days, still running
// the code it first loaded — fixes deployed since never reach it).
//
// When the page comes back into view, and every half hour, the live
// index.html is fetched and its main script compared with the one this
// page is running. If they differ the page reloads — straight away when
// nothing would be lost (no dialog open, no recording), otherwise the next
// time the page comes back into view with nothing open.

const CHECK_EVERY = 30 * 60 * 1000
const SCRIPT = /<script[^>]+src="(\/assets\/index-[^"]+\.js)"/

const runningScript = () =>
  [...document.querySelectorAll('script[type="module"][src]')]
    .map((el) => new URL(el.src, location.href).pathname)
    .find((path) => /^\/assets\/index-.+\.js$/.test(path))

export function newerScript(html, current) {
  const live = SCRIPT.exec(html)?.[1]
  return live && current && live !== current ? live : null
}

let outdated = false

async function check() {
  if (outdated) return true
  const current = runningScript()
  if (!current || !navigator.onLine) return false
  try {
    const res = await fetch('/index.html', { cache: 'no-store' })
    if (!res.ok) return false
    outdated = Boolean(newerScript(await res.text(), current))
  } catch {
    // Offline or blocked: try again later.
  }
  return outdated
}

// Safe to reload: nothing typed into a dialog, no recording running.
function idle(isBusy) {
  return !document.querySelector('[role="dialog"]') && !isBusy?.()
}

export function watchForUpdates({ isBusy } = {}) {
  async function maybeReload() {
    if ((await check()) && document.visibilityState === 'visible' && idle(isBusy)) location.reload()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') maybeReload()
  })
  window.addEventListener('pageshow', (event) => event.persisted && maybeReload())
  setInterval(() => check(), CHECK_EVERY)
}
