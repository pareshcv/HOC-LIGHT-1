import { indianDateKey, isClosedFollowup, matchesFollowupView } from '../../utils/followupUtils';
import React, { useState, useEffect, useRef } from 'react';
import { useDashboardSnapshotState } from '../../utils/dashboardSnapshotState';
import { 
  Phone, 
  MapPin, 
  Users, 
  TrendingUp, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  Plus, 
  Pencil, 
  Trash2, 
  Search, 
  ExternalLink, 
  RefreshCw, 
  Store, 
  ArrowRight,
  Check,
  X,
  MessageSquare,
  Building,
  Target,
  Camera
} from 'lucide-react';
import { Customer } from '../../types';
import { IndiaStateCityFields } from '../common/IndiaStateCityFields';

const CALL_OUTCOME_OPTIONS = [
  'Interested',
  'Not Interested',
  'Callback Requested',
  'Not Answered',
  'Busy',
  'Call Rejected',
  'Wrong Number',
  'Other'
] as const;

const normalizeCallOutcome = (outcome?: string) => {
  const legacyOutcomes: Record<string, string> = {
    'Connected - Interested': 'Interested',
    'Connected - Callback Requested': 'Callback Requested',
    'Connected - Not Interested': 'Not Interested',
    'Ringing / No Answer': 'Not Answered'
  };
  const normalized = legacyOutcomes[outcome || ''] || outcome || 'Interested';
  return (CALL_OUTCOME_OPTIONS as readonly string[]).includes(normalized) ? normalized : 'Other';
};

const isConnectedCallOutcome = (outcome?: string) =>
  ['Interested', 'Not Interested', 'Callback Requested'].includes(normalizeCallOutcome(outcome));

const splitInterestRows = (value?: string) => {
  const rows = String(value || '').split(/\n|,/).map(item => item.trim()).filter(Boolean);
  return rows.length ? rows : [''];
};
const createCallForm = () => ({
  customerId: '', shopName: '', mobileNumber: '', city: '', state: '', purpose: 'New Inquiry',
  outcome: 'Interested', notes: '', productInterestRows: [''], nextFollowUpDate: ''
});
const createVisitForm = () => ({
  customerId: '', shopName: '', contactPerson: '', mobileNumber: '', city: '', state: '', area: '',
  purpose: 'Shop Visit', response: 'Positive', interestStatus: 'Interested', orderStatus: 'Not Placed',
  nextVisitRequired: 'No', conversationQuality: 'Good', notes: '', photoUrl: '',
  productInterestRows: [''], followUpDate: '',
  gpsLocation: null as null | { latitude: number; longitude: number; accuracy: number; altitude: number | null; altitudeAccuracy: number | null; capturedAt: string; mapUrl: string }
});

export interface SalesCrmMasterHubProps {
  currentUser: any;
  isSalesHead?: boolean;
}

