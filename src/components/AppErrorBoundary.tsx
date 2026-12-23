import React from 'react';

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
        ? error
        : 'Unexpected rendering error';
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('[The Nitro Station] Uncaught render error:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-6 py-12 text-ink">
        <div className="w-full max-w-md rounded-2xl border border-rule bg-paper-2 p-8 text-left">
          <h1 className="font-syne text-2xl font-bold tracking-tight text-ink">
            The Nitro Station could not start
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-2">
            Your browser hit an unexpected issue while loading the page. Make sure cookies are
            allowed for this link, then reload.
          </p>
          {this.state.errorMessage && (
            <p className="mt-4 rounded-lg border border-rule bg-paper px-3 py-2 font-mono text-xs text-muted break-words">
              {this.state.errorMessage}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex h-11 items-center justify-center rounded-full bg-accent px-6 text-sm font-semibold text-accent-ink cursor-pointer transition-opacity hover:opacity-90"
            >
              Reload page
            </button>
          </div>
        </div>
      </div>
    );
  }
}
