import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] p-6">
          <div className="max-w-lg w-full bg-white border border-[#E2E8E5] rounded-xl p-8 space-y-4">
            <h2 className="text-xl font-semibold text-[#334B67]">Something interrupted this view</h2>
            <p className="text-sm text-[#343B43]/80">
              An unexpected error occurred while rendering this section. You can reload the workspace safely.
            </p>
            <p className="text-xs font-mono-num text-[#343B43]/60 break-all">{this.state.errorMessage}</p>
            <button
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="px-4 py-2 bg-[#334B67] text-white text-sm font-medium rounded-lg hover:bg-[#293D54] transition-colors"
            >
              Return to Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
