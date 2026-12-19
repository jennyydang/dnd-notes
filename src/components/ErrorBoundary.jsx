import { Component } from 'react'
import './ErrorBoundary.scss'

// Catches a crash in the part of the page it wraps and shows what went
// wrong, with a way out, instead of leaving the whole page blank.
// `onClose` (inside a dialog) offers Close; otherwise Reload.
class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Something went wrong:', error, info?.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const { onClose } = this.props
    return (
      <div className="error-boundary" role="alert">
        <h2 className="error-boundary__title">Something went wrong</h2>
        <p className="error-boundary__text">
          This part of the page hit an error. Reloading usually fixes it; if it keeps happening, send this
          message along:
        </p>
        <pre className="error-boundary__message">{String(error?.message || error)}</pre>
        <div className="error-boundary__actions">
          {onClose && (
            <button type="button" className="btn btn--text" onClick={onClose}>
              Close
            </button>
          )}
          <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </div>
    )
  }
}

export default ErrorBoundary
