import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react';

function isChunkLoadError(error: Error | null): boolean {
  return /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i
    .test(String(error?.message || ''));
}

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error caught by ErrorBoundary:', error, errorInfo);
    if (isChunkLoadError(error) && navigator.onLine && navigator.userActivation?.hasBeenActive === false) {
      try {
        const guard = 'hoc_chunk_reloaded';
        if (!sessionStorage.getItem(guard)) {
          sessionStorage.setItem(guard, 'true');
          window.location.reload();
          return;
        }
      } catch {
        // Fall through to a user-controlled reload when browser storage is unavailable.
      }
    }
    const msg = String(error?.message || '');
    if (msg.includes('removeChild') || msg.includes('insertBefore') || msg.includes('not a child') || msg.includes('हटाया जाने वाला नोड')) {
      const hasAutoReloaded = sessionStorage.getItem('hoc_dom_error_reloaded');
      if (!hasAutoReloaded) {
        sessionStorage.setItem('hoc_dom_error_reloaded', 'true');
        setTimeout(() => {
          window.location.reload();
        }, 150);
        return;
      }
    }
    this.setState({ error, errorInfo });
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetDataAndReload = () => {
    if (window.confirm('Reset local app session data and reload? This can clear corrupted state.')) {
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch (e) {
        console.error('Failed to clear storage:', e);
      }
      window.location.href = '/';
      window.location.reload();
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen flex flex-col items-center justify-center p-4"
          data-theme-surface-level="1"
          style={{
            backgroundColor: 'var(--theme-surface-1, #0f172a)',
            color: 'var(--theme-surface-text-1, #ffffff)'
          }}
        >
          <div
            className="max-w-md w-full rounded-3xl border p-6 sm:p-8 shadow-2xl space-y-6 text-center"
            data-theme-surface-level="2"
            style={{
              backgroundColor: 'var(--theme-surface-2, #0f172a)',
              color: 'var(--theme-surface-text-2, #ffffff)',
              borderColor: 'var(--theme-surface-border-2, #334155)'
            }}
          >
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-500 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl font-black tracking-tight text-white">
                Application Recovered
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                {isChunkLoadError(this.state.error)
                  ? 'This page could not finish loading. Reload when you are ready. Unsaved changes can be lost.'
                  : 'A temporary component error occurred. Click below to reload or reset session state.'}
              </p>
            </div>

            {this.state.error && (
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-left overflow-x-auto max-h-32 text-[11px] font-mono text-red-400">
                {this.state.error.toString()}
              </div>
            )}

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full py-3 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs tracking-wide rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reload Application</span>
              </button>

              <button
                type="button"
                onClick={this.handleResetDataAndReload}
                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs tracking-wide rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer border border-slate-700"
              >
                <Trash2 className="w-3.5 h-3.5 text-slate-400" />
                <span>Reset Local Cache & Reload</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
