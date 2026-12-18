import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, X, Share2, PlusSquare } from 'lucide-react';

export const PwaInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [isDismissed, setIsDismissed] = useState(() => {
    return sessionStorage.getItem('hoc_pwa_dismissed') === 'true';
  });
  const [showIOSModal, setShowIOSModal] = useState(false);

  // If already installed or dismissed, hide banner
  if (isInstalled || isDismissed) return null;

  // Show if installable OR on iOS (where beforeinstallprompt doesn't fire)
  if (!isInstallable && !isIOS) return null;

  const handleInstallClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setIsDismissed(true);
      }
    } else if (isIOS) {
      setShowIOSModal(true);
    }
  };

  const handleDismiss = () => {
    setIsDismissed(true);
    sessionStorage.setItem('hoc_pwa_dismissed', 'true');
  };

  return (
    <>
      <div className="fixed bottom-16 sm:bottom-6 right-4 sm:right-6 z-40 max-w-sm w-full animate-in slide-in-from-bottom-4 duration-300">
        <div className="bg-slate-900/95 backdrop-blur-md border border-amber-500/40 text-white p-3.5 rounded-2xl shadow-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white p-1 border border-amber-400 shadow-sm shrink-0 overflow-hidden flex items-center justify-center">
              <img 
                src="/icons/icon-192.png" 
                alt="HOC Light Logo" 
                className="w-full h-full object-contain" 
              />
            </div>
            <div className="min-w-0">
              <h4 className="font-extrabold text-xs text-white flex items-center gap-1.5 truncate">
                <span>HOC Light App</span>
                <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-1.5 py-0.2 rounded-full">
                  NEW
                </span>
              </h4>
              <p className="text-[11px] text-slate-300 truncate">
                Direct Install to Home Screen (Fast &amp; Offline)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleInstallClick}
              className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl transition-transform active:scale-95 flex items-center gap-1 shadow-sm cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install</span>
            </button>
            <button
              onClick={handleDismiss}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* iOS Modal */}
      {showIOSModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 shadow-sm p-1">
                  <img src="/icons/icon-192.png" alt="HOC Light Logo" className="w-full h-full object-contain" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Install HOC Light on iPhone</h3>
                  <p className="text-[11px] text-slate-500">Add to Home Screen from Safari</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 text-xs text-slate-700">
              <div className="flex items-start gap-2">
                <span className="font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded text-[11px]">1</span>
                <span>Tap the <strong>Share ( <Share2 className="w-3.5 h-3.5 inline text-blue-600" /> )</strong> icon at the bottom of Safari.</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded text-[11px]">2</span>
                <span>Scroll down and tap <strong>Add to Home Screen ( <PlusSquare className="w-3.5 h-3.5 inline text-slate-700" /> )</strong>.</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded text-[11px]">3</span>
                <span>Tap <strong>Add</strong> in the top right corner. The HOC Light app icon will be added to your home screen!</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
