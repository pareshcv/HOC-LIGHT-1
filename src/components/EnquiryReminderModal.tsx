import React, { useState, useEffect } from 'react';
import { Bell, Calendar, Clock, X, Check, Trash2, Store, Phone, MessageSquare, AlertCircle } from 'lucide-react';
import { EnquiryRecord } from '../types';

interface EnquiryReminderModalProps {
  isOpen: boolean;
  onClose: () => void;
  inquiry: EnquiryRecord | null;
  onSaveReminder: (inquiryId: string, reminderDate: string, reminderDescription: string) => Promise<void>;
  onCompleteReminder?: (inquiryId: string) => Promise<void>;
  onClearReminder?: (inquiryId: string) => Promise<void>;
}

export const EnquiryReminderModal: React.FC<EnquiryReminderModalProps> = ({
  isOpen,
  onClose,
  inquiry,
  onSaveReminder,
  onCompleteReminder,
  onClearReminder
}) => {
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Generate the strictly allowed 5 days window (+1 to +5 days) as specified by user
  const selectableDays = React.useMemo(() => {
    const days: { dateStr: string; dayTitle: string; formattedDate: string; offsetLabel: string }[] = [];
    const base = new Date();
    
    for (let i = 1; i <= 5; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;
      const dayTitle = i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'short' });
      const formattedDate = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      
      days.push({
        dateStr,
        dayTitle,
        formattedDate,
        offsetLabel: `Day +${i}`
      });
    }
    return days;
  }, []);

  const todayStr = React.useMemo(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  const maxAllowedDate = selectableDays[selectableDays.length - 1]?.dateStr || '';

  useEffect(() => {
    if (inquiry) {
      // If inquiry already has a reminder, populate it
      setSelectedDate(inquiry.reminderDate || selectableDays[0]?.dateStr || '');
      setDescription(inquiry.reminderDescription || '');
    } else {
      setSelectedDate(selectableDays[0]?.dateStr || '');
      setDescription('');
    }
  }, [inquiry, selectableDays]);

  if (!isOpen || !inquiry) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate) {
      alert('કૃપા કરીને ફોલોઅપ માટે તારીખ સિલેક્ટ કરો (Please select a follow-up date).');
      return;
    }
    setIsSubmitting(true);
    try {
      await onSaveReminder(inquiry.id, selectedDate, description.trim());
      onClose();
    } catch (err: any) {
      alert(err?.message || 'Failed to set reminder');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleComplete = async () => {
    if (!onCompleteReminder) return;
    setIsSubmitting(true);
    try {
      await onCompleteReminder(inquiry.id);
      onClose();
    } catch (err: any) {
      alert(err?.message || 'Failed to complete reminder');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClear = async () => {
    if (!onClearReminder) return;
    if (!window.confirm('Are you sure you want to cancel this follow-up alarm?')) return;
    setIsSubmitting(true);
    try {
      await onClearReminder(inquiry.id);
      onClose();
    } catch (err: any) {
      alert(err?.message || 'Failed to clear reminder');
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasExistingReminder = Boolean(inquiry.reminderDate);
  const isCompleted = inquiry.reminderStatus === 'completed';
  const custName = inquiry.shopName || inquiry.customerShopName || inquiry.name || 'Commercial Client';
  const custPhone = inquiry.phone || inquiry.customerMobile || '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div 
        className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-amber-600 via-amber-500 to-orange-500 p-4 text-white flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-xs shrink-0 ring-2 ring-white/30">
              <Bell className="w-5 h-5 text-white animate-bounce" />
            </div>
            <div>
              <h3 className="font-extrabold text-base sm:text-lg flex items-center gap-2">
                <span>Set Follow-up Reminder & Alarm</span>
                <span className="text-xs font-semibold bg-white/20 px-2 py-0.5 rounded-full">
                  🔔 એલાર્મ / રિમાઇન્ડર
                </span>
              </h3>
              <p className="text-xs text-amber-100 font-medium">
                Within 5 days selectable follow-up with conversation notes
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-black/10 hover:bg-black/20 text-white transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Client Summary Bar */}
        <div className="bg-amber-50 px-4 py-2.5 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-amber-950">
            <Store className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{custName}</span>
            {inquiry.city && <span className="font-semibold text-amber-800">({inquiry.city})</span>}
          </div>
          {custPhone && (
            <div className="flex items-center gap-1.5 font-mono text-amber-900 bg-amber-200/80 px-2 py-0.5 rounded-md font-semibold text-[11px]">
              <Phone className="w-3 h-3 text-amber-700" />
              <span>+91 {custPhone}</span>
            </div>
          )}
        </div>

        {/* Existing Status Notice */}
        {hasExistingReminder && (
          <div className={`px-4 py-2 text-xs flex items-center justify-between border-b ${
            isCompleted 
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
              : 'bg-orange-50 text-orange-900 border-orange-200'
          }`}>
            <span className="font-semibold flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {isCompleted ? '✓ Previous follow-up marked as completed' : `🔔 Current active reminder set for: ${inquiry.reminderDate}`}
            </span>
            {inquiry.reminderStatus === 'pending' && onCompleteReminder && (
              <button
                type="button"
                onClick={handleComplete}
                className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-100 hover:bg-emerald-200 px-2 py-0.5 rounded cursor-pointer transition-colors"
              >
                Mark Done (પૂર્ણ)
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
          {/* 1. Date Selection: 5-Day Selectable Window */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                Select Follow-up Date (Next 5 Days Only)
              </span>
              <span className="text-[11px] text-amber-700 font-semibold normal-case">
                * પાંચ જ દિવસમાંથી તારીખ સિલેક્ટ કરો
              </span>
            </label>

            {/* Quick 5-day picker tiles */}
            <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
              {selectableDays.map((day) => {
                const isSelected = selectedDate === day.dateStr;
                return (
                  <button
                    key={day.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(day.dateStr)}
                    className={`py-2 px-1 rounded-xl text-center border transition-all cursor-pointer flex flex-col items-center justify-center ${
                      isSelected
                        ? 'bg-amber-500 border-amber-600 text-slate-950 font-black shadow-md ring-2 ring-amber-300 scale-102'
                        : 'bg-slate-50 hover:bg-amber-50 border-slate-200 text-slate-700 hover:border-amber-300 font-medium'
                    }`}
                  >
                    <span className="text-[10px] sm:text-[11px] uppercase tracking-tight line-clamp-1">
                      {day.dayTitle}
                    </span>
                    <span className="text-xs sm:text-sm font-black mt-0.5">
                      {day.formattedDate}
                    </span>
                    <span className={`text-[9px] mt-0.5 px-1 rounded ${
                      isSelected ? 'bg-amber-600/30 text-slate-950 font-bold' : 'text-slate-400'
                    }`}>
                      {day.offsetLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Calendar input restricted with min/max (Next 5 days) */}
            <div className="flex items-center gap-2 pt-1">
              <label htmlFor="calendar-date-input" className="text-[11px] text-slate-500 whitespace-nowrap">
                Or pick in Calendar:
              </label>
              <input
                id="calendar-date-input"
                type="date"
                value={selectedDate}
                min={todayStr}
                max={maxAllowedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <p className="text-[11px] text-slate-400">
              Selectable period: {todayStr} to {maxAllowedDate} (Max 5 days ahead).
            </p>
          </div>

          {/* 2. Large Text Box for Instructions & Description */}
          <div className="space-y-1.5">
            <label htmlFor="reminder-instructions-area" className="block text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-amber-600" />
                Conversation Details & Next Action Notes
              </span>
              <span className="text-[11px] text-slate-400 font-medium normal-case">
                ટેક્સ્ટ બોક્સ
              </span>
            </label>
            <textarea
              id="reminder-instructions-area"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ગ્રાહક સાથે શું વાત થઈતી? કોની સાથે વાત થઈતી? શું રેટ આપ્યા છે? આગળના ફોલોઅપ વખતે શું વાત કરવાની છે? તે બધી વિગત અહીં ટાઈપ કરો... (Type instructions and conversation details here)"
              className="w-full p-3 text-xs sm:text-sm border border-slate-300 rounded-xl bg-slate-50 focus:bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-500 transition-all resize-y"
            />
          </div>

          {/* Office hours reminder note */}
          <div className="bg-amber-50/80 rounded-xl p-2.5 border border-amber-200 flex items-start gap-2 text-[11px] text-amber-900">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Office Hours Alert Timing: </span>
              10:00 AM to 7:00 PM. On the selected date, hourly notification reminders will stay active on the dashboard until follow-up is taken or stage is moved!
            </div>
          </div>

          {/* Action Buttons: OK button and options */}
          <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-200">
            <div>
              {hasExistingReminder && onClearReminder && (
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={isSubmitting}
                  className="px-3 py-2 text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Delete Reminder"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Alarm</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSubmitting || !selectedDate}
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm rounded-xl flex items-center gap-2 transition-all shadow-md hover:shadow-lg active:scale-98 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span>{isSubmitting ? 'Saving...' : 'OK / Set Reminder (સેટ રિમાઇન્ડર)'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
