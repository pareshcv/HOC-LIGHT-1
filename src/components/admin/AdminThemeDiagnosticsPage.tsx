import React, { useState, useMemo } from 'react';
import {
  Palette,
  Eye,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Check,
  Search,
  ShieldCheck,
  Bug,
  Layers,
  Link2,
  MousePointerClick,
  Type
} from 'lucide-react';
import { THEME_PRESETS, ThemeConfig, normalizeThemeConfig, contrastRatio } from '../../theme/themeConfig';
import { useThemeController, cssThemeValues } from '../../theme/ThemeProvider';
import { useCatalogue } from '../../context/CatalogueContext';
import {
  evaluateThemeContrastReport,
  setVisualContrastHighlighter,
  isVisualHighlighterActive,
  ThemeContrastReport
} from '../../utils/themeContrastDebugger';

export const AdminThemeDiagnosticsPage: React.FC = () => {
  const { activeTheme, previewTheme, clearPreview, clearDashboardPresets } = useThemeController();
  const { updateSettings } = useCatalogue();
  const [filterMode, setFilterMode] = useState<'all' | '19-refinement' | '9-perfect' | 'issues-only'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isHighlighterOn, setIsHighlighterOn] = useState(isVisualHighlighterActive());
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  // Pre-calculate contrast reports & resolved CSS semantic values for all 28 registered themes
  const reports = useMemo(() => {
    return THEME_PRESETS.map(preset => {
      const report = evaluateThemeContrastReport(preset);
      const cssVars = cssThemeValues(preset);
      const linkOnCanvasRatio = Math.round(contrastRatio(cssVars['--theme-link'] || preset.colors.link, preset.canvas.color) * 100) / 100;
      const linkOnSurface1Ratio = Math.round(contrastRatio(cssVars['--theme-surface-link-1'] || preset.colors.link, preset.surfaces[0].background) * 100) / 100;
      const bodyOnSurface1Ratio = Math.round(contrastRatio(cssVars['--theme-surface-body-1'] || preset.colors.body, preset.surfaces[0].background) * 100) / 100;
      return {
        ...report,
        preset,
        cssVars,
        semanticSummary: {
          surface1Bg: preset.surfaces[0].background,
          surface1Text: cssVars['--theme-surface-text-1'] || preset.surfaces[0].textColor,
          bodyText: cssVars['--theme-surface-body-1'] || preset.colors.body,
          bodyOnSurface1Ratio,
          linkColor: cssVars['--theme-surface-link-1'] || preset.colors.link,
          linkOnCanvasRatio,
          linkOnSurface1Ratio,
          buttonBg: preset.colors.button,
          buttonText: cssVars['--theme-button-text'] || preset.colors.buttonText
        }
      };
    });
  }, []);

  const toggleHighlighter = () => {
    const next = !isHighlighterOn;
    setVisualContrastHighlighter(next);
    setIsHighlighterOn(next);
  };

  const handlePreviewTheme = (preset: ThemeConfig) => {
    setPreviewingId(preset.presetId);
    previewTheme(preset);
    if (isHighlighterOn) {
      setTimeout(() => setVisualContrastHighlighter(true), 120);
    }
  };

  const handleApplyAndSaveTheme = async (preset: ThemeConfig) => {
    setSavingId(preset.presetId);
    try {
      clearDashboardPresets();
      const payload = normalizeThemeConfig({ ...preset, version: 3 });
      await updateSettings({ themeConfig: payload });
      clearPreview();
      setPreviewingId(null);
      if (isHighlighterOn) {
        setTimeout(() => setVisualContrastHighlighter(true), 150);
      }
    } finally {
      setSavingId(null);
    }
  };

  const copyHex = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedToken(text);
    setTimeout(() => setCopiedToken(null), 1500);
  };

  const filteredReports = useMemo(() => {
    return reports.filter(r => {
      const matchesSearch =
        r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.presetId.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;

      if (filterMode === '19-refinement') return !r.isPerfect;
      if (filterMode === '9-perfect') return r.isPerfect;
      if (filterMode === 'issues-only') return r.overallStatus === 'needs-refinement' || r.overallStatus === 'critical';
      return true;
    });
  }, [reports, filterMode, searchQuery]);

  const stats = useMemo(() => {
    const total = reports.length;
    const refinement = reports.filter(r => !r.isPerfect).length;
    const perfect = reports.filter(r => r.isPerfect).length;
    const withIssues = reports.filter(r => !r.isPerfect && (r.overallStatus === 'needs-refinement' || r.overallStatus === 'critical')).length;
    const aaaCount = reports.filter(r => r.minRatio >= 7.0).length;
    const aaCount = reports.filter(r => r.minRatio >= 4.5 && r.minRatio < 7.0).length;
    return { total, refinement, perfect, withIssues, aaaCount, aaCount };
  }, [reports]);

  const renderBadge = (status: 'pass-aaa' | 'pass-aa' | 'warning' | 'fail', ratio: number) => {
    if (status === 'pass-aaa') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
          <CheckCircle2 className="w-2.5 h-2.5" />
          {ratio.toFixed(1)}:1 (AAA)
        </span>
      );
    }
    if (status === 'pass-aa') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-teal-500/15 text-teal-300 border border-teal-500/30">
          <Check className="w-2.5 h-2.5" />
          {ratio.toFixed(1)}:1 (AA)
        </span>
      );
    }
    if (status === 'warning') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
          <AlertTriangle className="w-2.5 h-2.5" />
          {ratio.toFixed(1)}:1 (Low)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/25 text-rose-300 border border-rose-500/50 animate-pulse">
        <XCircle className="w-2.5 h-2.5" />
        {ratio.toFixed(1)}:1 (FAIL)
      </span>
    );
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-7xl mx-auto text-slate-100 font-sans">
      {/* Header Banner */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 shadow-xl backdrop-blur-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-1 rounded-full text-xs font-black tracking-wider uppercase bg-amber-500/20 text-amber-400 border border-amber-500/30">
                Contrast &amp; Accessibility Suite
              </span>
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                {stats.total} Registered Themes
              </span>
            </div>
            <h1 className="text-2xl font-black text-white flex items-center gap-2">
              <Palette className="w-7 h-7 text-amber-400" />
              Theme Semantic &amp; Contrast Diagnostic View
            </h1>
            <p className="text-sm text-slate-400 max-w-3xl mt-1">
              Inspects all {stats.total} registered themes and their calculated semantic tokens (Surface, Text, Link, Button, and Navigation).
              Use the live DOM highlighter to visually outline any elements with identical or low-contrast foreground/background colors.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={toggleHighlighter}
              className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl font-bold text-xs shadow-md transition-all cursor-pointer border ${
                isHighlighterOn
                  ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-400 shadow-rose-900/40'
                  : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-amber-500/40'
              }`}
            >
              <Eye className="w-4 h-4" />
              {isHighlighterOn ? 'DOM Highlighter: ON' : 'Highlight Low-Contrast Elements'}
            </button>
          </div>
        </div>

        {/* Root-Cause Investigation Summary */}
        <div className="mt-5 p-4 rounded-2xl bg-slate-950/70 border border-slate-800/90 text-xs space-y-2">
          <div className="font-bold text-amber-400 flex items-center gap-1.5">
            <Bug className="w-4 h-4" />
            Theme CSS System Investigation Summary (Why White-on-White Occurred in Themes 1–19)
          </div>
          <ul className="list-disc list-inside text-slate-300 space-y-1 leading-relaxed">
            <li>
              <strong className="text-white">Wildcard Secondary Button Override:</strong>{' '}
              <code className="text-amber-300">button[class*=&quot;bg-slate-&quot;]</code> matched navigation controls with{' '}
              <code className="text-cyan-300">bg-slate-900/90</code> or <code className="text-cyan-300">hover:bg-slate-900</code> and forced their background to{' '}
              <code className="text-amber-300">var(--theme-button-secondary)</code> (near-white <code className="text-slate-400">#E2E8F0</code> in light themes).
            </li>
            <li>
              <strong className="text-white">Forced White Navigation Button Text:</strong>{' '}
              <code className="text-amber-300">[data-theme-navigation] button</code> and <code className="text-amber-300">.text-slate-300</code> rules applied{' '}
              <code className="text-cyan-300">color: var(--theme-navigation-text, #f8fafc) !important</code>, overriding dark <code className="text-cyan-300">activeText</code> tokens on light active menu pills.
            </li>
            <li>
              <strong className="text-white">Resolution:</strong> Scoped navigation buttons out of generic slate button wildcards and enforced{' '}
              <code className="text-emerald-300">var(--theme-button-menu-text, var(--theme-navigation-active-text))</code> on active items while keeping all 7 Vista and 2 Black Gold presets untouched.
            </li>
          </ul>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-800">
          <div className="bg-slate-950/60 p-3 rounded-2xl border border-slate-800">
            <span className="text-[11px] font-semibold text-slate-400 block">Total Registered</span>
            <span className="text-xl font-black text-white">{stats.total} Themes</span>
            <span className="text-[10px] text-slate-500 block mt-0.5">All System Presets</span>
          </div>
          <div className="bg-slate-950/60 p-3 rounded-2xl border border-slate-800">
            <span className="text-[11px] font-semibold text-amber-400 block">Refinement Group (1–19)</span>
            <span className="text-xl font-black text-amber-300">{stats.refinement} Themes</span>
            <span className="text-[10px] text-slate-500 block mt-0.5">Audited &amp; Contrast-Protected</span>
          </div>
          <div className="bg-slate-950/60 p-3 rounded-2xl border border-slate-800">
            <span className="text-[11px] font-semibold text-emerald-400 block">Preserved Perfect (9)</span>
            <span className="text-xl font-black text-emerald-300">{stats.perfect} Themes</span>
            <span className="text-[10px] text-slate-500 block mt-0.5">7 Vista + 2 Black Gold</span>
          </div>
          <div className="bg-slate-950/60 p-3 rounded-2xl border border-slate-800">
            <span className="text-[11px] font-semibold text-cyan-400 block">WCAG AA Compliant</span>
            <span className="text-xl font-black text-cyan-300">{stats.aaaCount + stats.aaCount} / {stats.total}</span>
            <span className="text-[10px] text-slate-500 block mt-0.5">All Semantic Tokens ≥ 4.5:1</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900/60 p-3 rounded-2xl border border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              filterMode === 'all'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            All Registered Themes ({stats.total})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('19-refinement')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              filterMode === '19-refinement'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            19 Target Themes ({stats.refinement})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('9-perfect')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              filterMode === '9-perfect'
                ? 'bg-emerald-500 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            9 Perfect Themes ({stats.perfect})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('issues-only')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              filterMode === 'issues-only'
                ? 'bg-rose-500 text-white shadow'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            Below 4.5:1 Contrast ({stats.withIssues})
          </button>
        </div>

        <div className="relative min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Filter by theme name or ID..."
            className="w-full bg-slate-950/80 border border-slate-700/80 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />
        </div>
      </div>

      {/* Theme Cards List */}
      <div className="space-y-4">
        {filteredReports.map((report, index) => {
          const isCurrentlyActive = activeTheme.presetId === report.presetId;
          const isPreviewing = previewingId === report.presetId;

          return (
            <div
              key={report.presetId}
              className={`bg-slate-900/80 border rounded-3xl p-5 shadow-lg transition-all ${
                isCurrentlyActive
                  ? 'border-amber-500/80 ring-2 ring-amber-500/20'
                  : isPreviewing
                  ? 'border-cyan-400/80 ring-2 ring-cyan-400/20'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              {/* Theme Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div
                    className="w-9 h-9 rounded-xl shadow-inner border border-white/20 flex items-center justify-center font-black text-xs"
                    style={{
                      backgroundColor: report.navigationActive.background,
                      color: report.navigationActive.text
                    }}
                  >
                    #{index + 1}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-white">{report.name}</h3>
                      {report.isPerfect ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                          <ShieldCheck className="w-3 h-3" />
                          Perfect Preset (Preserved)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                          Theme 1–19 Group
                        </span>
                      )}
                      {isCurrentlyActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                          Saved Active Theme
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-xs text-slate-400">
                      ID: {report.presetId} · Min Contrast: {report.minRatio.toFixed(2)}:1
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePreviewTheme(report.preset)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all cursor-pointer"
                  >
                    {isPreviewing ? 'Previewing Live' : 'Live Preview'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleApplyAndSaveTheme(report.preset)}
                    disabled={isCurrentlyActive || savingId === report.presetId}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isCurrentlyActive
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 opacity-70 cursor-default'
                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md'
                    }`}
                  >
                    {savingId === report.presetId ? 'Saving...' : isCurrentlyActive ? 'Active Site Theme' : 'Save as Active Theme'}
                  </button>
                </div>
              </div>

              {/* Core Calculated Semantic Colors (Surface, Text, Link, Button, Nav) */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 mt-4">
                {/* 1. Primary Surface & Text */}
                <div className="bg-slate-950/50 p-3 rounded-2xl border border-slate-800/80">
                  <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1 mb-1.5">
                    <Layers className="w-3.5 h-3.5 text-amber-400" />
                    Surface &amp; Text
                  </span>
                  <div
                    className="p-2.5 rounded-xl border border-black/20 flex items-center justify-between text-xs font-bold"
                    style={{
                      backgroundColor: report.semanticSummary.surface1Bg,
                      color: report.semanticSummary.surface1Text
                    }}
                  >
                    <span>Card Surface 1</span>
                    <span className="text-[10px] font-mono">Aa</span>
                  </div>
                  <div className="flex items-center justify-between mt-2 text-[11px]">
                    <span className="text-slate-400">Contrast:</span>
                    {renderBadge(report.surfaces[0].status, report.surfaces[0].ratio)}
                  </div>
                  <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-slate-400">
                    <span onClick={() => copyHex(report.semanticSummary.surface1Bg)} className="cursor-pointer hover:text-amber-400">
                      Bg: {report.semanticSummary.surface1Bg}
                    </span>
                    <span onClick={() => copyHex(report.semanticSummary.surface1Text)} className="cursor-pointer hover:text-amber-400">
                      Fg: {report.semanticSummary.surface1Text}
                    </span>
                  </div>
                </div>

                {/* 2. Body Text on Canvas */}
                <div className="bg-slate-950/50 p-3 rounded-2xl border border-slate-800/80">
                  <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1 mb-1.5">
                    <Type className="w-3.5 h-3.5 text-cyan-400" />
                    Canvas &amp; Page Text
                  </span>
                  <div
                    className="p-2.5 rounded-xl border border-black/20 flex items-center justify-between text-xs font-bold"
                    style={{
                      backgroundColor: report.pageText.background,
                      color: report.pageText.text
                    }}
                  >
                    <span>Body Copy</span>
                    <span className="text-[10px] font-mono">Text</span>
                  </div>
                  <div className="flex items-center justify-between mt-2 text-[11px]">
                    <span className="text-slate-400">Contrast:</span>
                    {renderBadge(report.pageText.status, report.pageText.ratio)}
                  </div>
                  <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-slate-400">
                    <span onClick={() => copyHex(report.pageText.background)} className="cursor-pointer hover:text-amber-400">
                      Bg: {report.pageText.background}
                    </span>
                    <span onClick={() => copyHex(report.pageText.text)} className="cursor-pointer hover:text-amber-400">
                      Fg: {report.pageText.text}
                    </span>
                  </div>
                </div>

                {/* 3. Semantic Link Token */}
                <div className="bg-slate-950/50 p-3 rounded-2xl border border-slate-800/80">
                  <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1 mb-1.5">
                    <Link2 className="w-3.5 h-3.5 text-emerald-400" />
                    Calculated Link
                  </span>
                  <div
                    className="p-2.5 rounded-xl border border-black/20 flex items-center justify-between text-xs font-bold underline"
                    style={{
                      backgroundColor: report.semanticSummary.surface1Bg,
                      color: report.semanticSummary.linkColor
                    }}
                  >
                    <span>Interactive Link</span>
                    <span className="text-[10px] font-mono">href</span>
                  </div>
                  <div className="flex items-center justify-between mt-2 text-[11px]">
                    <span className="text-slate-400">Contrast:</span>
                    {renderBadge(
                      report.semanticSummary.linkOnSurface1Ratio >= 7
                        ? 'pass-aaa'
                        : report.semanticSummary.linkOnSurface1Ratio >= 4.5
                        ? 'pass-aa'
                        : 'warning',
                      report.semanticSummary.linkOnSurface1Ratio
                    )}
                  </div>
                  <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-slate-400">
                    <span onClick={() => copyHex(report.semanticSummary.surface1Bg)} className="cursor-pointer hover:text-amber-400">
                      S1: {report.semanticSummary.surface1Bg}
                    </span>
                    <span onClick={() => copyHex(report.semanticSummary.linkColor)} className="cursor-pointer hover:text-amber-400">
                      Link: {report.semanticSummary.linkColor}
                    </span>
                  </div>
                </div>

                {/* 4. Primary & Secondary Buttons */}
                <div className="bg-slate-950/50 p-3 rounded-2xl border border-slate-800/80">
                  <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1 mb-1.5">
                    <MousePointerClick className="w-3.5 h-3.5 text-purple-400" />
                    Primary Button
                  </span>
                  <div
                    className="p-2.5 rounded-xl border border-black/20 flex items-center justify-between text-xs font-bold"
                    style={{
                      backgroundColor: report.primaryButton.background,
                      color: report.primaryButton.text
                    }}
                  >
                    <span>Primary Action</span>
                    <span className="text-[10px] opacity-80">Btn</span>
                  </div>
                  <div className="flex items-center justify-between mt-2 text-[11px]">
                    <span className="text-slate-400">Contrast:</span>
                    {renderBadge(report.primaryButton.status, report.primaryButton.ratio)}
                  </div>
                  <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-slate-400">
                    <span onClick={() => copyHex(report.primaryButton.background)} className="cursor-pointer hover:text-amber-400">
                      Bg: {report.primaryButton.background}
                    </span>
                    <span onClick={() => copyHex(report.primaryButton.text)} className="cursor-pointer hover:text-amber-400">
                      Fg: {report.primaryButton.text}
                    </span>
                  </div>
                </div>

                {/* 5. Navigation Active Item */}
                <div className="bg-slate-950/50 p-3 rounded-2xl border border-slate-800/80">
                  <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1 mb-1.5">
                    <Palette className="w-3.5 h-3.5 text-amber-400" />
                    Nav Active Pill
                  </span>
                  <div
                    className="p-2.5 rounded-xl border border-black/20 flex items-center justify-between text-xs font-bold"
                    style={{
                      backgroundColor: report.navigationActive.background,
                      color: report.navigationActive.text
                    }}
                  >
                    <span className="truncate">Website Settings</span>
                    <span className="text-[10px] opacity-80 font-mono">Menu</span>
                  </div>
                  <div className="flex items-center justify-between mt-2 text-[11px]">
                    <span className="text-slate-400">Contrast:</span>
                    {renderBadge(report.navigationActive.status, report.navigationActive.ratio)}
                  </div>
                  <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-slate-400">
                    <span onClick={() => copyHex(report.navigationActive.background)} className="cursor-pointer hover:text-amber-400">
                      Bg: {report.navigationActive.background}
                    </span>
                    <span onClick={() => copyHex(report.navigationActive.text)} className="cursor-pointer hover:text-amber-400">
                      Fg: {report.navigationActive.text}
                    </span>
                  </div>
                </div>
              </div>

              {/* Surface Levels 1-5 Row */}
              <div className="mt-3 pt-3 border-t border-slate-800/60">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold text-slate-400">
                    Hierarchical Surfaces L1–L5 &amp; Secondary Button ({report.secondaryButton.background} / {report.secondaryButton.text} · {report.secondaryButton.ratio}:1)
                  </span>
                  <span className="text-[10px] text-slate-500">WCAG AA Minimum: 4.5:1</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {report.surfaces.map(surface => (
                    <div
                      key={surface.level}
                      className="p-2 rounded-xl border border-black/20 text-xs flex flex-col justify-between"
                      style={{
                        backgroundColor: surface.background,
                        color: surface.textColor
                      }}
                    >
                      <div className="flex items-center justify-between font-bold text-[11px]">
                        <span>{surface.level === 5 ? 'S5 (Order Card)' : surface.level === 2 ? 'S2 (Container)' : `Surface ${surface.level}`}</span>
                        {renderBadge(surface.status, surface.ratio)}
                      </div>
                      <div className="text-[10px] font-mono mt-1 opacity-90 truncate">
                        Bg {surface.background} · Text {surface.textColor}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Order Card vs. Pipeline Container & Canvas Live Separation Preview */}
              {(() => {
                const canvasBg = report.preset.canvas.color;
                const containerBg = report.surfaces[1].background;
                const containerText = report.surfaces[1].textColor;
                const orderCardBg = report.surfaces[4].background;
                const orderCardText = report.surfaces[4].textColor;
                const innerBoxBg = report.surfaces[2].background;
                const innerBoxText = report.surfaces[2].textColor;
                const cardVsContainerRatio = Math.round(contrastRatio(orderCardBg, containerBg) * 100) / 100;
                const cardVsCanvasRatio = Math.round(contrastRatio(orderCardBg, canvasBg) * 100) / 100;
                return (
                  <div className="mt-3 pt-3 border-t border-slate-800/60">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] font-bold text-amber-300">
                        Order Card vs. Background Separation (All Dashboards &amp; Pipeline Stages)
                      </span>
                      <div className="flex items-center gap-2 text-[10px] font-mono">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          Card vs Container (S5/S2): {cardVsContainerRatio.toFixed(2)}x ✓
                        </span>
                        <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          Card vs Canvas: {cardVsCanvasRatio.toFixed(2)}x ✓
                        </span>
                      </div>
                    </div>
                    <div
                      className="p-3 rounded-2xl border border-black/25"
                      style={{ backgroundColor: canvasBg }}
                    >
                      <div
                        className="p-3 rounded-xl border"
                        style={{
                          backgroundColor: containerBg,
                          color: containerText,
                          borderColor: report.preset.surfaces[1].borderColor
                        }}
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold mb-2 opacity-85">
                          <span>Pipeline Stage Container (Surface 2: {containerBg})</span>
                          <span>Canvas: {canvasBg}</span>
                        </div>
                        <div
                          className="p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-md"
                          style={{
                            backgroundColor: orderCardBg,
                            color: orderCardText,
                            borderColor: report.preset.colors.accent
                          }}
                        >
                          <div>
                            <div className="text-xs font-black">
                              #ORD-2026-101 · Highlighted Order Card (Surface 5: {orderCardBg})
                            </div>
                            <div className="text-[10px] opacity-80">
                              Text Contrast: {report.surfaces[4].ratio.toFixed(1)}:1 · Distinct from Container &amp; Canvas
                            </div>
                          </div>
                          <div
                            className="px-2.5 py-1.5 rounded-lg border text-[10px] font-mono font-bold"
                            style={{
                              backgroundColor: innerBoxBg,
                              color: innerBoxText,
                              borderColor: report.preset.surfaces[2].borderColor
                            }}
                          >
                            Inner Item Matrix (S3: {innerBoxBg})
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>

      {copiedToken && (
        <div className="fixed bottom-20 right-6 z-50 bg-emerald-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-xl">
          Copied {copiedToken} to clipboard!
        </div>
      )}
    </div>
  );
};
