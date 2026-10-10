import React, { useState, useEffect } from 'react';
import { ShieldAlert, Lock, AlertTriangle, LogOut } from 'lucide-react';
import { registerTamperListener, purgeTamperedSession } from './antiTamperShield';

export const SecurityLockoutModal: React.FC = () => {
  const [tamperReason, setTamperReason] = useState<string | null>(null);

  useEffect(() => {
    registerTamperListener((reason: string) => {
      setTamperReason(reason);
    });
  }, []);

  if (!tamperReason) return null;

  return (
    <div className="fixed inset-0 z-[9999999] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border-2 border-rose-500/50 rounded-2xl p-6 md:p-8 max-w-lg w-full shadow-2xl text-white text-center space-y-5 animate-in fade-in zoom-in-95 duration-200">
        <div className="w-16 h-16 bg-rose-500/20 text-rose-500 rounded-full flex items-center justify-center mx-auto border border-rose-500/40">
          <ShieldAlert className="w-8 h-8" />
        </div>

        <div>
          <h2 className="text-xl md:text-2xl font-bold text-rose-400">Security Tamper Protection</h2>
          <p className="text-sm text-slate-300 mt-2">
            The system detected an unauthorized attempt to modify application state, rights, or source code.
          </p>
        </div>

        <div className="bg-slate-950/80 rounded-xl p-3 border border-rose-900/40 text-xs font-mono text-rose-300 break-words">
          Reason: {tamperReason}
        </div>

        <div className="text-xs text-slate-400 leading-relaxed">
          For security and audit compliance, your session state has been purged. All sensitive operations and rights are strictly controlled on the central server.
        </div>

        <button
          onClick={() => purgeTamperedSession('User acknowledged security alert')}
          className="w-full py-3 px-4 bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white font-semibold rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-rose-900/40 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Exit & Reset Application</span>
        </button>
      </div>
    </div>
  );
};
