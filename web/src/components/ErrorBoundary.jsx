import { Component } from 'react';
import { Logo } from './brand/Logo.jsx';
import { Button } from './ui/index.js';

/** Shows a way out instead of a blank page when a screen crashes or its code fails to load. */
export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  // Leaving the broken page clears the error.
  componentDidUpdate(prev) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center px-5">
        <div className="panel max-w-md p-10 text-center" role="alert">
          <div className="flex justify-center"><Logo /></div>
          <h1 className="mt-8 text-2xl font-semibold">This page could not be shown</h1>
          <p className="mt-2 text-[14.5px] text-fg-muted">Reload to try again. Your credentials are still stored, encrypted, in this browser.</p>
          <div className="mt-7 flex justify-center gap-2">
            <Button onClick={() => window.location.reload()}>Reload</Button>
            {/* A full page load, so a broken script is fetched again. */}
            <Button href="/" variant="secondary">Go home</Button>
          </div>
        </div>
      </div>
    );
  }
}
