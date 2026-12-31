import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('RetailFlow BD ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && parsed.error && parsed.operationType) {
          friendly = `Database operation (${parsed.operationType}) denied or failed at ${parsed.path || 'unknown path'}: ${parsed.error}`;
        }
      } catch {
        // Keep plain message
      }
      return (
        <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-[#111315] p-6">
          <div className="max-w-lg w-full border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] rounded-xl p-6 space-y-4">
            <h1 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
              Something went wrong
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 break-words">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#FF7A1A] hover:bg-[#E5680D] text-white transition-colors"
            >
              Reload workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
