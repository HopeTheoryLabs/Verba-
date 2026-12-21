import React from 'react';
import { HOPE_THEORY_BRAND, HtlMonogram } from './BrandMark';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Verba ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f7f8fa] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-2.5">
              <HtlMonogram size={24} variant="dark" />
              <span className="font-display text-sm font-bold text-[#0b1220]">
                {HOPE_THEORY_BRAND.productName} · {HOPE_THEORY_BRAND.companyName}
              </span>
            </div>
            <h1 className="font-display text-xl font-bold text-[#0b1220]">
              Something interrupted the session
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.reload();
              }}
              className="px-4 py-2.5 text-sm font-semibold bg-[#0b1220] text-white rounded-xl hover:bg-[#1c2a42] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
            >
              Reload Verba
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
