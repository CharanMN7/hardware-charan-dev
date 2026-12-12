import { Component, type ReactNode } from 'react'

/** Keeps one crashing app from taking the whole desktop down. */
export class AppErrorBoundary extends Component<{ appId: string; children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    console.error(`[os:app:${this.props.appId}]`, error)
  }
  render() {
    if (this.state.error)
      return (
        <div className="os-dialog" role="alertdialog">
          <div className="os-dialog-message">
            <strong>This app quit unexpectedly.</strong>
            <p className="os-hint">{this.state.error.message}</p>
          </div>
          <div className="os-dialog-actions">
            <button className="os-btn" data-variant="primary" onClick={() => this.setState({ error: null })}>
              Reopen
            </button>
          </div>
        </div>
      )
    return this.props.children
  }
}
