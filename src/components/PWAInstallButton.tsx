import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, Smartphone, X, Check, Share2, PlusSquare } from 'lucide-react';

interface PWAInstallButtonProps {
  variant?: 'header' | 'banner' | 'menu';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ 
  variant = 'header',
  className = ''
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showAndroidManualGuide, setShowAndroidManualGuide] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);

  // If already running as an installed PWA, do not display
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      setIsInstalling(true);
      await install();
      setIsInstalling(false);
    } else if (isIOS) {
      setShowIOSGuide(true);
    } else {
      // In case beforeinstallprompt hasn't fired yet or browser doesn't expose it
      setShowAndroidManualGuide(true);
    }
  };

  return (
    <>
      {/* 1. Header Button Variant */}
      {variant === 'header' && (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            isInstallable 
              ? 'bg-amber-400 hover:bg-amber-300 text-slate-900 shadow-sm animate-pulse' 
              : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30'
          } ${className}`}
          title="Install HOC Light Application on your device"
        >
          <Smartphone className="w-3.5 h-3.5 text-slate-900 shrink-0" />
          <span className="hidden sm:inline">Install App</span>
          <span className="sm:hidden">App</span>
        </button>
      )}

      {/* 2. Menu Item Variant (Inside Mobile Drawer Menu) */}
      {variant === 'menu' && (
        <div className={`p-3 bg-gradient-to-r from-amber-50 to-amber-100/60 rounded-xl border border-amber-200/80 shadow-xs ${className}`}>
          <div className="flex items-center gap-3">
            <div data-theme-pwa-icon className="w-10 h-10 rounded-xl bg-white border border-slate-300 shadow-xs flex items-center justify-center p-1 shrink-0 overflow-hidden">
              <img 
                src="/icons/icon-192.png" 
                alt="HOC Light Logo" 
                className="w-full h-full object-contain" 
              />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                <span>HOC Light App</span>
                <span className="text-[10px] bg-amber-500 text-slate-950 font-black px-1.5 py-0.2 rounded-full">
                  FREE
                </span>
              </h4>
              <p className="text-[11px] text-slate-600 truncate">
                Direct Install to Mobile • Fast & Offline
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleInstallClick}
            disabled={isInstalling}
            className="mt-2.5 w-full flex items-center justify-center gap-2 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-amber-400" />
            <span>{isInstalling ? 'Installing...' : 'Install App'}</span>
          </button>
        </div>
      )}

      {/* 3. Banner Variant (Sticky / Notification Bar on Mobile) */}
      {variant === 'banner' && (
        <div data-theme-surface-level="3" className={`border-b px-3 py-2 ${className}`}>
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-white p-0.5 border border-amber-400 shrink-0">
                <img src="/icons/icon-192.png" alt="HOC Light" className="w-full h-full object-contain" />
              </div>
              <div className="text-xs">
                <span className="font-bold text-sm text-[var(--theme-heading)] block">HOC Light Application</span>
                <span className="text-xs text-[var(--theme-muted)]">Install app to home screen with official logo</span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleInstallClick}
              data-theme-button="primary" className="px-3 py-1 font-bold text-sm rounded-lg shrink-0 cursor-pointer shadow-sm"
            >
              Install
            </button>
          </div>
        </div>
      )}

      {/* iOS Installation Guide Modal */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 shadow-sm p-1">
                  <img src="/icons/icon-192.png" alt="HOC Light Logo" className="w-full h-full object-contain" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Install HOC Light on iPhone / iPad</h3>
                  <p className="text-[11px] text-slate-500">Add to Home Screen from Safari browser</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 text-xs text-slate-700">
              <div className="flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-[11px] shrink-0 mt-0.5">
                  1
                </div>
                <div>
                  Tap the <strong>Share</strong> button ( <Share2 className="w-3.5 h-3.5 inline text-blue-600" /> ) at the bottom of Safari.
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-[11px] shrink-0 mt-0.5">
                  2
                </div>
                <div>
                  Scroll down and tap <strong>Add to Home Screen</strong> ( <PlusSquare className="w-3.5 h-3.5 inline text-slate-700" /> ).
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-[11px] shrink-0 mt-0.5">
                  3
                </div>
                <div>
                  Tap <strong>Add</strong> in the top right corner. The HOC Light app icon will appear on your home screen!
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Android / Chrome Manual Guide Modal (if beforeinstallprompt didn't trigger immediately) */}
      {showAndroidManualGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 shadow-sm p-1">
                  <img src="/icons/icon-192.png" alt="HOC Light Logo" className="w-full h-full object-contain" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Install App from Chrome</h3>
                  <p className="text-[11px] text-slate-500">Google Chrome Install Steps</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAndroidManualGuide(false)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 text-xs text-slate-700">
              <div className="flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-[11px] shrink-0 mt-0.5">
                  1
                </div>
                <div>
                  In Chrome, tap the <strong>three dots menu ( ⋮ )</strong> in the top right corner.
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-[11px] shrink-0 mt-0.5">
                  2
                </div>
                <div>
                  Select <strong>&quot;Install app&quot;</strong> or <strong>&quot;Add to Home screen&quot;</strong> from the menu.
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-[11px] shrink-0 mt-0.5">
                  3
                </div>
                <div>
                  Tap <strong>&quot;Install&quot;</strong>. The HOC Light app with official icon will be added to your home screen!
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAndroidManualGuide(false)}
              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};
