import React from 'react';
import { reportClientError } from '../lib/errorReporting';
import { HOPE_THEORY_BRAND, HtlMonogram } from './BrandMark';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Verba ErrorBoundary caught:', error);
    reportClientError(error, 'ErrorBoundary');
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#EFECE6] dark:bg-[#0B0B0A] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="dark:hidden inline-flex">
                <HtlMonogram size={24} variant="dark" />
              </span>
              <span className="hidden dark:inline-flex">
                <HtlMonogram size={24} variant="light" />
              </span>
              <span className="font-display text-sm font-semibold text-[#111110] dark:text-[#F3F2EE]">
                {HOPE_THEORY_BRAND.productName} · {HOPE_THEORY_BRAND.companyName}
              </span>
            </div>
            <h1 className="font-display text-xl font-semibold text-[#111110] dark:text-[#F3F2EE]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#595751] dark:text-[#A3A19A] leading-relaxed break-words">
              Verba encountered an unexpected issue. Reload the application to retry; your settings
              and downloaded offline packs will remain available.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold uppercase tracking-[0.06em] bg-[#111110] dark:bg-[#F3F2EE] text-[#FAFAF7] dark:text-[#111110] rounded-[2px] hover:bg-[#262624] dark:hover:bg-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9381E]"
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
