import React from 'react';
import { MessageSquare } from 'lucide-react';

interface WhatsAppToggleCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  subLabel?: string;
  className?: string;
  compact?: boolean;
}

export const WhatsAppToggleCheckbox: React.FC<WhatsAppToggleCheckboxProps> = ({
  checked,
  onChange,
  label = 'Send WhatsApp Notification',
  subLabel = '',
  className = '',
  compact = false
}) => {
  return (
    <div
      className={`rounded-xl border transition-all duration-200 select-none ${
        checked
          ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950 shadow-xs'
          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100/80'
      } ${compact ? 'p-2 sm:p-2.5' : 'p-3'} ${className}`}
    >
      <label className="flex items-start gap-2.5 cursor-pointer">
        <div className="relative flex items-center justify-center mt-0.5 shrink-0">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
          />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`inline-flex items-center gap-1 font-bold text-xs tracking-tight ${checked ? 'text-emerald-900' : 'text-slate-800'}`}>
              <MessageSquare className={`w-3.5 h-3.5 shrink-0 ${checked ? 'text-emerald-600 fill-emerald-600/20' : 'text-slate-400'}`} />
              <span>{label}</span>
            </span>

            <span
              className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-md uppercase tracking-wider ${
                checked
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {checked ? 'WhatsApp Active' : 'WhatsApp Skipped'}
            </span>
          </div>

          {!compact && subLabel && (
            <p className={`text-[11px] mt-0.5 leading-snug ${checked ? 'text-emerald-800/80' : 'text-slate-500'}`}>
              {subLabel}
            </p>
          )}
        </div>
      </label>
    </div>
  );
};