export const SalesCrmMasterHub: React.FC<SalesCrmMasterHubProps> = ({ currentUser, isSalesHead = false }) => {
  const [activeSubTab, setActiveSubTab] = useState<'calls' | 'visits' | 'followups' | 'analytics' | 'customer360'>('calls');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Data states
  const [calls, setCalls] = useDashboardSnapshotState<any[]>('sales-crm:calls', []);
  const [visits, setVisits] = useDashboardSnapshotState<any[]>('sales-crm:visits', []);
  const [followups, setFollowups] = useDashboardSnapshotState<any[]>('sales-crm:followups', []);
  const [followupView, setFollowupView] = useState<'all' | 'overdue' | 'today' | 'upcoming'>('all');
  const localToday = indianDateKey();
  const filteredFollowups = followups.filter(f => matchesFollowupView(f, followupView, localToday));
  const [customer360, setCustomer360] = useDashboardSnapshotState<any[]>('sales-crm:customer-360', []);
  const [crmContacts, setCrmContacts] = useDashboardSnapshotState<any[]>('sales-crm:virtual-contacts', []);
  const [rescheduleDates, setRescheduleDates] = useState<Record<string, string>>({});
  const [targetDrafts, setTargetDrafts] = useState<Record<string, string>>({});
  const [analyticsMonth, setAnalyticsMonth] = useState(indianDateKey().slice(0, 7));
  const [analytics, setAnalytics] = useDashboardSnapshotState<any>('sales-crm:analytics', null);
  const [selectedCallOutcome, setSelectedCallOutcome] = useState<string | null>(null);

  // Modals & form state
  const [showCallModal, setShowCallModal] = useState(false);
  const [editingCallId, setEditingCallId] = useState<string | null>(null);
  const [editingVisitId, setEditingVisitId] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [showVisitModal, setShowVisitModal] = useState(false);
  const [showFollowupModal, setShowFollowupModal] = useState(false);

  // Form inputs
  const [callForm, setCallForm] = useState(createCallForm);
  const [visitForm, setVisitForm] = useState(createVisitForm);
  const [followupForm, setFollowupForm] = useState({ customerId: '', title: '', shopName: '', dueDate: indianDateKey(), type: 'call', description: '' });

  const loadCrmData = async () => {
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const headers = { Authorization: `Bearer ${token}` };

      const [cRes, vRes, fRes, aRes] = await Promise.all([
        fetch('/api/crm/calls', { headers }),
        fetch('/api/crm/visits', { headers }),
        fetch('/api/crm/followups', { headers }),
        fetch(`/api/crm/analytics?month=${analyticsMonth}`, { headers })
      ]);

      const [cData, vData, fData, aData] = await Promise.all([cRes.json(), vRes.json(), fRes.json(), aRes.json()]);
      if (cRes.ok) setCalls(cData.calls || []);
      if (vRes.ok) setVisits(vData.visits || []);
      if (fRes.ok) setFollowups(fData.followups || []);
      if (aRes.ok) setAnalytics(aData);
      const [customerRes, contactsRes] = await Promise.all([
        fetch('/api/crm/customer-360', { headers }),
        fetch('/api/crm/contacts', { headers })
      ]);
      if (customerRes.ok) setCustomer360((await customerRes.json()).customers || []);
      if (contactsRes.ok) setCrmContacts((await contactsRes.json()).contacts || []);
      const failed = [cRes, vRes, fRes, aRes].find(response => !response.ok);
      if (failed) throw new Error(`CRM data request failed (${failed.status}).`);

    } catch (err: any) {
      setError(err?.message || 'Failed to load CRM data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCrmData();
  }, [analyticsMonth]);

  const handleCreateCall = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch(editingCallId ? `/api/crm/calls/${encodeURIComponent(editingCallId)}` : '/api/crm/calls', { method: editingCallId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...callForm, productInterest: callForm.productInterestRows.filter(value => value.trim()).join('\n') }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Failed to save call.');
      setSuccessMsg(editingCallId ? 'Call updated successfully.' : 'Call logged successfully.');
      setShowCallModal(false); setEditingCallId(null);
      setCallForm(createCallForm()); void loadCrmData();
    } catch (err: any) { setError(err?.message || 'Failed to save call.'); }
  };

  const handleCreateVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVisitId && (!visitForm.photoUrl || !visitForm.gpsLocation)) { setError('Capture a live shop photo with location before saving this visit.'); return; }
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch(editingVisitId ? `/api/crm/visits/${encodeURIComponent(editingVisitId)}` : '/api/crm/visits', { method: editingVisitId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...visitForm, productInterest: visitForm.productInterestRows.filter(value => value.trim()).join('\n') }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Failed to save shop visit.');
      setSuccessMsg(editingVisitId ? 'Shop visit updated successfully.' : 'Shop visit logged successfully.');
      stopVisitCamera(); setShowVisitModal(false); setEditingVisitId(null);
      setVisitForm(createVisitForm()); void loadCrmData();
    } catch (err: any) { setError(err?.message || 'Failed to save shop visit.'); }
  };

  const stopVisitCamera = () => { cameraStreamRef.current?.getTracks().forEach(track => track.stop()); cameraStreamRef.current = null; setCameraReady(false); };
  useEffect(() => () => { cameraStreamRef.current?.getTracks().forEach(track => track.stop()); }, []);

  const startVisitCamera = async () => {
    setError(''); setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia || !navigator.geolocation) { setCameraError('Live camera and location are supported only in a secure browser context (HTTPS).'); return; }
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }));
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'user' } }, audio: false });
      cameraStreamRef.current?.getTracks().forEach(track => track.stop()); cameraStreamRef.current = stream;
      if (cameraVideoRef.current) { cameraVideoRef.current.srcObject = stream; await cameraVideoRef.current.play(); }
      const { latitude, longitude, accuracy, altitude, altitudeAccuracy } = position.coords; const capturedAt = new Date().toISOString();
      setVisitForm(prev => ({ ...prev, gpsLocation: { latitude, longitude, accuracy, altitude, altitudeAccuracy, capturedAt, mapUrl: `https://maps.google.com/?q=${latitude},${longitude}` } })); setCameraReady(true);
    } catch (err: any) { setCameraError(err?.code === 1 ? 'Allow camera and location access to capture a shop visit.' : err?.message || 'Could not access the camera or current location.'); stopVisitCamera(); }
  };

  const captureVisitPhoto = () => {
    const video = cameraVideoRef.current; const gps = visitForm.gpsLocation;
    if (!video || !gps || video.videoWidth === 0) { setCameraError('Wait for the live camera and location to be ready.'); return; }
    gps.capturedAt = new Date().toISOString();
    setVisitForm(prev => ({ ...prev, gpsLocation: gps }));
    const canvas = document.createElement('canvas'); const scale = Math.min(1, 1280 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale); canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d'); if (!ctx) { setCameraError('Could not prepare the stamped photo.'); return; }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const stampHeight = Math.max(144, Math.round(canvas.height * 0.32));
    ctx.fillStyle = 'rgba(5, 18, 38, 0.88)'; ctx.fillRect(0, canvas.height - stampHeight, canvas.width, stampHeight);
    ctx.fillStyle = '#fff';
    const fontSize = Math.max(16, Math.min(44, Math.round(canvas.width * 0.034)));
    ctx.font = `600 ${fontSize}px sans-serif`;
    const time = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(gps.capturedAt));
    const altitudeText = gps.altitude == null ? 'ALT unavailable' : `ALT ${gps.altitude.toFixed(1)}m${gps.altitudeAccuracy == null ? '' : ` ±${gps.altitudeAccuracy.toFixed(1)}m`}`;
    const details = [
      `SHOP · ${visitForm.shopName.trim() || 'Shop name not entered'}`,
      `DATE & TIME · ${time} IST`,
      `LAT ${gps.latitude.toFixed(6)} · LON ${gps.longitude.toFixed(6)}`,
      `${altitudeText} · GPS ACC ±${Math.round(gps.accuracy)}m`
    ];
    const mapSide = Math.min(stampHeight, Math.round(canvas.width * 0.43));
    const maxTextWidth = Math.max(96, canvas.width - mapSide - 36);
    const lineHeight = Math.max(18, Math.round(fontSize * 1.35));
    const stampLines = details.flatMap(detail => {
      const words = detail.split(/\s+/); const wrapped: string[] = []; let line = '';
      for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(next).width > maxTextWidth) { wrapped.push(line); line = word; } else line = next;
      }
      if (line) wrapped.push(line);
      return wrapped;
    });
    const title = 'HOC LIGHT · SALES VISIT';
    const titleFontSize = Math.max(fontSize + 4, Math.min(56, Math.round(canvas.width * 0.043)));
    const stampTop = canvas.height - stampHeight;
    ctx.font = `700 ${titleFontSize}px sans-serif`;
    ctx.fillStyle = '#f4c451';
    ctx.fillText(title, 14, stampTop + titleFontSize + 8, maxTextWidth);

    ctx.font = `600 ${fontSize}px sans-serif`;
    ctx.fillStyle = '#fff';
    const maxLines = Math.max(1, Math.floor((stampHeight - titleFontSize - 22) / lineHeight));
    const visibleLines = stampLines.slice(0, maxLines);
    visibleLines.forEach((line, index) => ctx.fillText(line, 14, stampTop + titleFontSize + 16 + lineHeight * (index + 1), maxTextWidth));
    setVisitForm(prev => ({ ...prev, photoUrl: canvas.toDataURL('image/jpeg', 0.78) })); setCameraError(''); stopVisitCamera();
  };

  const deleteActivity = async (kind: 'calls' | 'visits', id: string) => {
    if (!window.confirm(`Delete this ${kind === 'calls' ? 'call' : 'shop visit'} record?`)) return;
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const response = await fetch(`/api/crm/${kind}/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Unable to delete activity.');
      setSuccessMsg('Activity deleted.'); void loadCrmData();
    } catch (err: any) { setError(err?.message || 'Unable to delete activity.'); }
  };

  const handleCreateFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch('/api/crm/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(followupForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create follow-up.');
      setSuccessMsg('Follow-up scheduled successfully.');
      setShowFollowupModal(false);
      setFollowupForm({ customerId: '', title: '', shopName: '', dueDate: indianDateKey(), type: 'call', description: '' });
      void loadCrmData();
    } catch (err: any) {
      setError(err?.message || 'Failed to create follow-up.');
    }
  };

  const handleCompleteFollowup = async (id: string) => {
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch(`/api/crm/followups/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: 'Completed' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to complete follow-up.');
      void loadCrmData();
    } catch (err: any) {
      setError(err?.message || 'Failed to complete follow-up.');
    }
  };

  const handleReschedule = async (id: string) => {
    const rescheduleDate = rescheduleDates[id];
    if (!rescheduleDate) { setError('Choose a new follow-up date.'); return; }
    try {
      const token = localStorage.getItem('hoc_member_token') || '';
      const response = await fetch(`/api/crm/followups/${id}/status`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ status: 'Rescheduled', rescheduleDate }) });
      if (!response.ok) throw new Error((await response.json()).error || 'Reschedule failed.');
      void loadCrmData();
    } catch (error: any) { setError(error.message); }
  };

  const handleUpdateTarget = async (id: string, current: number | null) => {
    try {
      const rawTarget = targetDrafts[id] ?? current;
      if (rawTarget === null || rawTarget === undefined || rawTarget === '') throw new Error('Enter a target before saving.');
      const monthlyTarget = Number(rawTarget);
      if (!Number.isFinite(monthlyTarget) || monthlyTarget < 0) throw new Error('Enter a valid target.');
      const token = localStorage.getItem('hoc_member_token') || '';
      const response = await fetch('/api/crm/targets', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ repId: id, month: analyticsMonth, monthlyTarget }) });
      if (!response.ok) throw new Error((await response.json()).error || 'Target update failed.');
      setSuccessMsg('Monthly target saved.'); void loadCrmData();
    } catch (error: any) { setError(error.message); }
  };


  return (
    <div className="space-y-6 overflow-x-clip">
      {/* CRM title and compact actions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3"><h2 className="text-lg font-black tracking-tight text-slate-900">Sales Activity CRM Master</h2><p className="text-xs text-slate-500">Manage calls, shop visits and follow-up actions</p></div>
        <div className="grid grid-cols-3 gap-2">
          <button onClick={() => { setEditingCallId(null); setCallForm(createCallForm()); setShowCallModal(true); }} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-2 py-2.5 text-xs font-bold text-white"><Phone className="h-4 w-4" /> Log Call</button>
          <button onClick={() => { setEditingVisitId(null); setVisitForm(createVisitForm()); setCameraError(''); setShowVisitModal(true); }} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-2 py-2.5 text-xs font-bold text-white"><MapPin className="h-4 w-4" /> Shop Visit</button>
          <button onClick={() => { setFollowupForm({ customerId: '', title: '', shopName: '', dueDate: indianDateKey(), type: 'call', description: '' }); setShowFollowupModal(true); }} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-2 py-2.5 text-xs font-bold text-white"><Calendar className="h-4 w-4" /> Follow-up</button>
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800">{error}</div>}
      {successMsg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">{successMsg}</div>}

      {followups.some(f => matchesFollowupView(f, 'overdue', localToday) || matchesFollowupView(f, 'today', localToday)) && <button type="button" onClick={() => { setActiveSubTab('followups'); setFollowupView('overdue'); }} className="w-full rounded-xl border border-amber-300 bg-amber-50 p-3 text-left text-sm font-semibold text-amber-900">
        Follow-up alert: {followups.filter(f => matchesFollowupView(f, 'overdue', localToday)).length} overdue · {followups.filter(f => matchesFollowupView(f, 'today', localToday)).length} due today
      </button>}
      {/* Primary CRM sections */}
      <div role="tablist" aria-label="Sales activity sections" className="grid grid-cols-4 gap-1.5 border-b border-slate-200 pb-3">
        {[
          { id: 'calls', label: 'Calls', icon: Phone },
          { id: 'visits', label: 'Visits', icon: MapPin },
          { id: 'analytics', label: 'Analytics', icon: Target },
          { id: 'customer360', label: 'Customer 360', icon: Store }
        ].map(tab => <button key={tab.id} type="button" role="tab" aria-selected={activeSubTab === tab.id} aria-pressed={activeSubTab === tab.id} data-selected={activeSubTab === tab.id} onClick={() => setActiveSubTab(tab.id as any)} className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[10px] font-bold transition sm:flex-row sm:gap-2 sm:px-3 sm:text-xs ${activeSubTab === tab.id ? 'bg-slate-900 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
          <tab.icon className="h-4 w-4 shrink-0" /><span className="truncate">{tab.label}</span>
        </button>)}
      </div>

      {activeSubTab === 'customer360' && <div className="space-y-3">{customer360.length === 0 ? <p className="p-4 text-slate-500">No customers in your assigned scope.</p> : customer360.map(entry => <details key={entry.customer.id} className="rounded-xl border border-slate-200 bg-white p-4">
        <summary className="cursor-pointer font-bold">{entry.customer.shopName || entry.customer.fullName} · {entry.customer.mobile}</summary>
        <p className="mt-2 text-xs text-slate-500">Activity is linked using Customer ID. Unlinked historical activity remains in its register.</p>
        {['orders', 'enquiries', 'calls', 'visits', 'opportunities', 'followups'].map(kind => <div key={kind} className="mt-3"><h4 className="text-sm font-bold capitalize">{kind} ({entry[kind].length})</h4>{entry[kind].map((row: any) => <div key={row.id} className="border-b border-slate-100 py-1 text-xs">{row.title || row.purpose || row.stage || row.orderStatus || row.status || kind} · {row.timestamp || row.createdAt || row.date} {kind === 'orders' && <a className="text-blue-700 underline" href={`#order-detail/${encodeURIComponent(row.masterOrderId || row.id)}`}>#{row.masterOrderId || row.id}</a>}</div>)}</div>)}
      </details>)}<section className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="text-sm font-black text-slate-900">Saved CRM Contacts ({crmContacts.length})</h3>{crmContacts.length === 0 ? <p className="mt-2 text-xs text-slate-500">New contacts entered in calls and visits will appear here for reuse.</p> : <div className="mt-2 divide-y divide-slate-100">{crmContacts.map(contact => <div key={contact.id} className="py-2 text-xs"><div className="font-bold text-slate-900">{contact.shopName}</div><div className="text-slate-600">{[contact.contactPerson, contact.mobileNumber, contact.area, contact.city, contact.state].filter(Boolean).join(' · ') || 'No extra contact details'}</div><div className="mt-1 text-slate-500">Calls {calls.filter(row => row.customerId === contact.id).length} · Visits {visits.filter(row => row.customerId === contact.id).length}</div></div>)}</div>}</section></div>}

      {/* Sub-tab 1: Calling Register */}
      {activeSubTab === 'calls' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-black text-slate-900">Calling Register</h3>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[1510px] table-fixed border-collapse text-left text-xs">
              <colgroup>
                <col className="w-[220px]" />
                <col className="w-[145px]" />
                <col className="w-[145px]" />
                <col className="w-[150px]" />
                <col className="w-[150px]" />
                <col className="w-[180px]" />
                <col className="w-[180px]" />
                <col className="w-[130px]" />
                <col className="w-[200px]" />
                <col className="w-[100px]" />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-slate-700">
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Shop / Customer</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Mobile Number</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">City / State</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Purpose</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Outcome</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Product Interest</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Logged By</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Date &amp; Time</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calls.length === 0 ? <tr><td colSpan={9} className="px-4 py-6 text-center text-slate-400">No call records found.</td></tr> : calls.map(c => <tr key={c.id} className="h-14 hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-3 font-bold text-slate-900"><span className="block max-w-[205px] truncate" title={c.shopName}>{c.shopName}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600">{c.mobileNumber || '—'}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600">{[c.city, c.state].filter(Boolean).join(', ') || '—'}</td>
                  <td className="whitespace-nowrap px-3 py-3 font-semibold text-blue-700"><span className="block max-w-[135px] truncate" title={c.purpose}>{c.purpose}</span></td>
                  <td className="whitespace-nowrap px-3 py-3"><span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">{normalizeCallOutcome(c.outcome)}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600"><span className="block max-w-[165px] truncate" title={c.productInterest || '—'}>{c.productInterest || '—'}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600"><span className="block max-w-[115px] truncate" title={c.userName}>{c.userName || '—'}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-500">{new Date(c.timestamp).toLocaleString('en-IN')}</td>
                  <td className="whitespace-nowrap px-3 py-3"><div className="flex items-center gap-1">
                    <button type="button" onClick={() => { setEditingCallId(c.id); setCallForm({ ...createCallForm(), customerId: c.customerId || '', shopName: c.shopName || '', mobileNumber: c.mobileNumber || '', city: c.city || '', state: c.state || '', purpose: c.purpose || '', outcome: normalizeCallOutcome(c.outcome), notes: c.notes || '', productInterestRows: splitInterestRows(c.productInterest), nextFollowUpDate: c.nextFollowUpDate || '' }); setShowCallModal(true); }} aria-label="Edit call" className="rounded-lg p-2 text-blue-700 hover:bg-blue-50"><Pencil className="h-4 w-4" /></button>
                    <button type="button" onClick={() => void deleteActivity('calls', c.id)} aria-label="Delete call" className="rounded-lg p-2 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                  </div></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Shop Visit Register */}
      {activeSubTab === 'visits' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-sm font-black text-slate-900">Shop Visit Register</h3>
            <button onClick={() => setShowVisitModal(true)} className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white"><Plus className="h-3.5 w-3.5" /> Log Visit</button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[1600px] table-fixed border-collapse text-left text-xs">
              <colgroup>
                <col className="w-[175px]" />
                <col className="w-[135px]" />
                <col className="w-[135px]" />
                <col className="w-[180px]" />
                <col className="w-[140px]" />
                <col className="w-[150px]" />
                <col className="w-[220px]" />
                <col className="w-[130px]" />
                <col className="w-[180px]" />
                <col className="w-[130px]" />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-slate-700">
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Shop Name</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Contact Person</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Mobile Number</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Area / City / State</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Purpose</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Response</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Notes / Instructions</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Sales Rep</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Date &amp; Time</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Photo / Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visits.length === 0 ? <tr><td colSpan={10} className="px-4 py-6 text-center text-slate-400">No shop visits recorded.</td></tr> : visits.map(v => <tr key={v.id} className="h-14 hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-3 font-bold text-slate-900"><span className="block max-w-[175px] truncate" title={v.shopName}>{v.shopName}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600"><span className="block max-w-[135px] truncate" title={v.contactPerson || '—'}>{v.contactPerson || '—'}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600">{v.mobileNumber || '—'}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600"><span className="block max-w-[155px] truncate" title={[v.area, v.city, v.state].filter(Boolean).join(', ')}>{[v.area, v.city, v.state].filter(Boolean).join(', ') || '—'}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 font-semibold text-violet-700"><span className="block max-w-[125px] truncate" title={v.purpose}>{v.purpose}</span></td>
                  <td className="whitespace-nowrap px-3 py-3"><div className="flex max-w-[145px] flex-col items-start gap-1"><span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">{v.response || '—'}</span>{v.interestStatus && <span className="text-[10px] text-slate-600">{v.interestStatus} · {v.orderStatus || 'Order unknown'}</span>}{v.nextVisitRequired === 'Yes' && <span className="text-[10px] font-bold text-amber-700">Next visit needed</span>}</div></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600"><span className="block max-w-[205px] truncate" title={[v.productInterest && `Products: ${v.productInterest}`, v.notes].filter(Boolean).join(' · ') || '—'}>{[v.productInterest, v.notes].filter(Boolean).join(' · ') || '—'}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600"><span className="block max-w-[115px] truncate" title={v.userName || '—'}>{v.userName || '—'}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-500">{new Date(v.timestamp).toLocaleString('en-IN')}</td>
                  <td className="whitespace-nowrap px-3 py-3"><div className="flex items-center gap-1">
                    {v.photoUrl && <a href={v.photoUrl} target="_blank" rel="noreferrer" className="rounded-lg px-2 py-1 text-blue-700 underline">Photo</a>}
                    <button type="button" onClick={() => { setEditingVisitId(v.id); setVisitForm({ ...createVisitForm(), customerId: v.customerId || '', shopName: v.shopName || '', contactPerson: v.contactPerson || '', mobileNumber: v.mobileNumber || '', city: v.city || '', state: v.state || '', area: v.area || '', purpose: v.purpose || '', response: v.response || 'Positive', interestStatus: v.interestStatus || 'Interested', orderStatus: v.orderStatus || (v.response === 'Order Placed' ? 'Placed' : 'Not Placed'), nextVisitRequired: v.nextVisitRequired || 'No', conversationQuality: v.conversationQuality || 'Good', notes: v.notes || '', photoUrl: v.photoUrl || '', productInterestRows: splitInterestRows(v.productInterest), followUpDate: v.followUpDate || '', gpsLocation: v.gpsLocation || null }); setCameraError(''); setShowVisitModal(true); }} aria-label="Edit shop visit" className="rounded-lg p-2 text-blue-700 hover:bg-blue-50"><Pencil className="h-4 w-4" /></button>
                    <button type="button" onClick={() => void deleteActivity('visits', v.id)} aria-label="Delete shop visit" className="rounded-lg p-2 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                  </div></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 5: Follow-up Center */}
      {activeSubTab === 'followups' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900">Follow-up Center</h3>
            <button onClick={() => setShowFollowupModal(true)} className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white"><Calendar className="h-3.5 w-3.5" /> Schedule Follow-up</button>
          </div>
          <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filter follow-ups by due date">
            {(['all', 'overdue', 'today', 'upcoming'] as const).map(view => <button key={view} type="button" onClick={() => setFollowupView(view)} aria-pressed={followupView === view} className={`rounded-lg px-3 py-1.5 text-xs font-bold border ${followupView === view ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'}`}>{view.charAt(0).toUpperCase() + view.slice(1)} ({followups.filter(f => matchesFollowupView(f, view, localToday)).length})</button>)}
          </div>
          <div className="space-y-3">
            {filteredFollowups.length === 0 ? <div className="p-6 text-center text-slate-400">No follow-ups in this category.</div> : filteredFollowups.map(f => <div key={f.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="col-span-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2">
                <div className="col-start-1 row-start-1 flex min-w-0 flex-wrap items-center gap-2">
                  <span className="truncate font-bold text-slate-900">{f.shopName}</span>
                  <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">{f.type}</span>
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${isClosedFollowup(f.status) ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{f.status}</span>
                </div>
                <div className="col-span-2 row-start-2 mt-1 truncate text-xs text-slate-600">{f.title}{f.description ? ` — ${f.description}` : ''}</div>
                <div className="col-start-2 row-start-1 text-right text-[11px] font-semibold text-slate-500">Due {f.dueDate}</div>
              </div>
              {!isClosedFollowup(f.status) && <div className="col-span-2 flex flex-wrap items-center gap-2"><input type="date" aria-label={`Reschedule ${f.shopName}`} value={rescheduleDates[f.id] || ''} onChange={e => setRescheduleDates(prev => ({ ...prev, [f.id]: e.target.value }))} className="rounded border border-slate-300 p-2 text-xs" /><button type="button" onClick={() => void handleReschedule(f.id)} className="rounded bg-blue-100 px-3 py-2 text-xs font-bold text-blue-900">Reschedule</button></div>}
              {f.history?.length > 0 && <details className="text-xs text-slate-500"><summary>Change history ({f.history.length})</summary>{f.history.map((entry: any, index: number) => <div key={index}>{entry.previousDueDate} → {entry.dueDate} · {entry.status} · {entry.actorName || entry.actorId} · {entry.timestamp}</div>)}</details>}
              {!isClosedFollowup(f.status) && <button onClick={() => void handleCompleteFollowup(f.id)} className="col-span-2 inline-flex w-fit items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500">
                <Check className="h-4 w-4" /> Complete
              </button>}
            </div>)}
          </div>
        </div>
      )}

      {/* Sub-tab 7: Analytics & Targets */}
      {activeSubTab === 'analytics' && (
        <div className="space-y-4">
          <label className="flex items-center gap-2 text-sm font-bold">Analytics month (IST)<input type="month" value={analyticsMonth} onChange={e => { setAnalyticsMonth(e.target.value); setSelectedCallOutcome(null); }} className="rounded border border-slate-300 p-2" /></label>
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm">This month: {analytics?.monthly?.calls ?? 0} calls · {analytics?.monthly?.visits ?? 0} visits · {analytics?.monthly?.orders ?? 0} orders
            <div className="mt-2">{analytics?.targets?.map((target: any) => <div key={target.id}>{target.name} · Monthly target: {target.monthlyTarget ?? 'Not recorded'} {(isSalesHead || ['MAIN_ADMIN', 'ADMIN'].includes(currentUser?.role)) && <span className="ml-2 inline-flex gap-2"><input type="number" min="0" aria-label={`Target for ${target.name}`} value={targetDrafts[target.id] ?? target.monthlyTarget ?? ''} onChange={e => setTargetDrafts(prev => ({ ...prev, [target.id]: e.target.value }))} className="w-24 rounded border border-slate-300 p-1" /><button type="button" onClick={() => void handleUpdateTarget(target.id, target.monthlyTarget)} className="rounded bg-blue-100 px-2 text-blue-900">Save target</button></span>}</div>)}</div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
              <div className="text-xs font-semibold text-slate-500">Total Calls</div>
              <div className="mt-2 text-2xl font-black text-blue-700">{analytics?.totalCalls ?? calls.length}</div>
            </div>
            <button type="button" aria-pressed={selectedCallOutcome === 'CONNECTED'} onClick={() => setSelectedCallOutcome(prev => prev === 'CONNECTED' ? null : 'CONNECTED')} className={`rounded-2xl border p-4 text-left shadow-sm transition sm:p-5 ${selectedCallOutcome === 'CONNECTED' ? 'border-emerald-700 bg-emerald-50 ring-2 ring-emerald-600' : 'border-slate-200 bg-white hover:border-emerald-400'}`}>
              <div className="text-xs font-semibold text-slate-500">Connected Calls</div>
              <div className="mt-2 text-2xl font-black text-emerald-700">{analytics?.connectedCalls ?? calls.filter(call => isConnectedCallOutcome(call.outcome)).length}</div>
            </button>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
              <div className="text-xs font-semibold text-slate-500">Shop Visits</div>
              <div className="mt-2 text-2xl font-black text-violet-700">{analytics?.totalVisits ?? visits.length}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
              <div className="text-xs font-semibold text-slate-500">Productive Visits</div>
              <div className="mt-2 text-2xl font-black text-indigo-700">{analytics?.productiveVisits ?? 0}</div>
            </div>
          </div>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="text-sm font-black text-slate-900">Call Outcomes</h3>
              {selectedCallOutcome && <button type="button" onClick={() => setSelectedCallOutcome(null)} className="text-xs font-bold text-blue-700 underline">Clear selection</button>}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CALL_OUTCOME_OPTIONS.map((outcome, index) => {
                const count = calls.filter(call => normalizeCallOutcome(call.outcome) === outcome).length;
                const selected = selectedCallOutcome === outcome;
                const colors = ['text-emerald-700', 'text-rose-700', 'text-blue-700', 'text-slate-700', 'text-amber-700', 'text-orange-700', 'text-violet-700', 'text-slate-700'];
                return <button key={outcome} type="button" aria-pressed={selected} onClick={() => setSelectedCallOutcome(prev => prev === outcome ? null : outcome)} className={`rounded-xl border p-3 text-left transition ${selected ? 'border-blue-700 bg-blue-50 ring-2 ring-blue-600' : 'border-slate-200 bg-slate-50 hover:bg-slate-100'}`}>
                  <span className="block text-[11px] font-semibold text-slate-600">{outcome}</span>
                  <span className={`mt-1 block text-xl font-black ${colors[index]}`}>{count}</span>
                </button>;
              })}
            </div>
            {selectedCallOutcome && <div className="mt-4 border-t border-slate-200 pt-4">
              <h4 className="mb-2 text-sm font-bold text-slate-900">{selectedCallOutcome === 'CONNECTED' ? 'Connected Calls' : selectedCallOutcome} · {selectedCallOutcome === 'CONNECTED' ? calls.filter(call => isConnectedCallOutcome(call.outcome)).length : calls.filter(call => normalizeCallOutcome(call.outcome) === selectedCallOutcome).length}</h4>
              <div className="space-y-2">
                {calls.filter(call => selectedCallOutcome === 'CONNECTED' ? isConnectedCallOutcome(call.outcome) : normalizeCallOutcome(call.outcome) === selectedCallOutcome).length === 0
                  ? <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">No calls match this outcome.</p>
                  : calls.filter(call => selectedCallOutcome === 'CONNECTED' ? isConnectedCallOutcome(call.outcome) : normalizeCallOutcome(call.outcome) === selectedCallOutcome).map(call => <article key={call.id} className="grid grid-cols-1 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-slate-900">{call.shopName || 'Unnamed shop'} <span className="ml-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">{normalizeCallOutcome(call.outcome)}</span></div>
                      <div className="mt-1 text-xs text-slate-600">{[call.mobileNumber, [call.city, call.state].filter(Boolean).join(', '), call.purpose, call.productInterest].filter(Boolean).join(' · ') || 'No additional call details'}</div>
                      {call.notes && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">{call.notes}</p>}
                    </div>
                    <time className="text-xs text-slate-500 sm:text-right">{call.timestamp ? new Date(call.timestamp).toLocaleString('en-IN') : 'Date not recorded'}</time>
                  </article>)}
              </div>
            </div>}
          </section>
        </div>
      )}

      {/* Modals for Log Call, Shop Visit, Prospect, Opportunity, Followup */}
      {showCallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-black text-slate-900">{editingCallId ? 'Edit Call' : 'Log New Call'}</h3>
            <form onSubmit={handleCreateCall} className="mt-4 space-y-4">
              <label className="block text-xs font-bold">Next follow-up date (optional)<input type="date" value={callForm.nextFollowUpDate} onChange={e => setCallForm({ ...callForm, nextFollowUpDate: e.target.value })} className="mt-1 w-full rounded border border-slate-300 p-2" /></label>
              <label className="block text-xs font-bold">Link Customer (optional)<select value={callForm.customerId} onChange={e => { const id = e.target.value; const customer = customer360.find(entry => entry.customer.id === id)?.customer; const contact = crmContacts.find(entry => entry.id === id); const linked = customer || contact; setCallForm({ ...callForm, customerId: id, ...(linked ? { shopName: linked.shopName || linked.fullName || '', mobileNumber: linked.mobileNumber || linked.mobile || '', city: linked.city || '', state: linked.state || '' } : {}) }); }} className="mt-1 w-full rounded border border-slate-300 p-2"><option value="">New / unlinked contact</option><optgroup label="Existing customers">{customer360.map(entry => <option key={entry.customer.id} value={entry.customer.id}>{entry.customer.shopName || entry.customer.fullName}</option>)}</optgroup><optgroup label="Saved CRM contacts">{crmContacts.map(contact => <option key={contact.id} value={contact.id}>{contact.shopName}{contact.mobileNumber ? ` · ${contact.mobileNumber}` : ''}</option>)}</optgroup></select></label>
              <div><label className="text-xs font-bold text-slate-700">Shop / Customer Name *</label><input required value={callForm.shopName} onChange={e => setCallForm({ ...callForm, shopName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="Enter shop or customer name" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Mobile Number</label><input type="tel" inputMode="numeric" autoComplete="tel" value={callForm.mobileNumber} onChange={e => setCallForm({ ...callForm, mobileNumber: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="Mobile number" /></div>
                <div><label className="text-xs font-bold text-slate-700">Purpose *</label><select required value={callForm.purpose} onChange={e => setCallForm({ ...callForm, purpose: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>New Inquiry</option><option>Follow-up</option><option>Payment Reminder</option><option>Order Related</option><option>Inquiry Related</option><option>Complaint</option><option>General</option></select></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <IndiaStateCityFields state={callForm.state} city={callForm.city} onStateChange={state => setCallForm({ ...callForm, state, city: '' })} onCityChange={city => setCallForm({ ...callForm, city })} stateInputClassName="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" cityInputClassName="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" labelClassName="text-xs font-bold text-slate-700" stateRequired={false} cityRequired={false} />
              </div>
              <div><label className="text-xs font-bold text-slate-700">Outcome</label><select value={callForm.outcome} onChange={e => setCallForm({ ...callForm, outcome: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">{CALL_OUTCOME_OPTIONS.map(outcome => <option key={outcome} value={outcome}>{outcome}</option>)}</select></div>
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700">Product Interest</div>
                {callForm.productInterestRows.map((product, index) => <div key={index} className="flex items-start gap-2"><textarea rows={2} value={product} onChange={e => setCallForm({ ...callForm, productInterestRows: callForm.productInterestRows.map((row, rowIndex) => rowIndex === index ? e.target.value : row) })} className="min-h-14 w-full resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder={index === 0 ? 'Add product(s) the customer is interested in' : 'Additional product interest'} aria-label={`Product interest ${index + 1}`} />{callForm.productInterestRows.length > 1 && <button type="button" onClick={() => setCallForm({ ...callForm, productInterestRows: callForm.productInterestRows.filter((_, rowIndex) => rowIndex !== index) })} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600" aria-label={`Remove product interest ${index + 1}`}>Remove</button>}</div>)}
                <button type="button" onClick={() => setCallForm({ ...callForm, productInterestRows: [...callForm.productInterestRows, ''] })} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800">+ Add product</button>
              </div>
              <div><label className="text-xs font-bold text-slate-700">Notes</label><textarea rows={3} value={callForm.notes} onChange={e => setCallForm({ ...callForm, notes: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCallModal(false)} data-theme-button="danger" className="rounded-xl border border-rose-700 bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700">Cancel</button>
                <button type="submit" className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white">{editingCallId ? 'Save Changes' : 'Save Call'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showVisitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-black text-slate-900">Log Shop Visit</h3>
            <form onSubmit={handleCreateVisit} className="mt-4 space-y-4">
              <label className="block text-xs font-bold">Next follow-up date (optional)<input type="date" value={visitForm.followUpDate} onChange={e => setVisitForm({ ...visitForm, followUpDate: e.target.value })} className="mt-1 w-full rounded border border-slate-300 p-2" /></label>
              <label className="block text-xs font-bold">Link Customer (optional)<select value={visitForm.customerId} onChange={e => { const id = e.target.value; const customer = customer360.find(entry => entry.customer.id === id)?.customer; const contact = crmContacts.find(entry => entry.id === id); const linked = customer || contact; setVisitForm({ ...visitForm, customerId: id, ...(linked ? { shopName: linked.shopName || linked.fullName || '', mobileNumber: linked.mobileNumber || linked.mobile || '', contactPerson: linked.contactPerson || '', city: linked.city || '', state: linked.state || '', area: linked.area || '' } : {}) }); }} className="mt-1 w-full rounded border border-slate-300 p-2"><option value="">New / unlinked contact</option><optgroup label="Existing customers">{customer360.map(entry => <option key={entry.customer.id} value={entry.customer.id}>{entry.customer.shopName || entry.customer.fullName}</option>)}</optgroup><optgroup label="Saved CRM contacts">{crmContacts.map(contact => <option key={contact.id} value={contact.id}>{contact.shopName}{contact.mobileNumber ? ` · ${contact.mobileNumber}` : ''}</option>)}</optgroup></select></label>
              <div><label className="text-xs font-bold text-slate-700">Shop Name *</label><input required value={visitForm.shopName} onChange={e => setVisitForm({ ...visitForm, shopName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="Enter shop name" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Contact Person</label><input value={visitForm.contactPerson} onChange={e => setVisitForm({ ...visitForm, contactPerson: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-bold text-slate-700">Mobile Number</label><input type="tel" inputMode="numeric" autoComplete="tel" value={visitForm.mobileNumber} onChange={e => setVisitForm({ ...visitForm, mobileNumber: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="Mobile number" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <IndiaStateCityFields state={visitForm.state} city={visitForm.city} onStateChange={state => setVisitForm({ ...visitForm, state, city: '' })} onCityChange={city => setVisitForm({ ...visitForm, city })} stateInputClassName="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" cityInputClassName="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" labelClassName="text-xs font-bold text-slate-700" stateRequired={false} cityRequired={false} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Area / Location *</label><input required value={visitForm.area} onChange={e => setVisitForm({ ...visitForm, area: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-bold text-slate-700">Purpose</label><select value={visitForm.purpose} onChange={e => setVisitForm({ ...visitForm, purpose: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>Shop Visit</option><option>New Inquiry</option><option>Follow-up</option><option>Payment Reminder</option><option>Order Related</option><option>General</option></select></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Response</label><select value={visitForm.response} onChange={e => setVisitForm({ ...visitForm, response: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>Positive</option><option>Neutral</option><option>Negative</option><option>Order Placed</option><option>Sample Given</option></select></div>
                <div><label className="text-xs font-bold text-slate-700">Interest</label><select value={visitForm.interestStatus} onChange={e => setVisitForm({ ...visitForm, interestStatus: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>Interested</option><option>Not Interested</option></select></div>
                <div><label className="text-xs font-bold text-slate-700">Order Status</label><select value={visitForm.orderStatus} onChange={e => setVisitForm({ ...visitForm, orderStatus: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>Not Placed</option><option>Placed</option></select></div>
                <div><label className="text-xs font-bold text-slate-700">Next Visit</label><select value={visitForm.nextVisitRequired} onChange={e => setVisitForm({ ...visitForm, nextVisitRequired: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>No</option><option>Yes</option></select></div>
                <div className="col-span-2"><label className="text-xs font-bold text-slate-700">Conversation Quality</label><select value={visitForm.conversationQuality} onChange={e => setVisitForm({ ...visitForm, conversationQuality: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>Good</option><option>Average</option><option>Difficult</option></select></div>
              </div>
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700">Product Interest</div>
                {visitForm.productInterestRows.map((product, index) => <div key={index} className="flex items-start gap-2"><textarea rows={2} value={product} onChange={e => setVisitForm({ ...visitForm, productInterestRows: visitForm.productInterestRows.map((row, rowIndex) => rowIndex === index ? e.target.value : row) })} className="min-h-14 w-full resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder={index === 0 ? 'Add products discussed or requested' : 'Additional product interest'} aria-label={`Product interest ${index + 1}`} />{visitForm.productInterestRows.length > 1 && <button type="button" onClick={() => setVisitForm({ ...visitForm, productInterestRows: visitForm.productInterestRows.filter((_, rowIndex) => rowIndex !== index) })} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600" aria-label={`Remove product interest ${index + 1}`}>Remove</button>}</div>)}
                <button type="button" onClick={() => setVisitForm({ ...visitForm, productInterestRows: [...visitForm.productInterestRows, ''] })} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800">+ Add product</button>
              </div>
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-bold text-slate-700">Live shop photo with GPS stamp *</div>
                <p className="text-[11px] text-slate-500">Use the live camera. Gallery uploads are not available. Current location and capture time are stamped on the photo.</p>
                {!visitForm.photoUrl && <video ref={cameraVideoRef} autoPlay playsInline muted className={`w-full max-h-64 rounded-lg bg-slate-900 object-contain ${cameraReady ? '' : 'hidden'}`} />}
                {visitForm.photoUrl && <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-lg">
                  <img src={visitForm.photoUrl} alt="Shop visit photo with HOC Light visit details stamped into the image" className="block max-h-64 max-w-full w-auto" />
                  {visitForm.gpsLocation && <iframe title="Non-interactive Google Maps preview centered on the captured visit location" aria-hidden="true" tabIndex={-1} src={`https://maps.google.com/maps?q=${visitForm.gpsLocation.latitude},${visitForm.gpsLocation.longitude}&z=14&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="pointer-events-none absolute bottom-0 right-0 aspect-square w-[43%] select-none rounded-bl-md border-2 border-slate-900 bg-slate-700" />}
                </div>}
                {!visitForm.photoUrl && !cameraReady && <button type="button" onClick={() => void startVisitCamera()} className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"><Camera className="h-4 w-4" /> Attach Selfie</button>}
                {cameraReady && !visitForm.photoUrl && <button type="button" onClick={captureVisitPhoto} className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"><Camera className="h-4 w-4" /> Capture & Attach Selfie</button>}
                {(visitForm.gpsLocation || visitForm.photoUrl) && <div className="flex items-center justify-between gap-3 pt-1">
                  {visitForm.gpsLocation ? <a className="inline-flex text-xs font-semibold text-blue-700 underline" href={visitForm.gpsLocation.mapUrl} target="_blank" rel="noreferrer">Open Google Maps</a> : <span />}
                  {visitForm.photoUrl && <button type="button" onClick={() => { setVisitForm(prev => ({ ...prev, photoUrl: '', gpsLocation: null })); setCameraError(''); }} className="ml-auto rounded-lg border border-violet-300 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-800 shadow-sm">Retake live photo</button>}
                </div>}
                {cameraError && <p role="alert" className="text-xs font-semibold text-rose-700">{cameraError}</p>}
              </div>
              <div><label className="text-xs font-bold text-slate-700">Notes / Discussion</label><textarea rows={3} value={visitForm.notes} onChange={e => setVisitForm({ ...visitForm, notes: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => { stopVisitCamera(); setShowVisitModal(false); setEditingVisitId(null); }} data-theme-button="danger" className="rounded-xl border border-rose-700 bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700">Cancel</button>
                <button type="submit" className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white">{editingVisitId ? 'Save Changes' : 'Save Visit'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showFollowupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-black text-slate-900">Schedule Follow-up</h3>
            <form onSubmit={handleCreateFollowup} className="mt-4 space-y-4">
              <label className="block text-xs font-bold">Link Customer (optional)<select value={followupForm.customerId} onChange={e => { const id = e.target.value; const customer = customer360.find(entry => entry.customer.id === id)?.customer; const contact = crmContacts.find(entry => entry.id === id); const linked = customer || contact; setFollowupForm({ ...followupForm, customerId: id, ...(linked ? { shopName: linked.shopName || linked.fullName || '' } : {}) }); }} className="mt-1 w-full rounded border border-slate-300 p-2"><option value="">Unlinked activity</option><optgroup label="Existing customers">{customer360.map(entry => <option key={entry.customer.id} value={entry.customer.id}>{entry.customer.shopName || entry.customer.fullName}</option>)}</optgroup><optgroup label="Saved CRM contacts">{crmContacts.map(contact => <option key={contact.id} value={contact.id}>{contact.shopName}{contact.mobileNumber ? ` · ${contact.mobileNumber}` : ''}</option>)}</optgroup></select></label>
              <div><label className="text-xs font-bold text-slate-700">Shop Name *</label><input required value={followupForm.shopName} onChange={e => setFollowupForm({ ...followupForm, shopName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Title / Purpose *</label><input required value={followupForm.title} onChange={e => setFollowupForm({ ...followupForm, title: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
                <div><label className="text-xs font-bold text-slate-700">Due Date *</label><input type="date" required value={followupForm.dueDate} onChange={e => setFollowupForm({ ...followupForm, dueDate: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              </div>
              <div><label className="text-xs font-bold text-slate-700">Description</label><textarea rows={3} value={followupForm.description} onChange={e => setFollowupForm({ ...followupForm, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowFollowupModal(false)} data-theme-button="danger" className="rounded-xl border border-rose-700 bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700">Cancel</button>
                <button type="submit" className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white">Schedule</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

