import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message;
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        readable = `${parsed.error} (${parsed.operationType || 'operation'} at ${parsed.path || 'database'})`;
      }
    } catch {
      // Keep original message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('Application boundary caught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F9F9F7] text-[#141413] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E4E2DC] p-8 rounded-lg">
            <p className="text-xs uppercase tracking-widest text-[#6B6964] mb-2">
              Service Interruption
            </p>
            <h1 className="font-serif text-2xl font-semibold text-[#141413] mb-3">
              We paused to protect your session
            </h1>
            <p className="text-sm text-[#575550] leading-relaxed mb-6">
              {this.state.message || 'An unexpected connection or permission issue occurred.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#E4000F] text-white text-sm font-medium rounded-md hover:bg-[#BE000C] transition-colors cursor-pointer"
            >
              Reload Bookshop
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
