import React, { useState, useEffect } from 'react';
import { Bell, BellRing, Phone, MessageSquare, ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Clock, Store, AlertTriangle } from 'lucide-react';
import { EnquiryRecord, EnquiryStatus } from '../../types';

interface FollowupReminderBannerProps {
  inquiries: EnquiryRecord[];
  onOpenReminderModal: (inquiry: EnquiryRecord) => void;
  onAdvanceStage: (inquiryId: string, nextStage: EnquiryStatus) => void;
  onCompleteReminder: (inquiryId: string) => Promise<void>;
  salesRepName?: string;
}

export const FollowupReminderBanner: React.FC<FollowupReminderBannerProps> = ({
  inquiries,
  onOpenReminderModal,
  onAdvanceStage,
  onCompleteReminder,
  salesRepName
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [currentHour, setCurrentHour] = useState<number>(new Date().getHours());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentHour(new Date().getHours());
    }, 60000); // Check every minute
    return () => clearInterval(timer);
  }, []);

  // Today in YYYY-MM-DD
  const todayStr = React.useMemo(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  // Find all active follow-up reminders due today or overdue
  const dueReminders = React.useMemo(() => {
    return inquiries.filter(inq => {
      // Must be in one of the 4 allowed stages
      if (!['pricing_shared', 'followup_1', 'followup_2', 'followup_3'].includes(inq.status || '')) {
        return false;
      }
      if (!inq.reminderDate) return false;
      if (inq.reminderStatus === 'completed') return false;
      
      // Due today or earlier (pending follow-up)
      return inq.reminderDate <= todayStr;
    });
  }, [inquiries, todayStr]);

  if (dueReminders.length === 0) return null;

  // Office timing check: 10:00 to 19:00 (10:00 AM to 7:00 PM)
  const isOfficeHours = currentHour >= 10 && currentHour < 19;

  return (
    <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 rounded-2xl text-white shadow-lg border border-amber-400 overflow-hidden mb-4">
      {/* Banner Top Header */}
      <div className="px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0 backdrop-blur-xs ring-2 ring-white/30 animate-pulse">
            <BellRing className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-black text-sm sm:text-base leading-tight">
                Follow-up Alarms Due Today ({dueReminders.length})
              </h4>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-black/20 text-amber-100 uppercase tracking-wider">
                {isOfficeHours ? '🏢 Office Hours Active (10 AM - 7 PM)' : '⏰ Scheduled Alert'}
              </span>
            </div>
            <p className="text-xs text-amber-100/90 font-medium">
              Daily hourly follow-up alert. Take follow-up to advance inquiry stage or dismiss notification.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          className="p-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white transition-colors cursor-pointer shrink-0"
          title={isExpanded ? 'Collapse' : 'Expand'}
        >
          {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </button>
      </div>

      {/* Due Inquiries Cards Grid */}
      {isExpanded && (
        <div className="bg-white/10 backdrop-blur-xs p-3 sm:p-4 space-y-2.5 border-t border-white/20">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {dueReminders.map((inq) => {
              const custMobile = inq.phone || inq.customerMobile;
              const cleanPhone = custMobile?.replace(/[^0-9]/g, '').slice(-10);
              const isOverdue = inq.reminderDate! < todayStr;

              // Compute next follow-up stage
              let nextStage: EnquiryStatus = 'followup_1';
              let nextLabel = '→ Follow-up 1';
              if (inq.status === 'followup_1') {
                nextStage = 'followup_2';
                nextLabel = '→ Follow-up 2';
              } else if (inq.status === 'followup_2') {
                nextStage = 'followup_3';
                nextLabel = '→ Follow-up 3';
              } else if (inq.status === 'followup_3') {
                nextStage = 'converted';
                nextLabel = '✓ Mark Converted';
              }

              return (
                <div
                  key={inq.id}
                  className="bg-white text-slate-900 rounded-xl p-3 shadow-md border border-amber-300 flex flex-col justify-between space-y-2 hover:border-amber-500 transition-colors"
                >
                  {/* Top: Customer & Due Badge */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Store className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span className="font-extrabold text-xs sm:text-sm text-slate-950 truncate">
                          {inq.shopName || inq.customerShopName || inq.name || 'Commercial Client'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium">
                        Stage: <span className="font-bold text-amber-800 capitalize">{(inq.status || '').replace('_', ' ')}</span>
                        {inq.city && <span> • {inq.city}</span>}
                      </div>
                    </div>

                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0 ${
                      isOverdue 
                        ? 'bg-rose-100 text-rose-800 border border-rose-300' 
                        : 'bg-amber-100 text-amber-900 border border-amber-300'
                    }`}>
                      {isOverdue ? `Overdue: ${inq.reminderDate}` : '🔔 Due Today'}
                    </span>
                  </div>

                  {/* Conversation Note / Instruction Text Box Preview */}
                  {inq.reminderDescription ? (
                    <div className="bg-amber-50/80 rounded-lg p-2 text-xs text-slate-800 border border-amber-200 line-clamp-2 italic">
                      "{inq.reminderDescription}"
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400 italic">
                      No conversation notes recorded. Click "Edit Alarm" to add notes.
                    </div>
                  )}

                  {/* Actions Row: Call / WhatsApp / Next Stage / Mark Done */}
                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100 flex-wrap">
                    <div className="flex items-center gap-1">
                      {cleanPhone && (
                        <>
                          <a
                            href={`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(`Hello ${inq.shopName || inq.name || 'Sir'}, this is following up regarding your HOC Lighting inquiry.`)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
                            title="Chat on WhatsApp"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </a>

                          <a
                            href={`tel:+91${cleanPhone}`}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                            title="Call Phone"
                          >
                            <Phone className="w-3.5 h-3.5 text-slate-700" />
                          </a>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenReminderModal(inq)}
                        className="px-2 py-1 text-[11px] font-bold text-amber-800 hover:text-amber-950 bg-amber-100 hover:bg-amber-200 rounded-lg transition-colors cursor-pointer"
                        title="Edit Reminder / Change Date"
                      >
                        🔔 Reschedule / Notes
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onCompleteReminder(inq.id)}
                        className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Mark follow-up done without moving stage"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Done (પૂર્ણ)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onAdvanceStage(inq.id, nextStage)}
                        className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer transition-all shadow-xs active:scale-95"
                        title={`Advance to ${nextLabel}`}
                      >
                        <span>{nextLabel}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
