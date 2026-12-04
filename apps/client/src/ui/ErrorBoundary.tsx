import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { resetSave, takeSaveNotice } from '../progress';

/** Top-level catch-all: a crash shows a way out instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Peering War crashed', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash" role="alert">
        <div className="crash-card">
          <h1>Something broke</h1>
          <p>The game hit an error it couldn't recover from. Reloading usually fixes it.</p>
          <p className="crash-detail">{this.state.error.message}</p>
          <div className="crash-actions">
            <button className="btn primary" onClick={() => location.reload()}>Reload</button>
            <button
              className="btn secondary"
              onClick={() => {
                resetSave();
                location.reload();
              }}
            >
              Reset save (keeps a backup)
            </button>
          </div>
        </div>
      </div>
    );
  }
}

/** One-time banner when loadProfile had to set aside an unreadable save. */
export function SaveNotice() {
  const [show, setShow] = useState(takeSaveNotice);
  if (!show) return null;
  return (
    <div className="save-notice" role="status">
      <span>Your save couldn't be read. A backup was kept.</span>
      <button className="btn tool" onClick={() => setShow(false)}>Dismiss</button>
    </div>
  );
}
