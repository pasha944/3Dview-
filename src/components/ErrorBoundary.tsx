import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen w-full items-center justify-center bg-[#0d2a25] p-6 text-[#f3efe5]">
          <div className="max-w-md space-y-4 rounded-sm border border-[#f3efe5]/18 bg-[#123c36] p-8 text-center">
            <p className="text-xs font-medium tracking-[0.2em] text-[#c5a15b]">
              Notice
            </p>
            <h1 className="font-display text-2xl font-bold">
              Something interrupted the view
            </h1>
            <p className="text-sm text-[#c8bba7]">
              Please reload the page to return to the resort experience.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-tactile rounded-sm bg-[#f3efe5] px-5 py-2.5 text-sm font-semibold text-[#123c36] hover:bg-[#c5a15b]"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
