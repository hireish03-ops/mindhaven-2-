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
        <div className="min-h-screen flex items-center justify-center bg-[#F8F7FC] p-6">
          <div className="max-w-lg w-full bg-white border border-[#E5E3F1] rounded-2xl p-8 space-y-4 shadow-lg shadow-[#3730A3]/5">
            <h2 className="text-xl font-bold text-[#3730A3]">Something interrupted this view</h2>
            <p className="text-sm text-[#565472]">
              An unexpected error occurred while rendering this section. You can reload the workspace safely.
            </p>
            <p className="text-xs font-mono-num text-[#787596] break-all">{this.state.errorMessage}</p>
            <button
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="px-5 py-2.5 bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white text-sm font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3] shadow-sm transition-all"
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
