import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { startOfflineSync } from './lib/offline.js'
import { watchForUpdates } from './lib/appUpdate.js'
import { getRecorderState } from './lib/sessionRecorder.js'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

startOfflineSync()

// Only in production builds: in dev a service worker would serve stale
// modules over Vite's hot reload.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

// A tab left open for days still runs the code it loaded: reload into
// the latest release when it's safe to (see appUpdate.js).
if (import.meta.env.PROD) watchForUpdates({ isBusy: () => getRecorderState().status !== 'idle' })
