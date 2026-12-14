import { Component, type ErrorInfo, type ReactNode } from 'react';
import { getStoredUiLanguage, translate } from '../i18n/core';
import { LOCAL_STORAGE_KEY } from '../utils/storage';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const lang = getStoredUiLanguage();
    return {
      hasError: true,
      errorMessage: error?.message || translate(lang, 'error.unknownRender'),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[WSCardMaker] Uncaught UI error:', error, info.componentStack);
  }

  private handleExportLocalBackup = () => {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return;
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ws-studio-recovery-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      // Ignore storage access errors
    }
  };

  private handleResetAndReload = async () => {
    this.handleExportLocalBackup();
    // Give the browser a brief moment to initiate the local JSON backup download before clearing & reloading
    await new Promise<void>((resolve) => window.setTimeout(resolve, 250));
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {
      // Ignore
    }
    try {
      await fetch('/api/state/reset', { method: 'POST' });
    } catch {
      // Offline / pure web mode fallback
    }
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const lang = getStoredUiLanguage();

    return (
      <div className="min-h-screen w-screen flex items-center justify-center p-6 bg-[var(--sp-stage-bg)] text-[var(--sp-text-primary)]">
        <div
          className="max-w-md w-full rounded-[14px] border border-[var(--sp-border-strong)] p-6 space-y-4"
          style={{
            backgroundColor: 'var(--sp-popover-bg)',
            boxShadow: 'var(--sp-popover-shadow)',
          }}
        >
          <div className="space-y-1">
            <h1 className="text-[15px] font-semibold">{translate(lang, 'error.title')}</h1>
            <p className="text-[12.5px] text-[var(--sp-text-secondary)] leading-relaxed">
              {translate(lang, 'error.desc')}
            </p>
          </div>
          <pre className="text-[11px] font-mono p-3 rounded-[8px] bg-[var(--sp-surface-subtle)] border border-[var(--sp-border)] overflow-x-auto whitespace-pre-wrap break-all">
            {this.state.errorMessage}
          </pre>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="sp-btn-primary h-[32px] px-4 text-[12px]"
            >
              {translate(lang, 'error.reload')}
            </button>
            <button
              type="button"
              onClick={this.handleExportLocalBackup}
              className="sp-btn h-[32px] px-3.5 text-[12px]"
            >
              {translate(lang, 'error.exportBackup')}
            </button>
            <button
              type="button"
              onClick={() => void this.handleResetAndReload()}
              className="sp-btn h-[32px] px-3.5 text-[12px] text-[var(--sp-danger)]"
            >
              {translate(lang, 'error.backupAndReset')}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
