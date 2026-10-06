import React from 'react';

interface UrgentStampProps {
  isEmergency?: boolean;
  isTodayUrgent?: boolean;
  remainingDays?: number;
  className?: string;
}

export const UrgentStamp: React.FC<UrgentStampProps> = ({
  isEmergency = false,
  isTodayUrgent = false,
  remainingDays = 4,
  className = ''
}) => {
  let stampText = 'URGENT';
  let colorClass = 'border-rose-600 text-rose-600 bg-rose-50/10 shadow-rose-500/10';

  if (isEmergency) {
    stampText = '🚨 EMERGENCY';
    colorClass = 'border-red-700 text-red-700 bg-red-50/20 shadow-red-500/20 animate-pulse';
  } else if (isTodayUrgent || remainingDays <= 0) {
    stampText = '⚠️ DELIVER TODAY';
    colorClass = 'border-rose-700 text-rose-700 bg-rose-50/20 shadow-rose-500/20';
  } else if (remainingDays === 1) {
    stampText = '⚡ DELIVER TOMORROW';
    colorClass = 'border-amber-600 text-amber-600 bg-amber-50/10 shadow-amber-500/10';
  } else {
    return null;
  }

  return (
    <div 
      className={`absolute top-2 right-2 md:top-3 md:right-4 z-20 pointer-events-none select-none ${className}`}
      id="urgent-stamp"
    >
      <div 
        className={`px-3 py-1.5 md:px-4 md:py-2 border-3 border-dashed font-sans font-black text-xs md:text-sm tracking-widest rounded-xl transform rotate-12 shadow-xs uppercase ${colorClass}`}
        style={{
          fontFamily: "'Courier New', Courier, monospace",
          letterSpacing: '0.15em',
        }}
      >
        {stampText}
      </div>
    </div>
  );
};
export default UrgentStamp;
