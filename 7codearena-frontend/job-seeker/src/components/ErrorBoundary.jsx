import React from 'react'
import { BrandLockup } from './BrandMark.jsx'

/**
 * App-level ErrorBoundary catching unexpected render errors cleanly without exposing stack traces.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, errorMessage: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message && typeof error.message === 'string' && error.message.length < 180
        ? error.message
        : 'An unexpected display error occurred.'
    }
  }

  componentDidCatch(error) {
    console.warn('UI boundary caught error:', error?.message || 'Render error')
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          style={{
            maxWidth: 520,
            margin: '64px auto',
            padding: 28,
            background: '#FFFFFF',
            border: '1px solid #EAEEF2',
            borderRadius: 16,
            textAlign: 'center',
            boxShadow: '0 8px 24px rgba(16, 24, 40, 0.08)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <BrandLockup size={36} subtitle="Career Platform" center />
          </div>
          <span className="rc-badge bad" style={{ marginBottom: 12 }}>Something went wrong</span>
          <h1 style={{ margin: '0 0 8px', fontSize: 20, color: '#101828' }}>Unable to render this view</h1>
          <p className="muted" style={{ margin: '0 0 18px', fontSize: 13.5, lineHeight: 1.55 }}>
            {this.state.errorMessage}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="rc-btn primary"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' })
                window.location.href = '/'
              }}
            >
              Return to Dashboard
            </button>
            <button
              type="button"
              className="rc-btn"
              onClick={() => window.location.reload()}
            >
              Reload Page
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
