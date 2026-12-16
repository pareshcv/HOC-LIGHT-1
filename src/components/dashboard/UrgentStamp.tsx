import React from 'react';

interface UrgentStampProps {
  isEmergency?: boolean;
  isTodayUrgent?: boolean;
  remainingDays?: number;
  className?: string;
  inline?: boolean;
}

export const UrgentStamp: React.FC<UrgentStampProps> = ({
  isEmergency = false,
  isTodayUrgent = false,
  remainingDays = 4,
  className = '',
  inline = false
}) => {
  let stampText = 'URGENT';
  let tone: 'critical' | 'approaching' = 'critical';

  if (isEmergency) {
    stampText = '🚨 EMERGENCY';
    tone = 'critical';
  } else if (isTodayUrgent || remainingDays <= 0) {
    stampText = '⚠️ DELIVER TODAY';
    tone = 'critical';
  } else if (remainingDays === 1) {
    stampText = '⚡ DELIVER TOMORROW';
    tone = 'approaching';
  } else {
    return null;
  }

  return (
    <div
      className={`${inline ? "inline-flex" : "absolute top-2 right-2 md:top-3 md:right-4 z-20"} pointer-events-none select-none bg-transparent ${className}`}
      id={inline ? undefined : "urgent-stamp"}
      data-theme-foreground="fixed"
      style={{ background: 'transparent', backgroundColor: 'transparent', boxShadow: 'none' }}
    >
      <div
        data-urgency-stamp={tone}
        className="urgent-stamp-mark px-2 py-1 sm:px-3.5 sm:py-1.5 md:px-4 md:py-2 border-2 sm:border-3 border-dashed bg-transparent font-sans font-black text-[10px] sm:text-xs md:text-sm tracking-wider sm:tracking-widest rounded-xl transform rotate-12 uppercase"
        style={{
          fontFamily: "'Courier New', Courier, monospace",
          letterSpacing: '0.12em',
          background: 'transparent',
          backgroundColor: 'transparent',
          boxShadow: 'none',
        }}
      >
        {stampText}
      </div>
    </div>
  );
};
export default UrgentStamp;
