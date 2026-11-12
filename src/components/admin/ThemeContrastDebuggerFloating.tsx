import React, { useState, useEffect } from 'react';
import { AlertTriangle, Eye, EyeOff, CheckCircle2, ChevronRight, X, RefreshCw } from 'lucide-react';
import {
  scanDomForContrastIssues,
  setVisualContrastHighlighter,
  isVisualHighlighterActive,
  ContrastDiagnosticIssue
} from '../../utils/themeContrastDebugger';

interface ThemeContrastDebuggerFloatingProps {
  onOpenDiagnostics?: () => void;
}

export const ThemeContrastDebuggerFloating: React.FC<ThemeContrastDebuggerFloatingProps> = ({
  onOpenDiagnostics
}) => {
  const [isActive, setIsActive] = useState(isVisualHighlighterActive());
  const [issues, setIssues] = useState<ContrastDiagnosticIssue[]>([]);
  const [isExpanded, setIsExpanded] = useState(false);
  const [selectedIssue, setSelectedIssue] = useState<ContrastDiagnosticIssue | null>(null);

  const runScan = () => {
    const detected = setVisualContrastHighlighter(true);
    setIsActive(true);
    setIssues(detected);
  };

  const toggleHighlighter = () => {
    const nextState = !isActive;
    const detected = setVisualContrastHighlighter(nextState);
    setIsActive(nextState);
    setIssues(detected);
  };

  useEffect(() => {
    const handleDebuggerChange = (e: any) => {
      setIsActive(e.detail?.active || false);
      if (e.detail?.issues) {
        setIssues(e.detail.issues);
      }
    };

    window.addEventListener('hoc-contrast-debugger-change', handleDebuggerChange);
    return () => window.removeEventListener('hoc-contrast-debugger-change', handleDebuggerChange);
  }, []);

  const criticalCount = issues.filter(i => i.severity === 'identical' || i.severity === 'critical').length;

  return (
    <aside
      aria-label="Theme Contrast Debug Utility"
      className="fixed bottom-4 left-4 z-50 flex flex-col items-start gap-2 font-sans select-none"
    >
      {/* Floating Action Button */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleHighlighter}
          className={`flex items-center gap-2 px-3 py-2 rounded-xl shadow-lg border text-xs font-bold transition-all cursor-pointer ${
            isActive
              ? criticalCount > 0
                ? 'bg-rose-600 border-rose-400 text-white animate-pulse'
                : 'bg-emerald-600 border-emerald-400 text-white'
              : 'bg-slate-900/90 hover:bg-slate-900 text-slate-200 border-slate-700 backdrop-blur-md'
          }`}
          title="Toggle Visual Contrast Debugger (Highlights white-on-white and low contrast elements)"
        >
          {isActive ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4 text-amber-400" />}
          <span>
            {isActive
              ? criticalCount > 0
                ? `🚨 ${criticalCount} Contrast Clashes`
                : 'Contrast Debug Active'
              : 'Debug Contrast'}
          </span>
          {issues.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-black/40 text-[10px] font-mono">
              {issues.length}
            </span>
          )}
        </button>

        {isActive && (
          <>
            <button
              type="button"
              onClick={runScan}
              className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-900 border border-slate-700 text-slate-300 shadow-lg cursor-pointer"
              title="Rescan current DOM elements"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-900 border border-slate-700 text-slate-300 shadow-lg text-xs font-semibold cursor-pointer"
            >
              {isExpanded ? <X className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </>
        )}
      </div>

      {/* Expanded Issues Drawer */}
      {isExpanded && isActive && (
        <div className="w-80 max-h-96 bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl p-3 text-white overflow-hidden flex flex-col gap-2 backdrop-blur-md">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs">
            <span className="font-bold flex items-center gap-1.5 text-amber-400">
              <AlertTriangle className="w-4 h-4" />
              Detected Contrast Issues ({issues.length})
            </span>
            {onOpenDiagnostics && (
              <button
                type="button"
                onClick={() => {
                  setIsExpanded(false);
                  onOpenDiagnostics();
                }}
                className="text-[11px] text-cyan-400 hover:underline cursor-pointer"
              >
                Open Full Matrix
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
            {issues.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                <span>No severe contrast clashes found on the active page!</span>
              </div>
            ) : (
              issues.map((issue, idx) => (
                <div
                  key={idx}
                  onClick={() => {
                    setSelectedIssue(issue);
                    issue.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    issue.element.style.transition = 'all 0.3s ease';
                    issue.element.style.outline = '4px solid #ff0055';
                    setTimeout(() => {
                      if (issue.element) issue.element.style.outline = '';
                    }, 2000);
                  }}
                  className={`p-2 rounded-xl border text-xs cursor-pointer transition-all ${
                    issue.severity === 'identical'
                      ? 'bg-rose-950/40 border-rose-500/80 hover:bg-rose-900/60'
                      : issue.severity === 'critical'
                      ? 'bg-orange-950/40 border-orange-500/80 hover:bg-orange-900/60'
                      : 'bg-slate-900/60 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-slate-400">&lt;{issue.tagName}&gt;</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-bold ${
                        issue.severity === 'identical'
                          ? 'bg-rose-500 text-white animate-pulse'
                          : issue.severity === 'critical'
                          ? 'bg-orange-500 text-black'
                          : 'bg-yellow-500 text-black'
                      }`}
                    >
                      {issue.contrastRatio}:1 {issue.severity === 'identical' ? 'BLIND' : 'POOR'}
                    </span>
                  </div>
                  <div className="truncate font-semibold text-slate-200 mt-1">
                    &quot;{issue.textSnippet}&quot;
                  </div>
                  <div className="flex items-center gap-2 mt-1.5 text-[10px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full inline-block border border-white/20" style={{ backgroundColor: issue.color }} />
                      {issue.color}
                    </span>
                    <span>on</span>
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full inline-block border border-white/20" style={{ backgroundColor: issue.backgroundColor }} />
                      {issue.backgroundColor}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
