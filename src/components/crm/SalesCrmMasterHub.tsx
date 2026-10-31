import { indianDateKey, isClosedFollowup, matchesFollowupView } from '../../utils/followupUtils';
import React, { useState, useEffect } from 'react';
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
  FileDown, 
  Search, 
  ExternalLink, 
  RefreshCw, 
  Store, 
  UserPlus, 
  ArrowRight,
  Check,
  X,
  MessageSquare,
  Building,
  Target
} from 'lucide-react';
import { Customer } from '../../types';

export interface SalesCrmMasterHubProps {
  currentUser: any;
  isSalesHead?: boolean;
}

export const SalesCrmMasterHub: React.FC<SalesCrmMasterHubProps> = ({ currentUser, isSalesHead = false }) => {
  const [activeSubTab, setActiveSubTab] = useState<'calls' | 'visits' | 'prospects' | 'opportunities' | 'followups' | 'inactive' | 'analytics' | 'customer360'>('calls');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Data states
  const [calls, setCalls] = useDashboardSnapshotState<any[]>('sales-crm:calls', []);
  const [visits, setVisits] = useDashboardSnapshotState<any[]>('sales-crm:visits', []);
  const [prospects, setProspects] = useDashboardSnapshotState<any[]>('sales-crm:prospects', []);
  const [opportunities, setOpportunities] = useDashboardSnapshotState<any[]>('sales-crm:opportunities', []);
  const [followups, setFollowups] = useDashboardSnapshotState<any[]>('sales-crm:followups', []);
  const [followupView, setFollowupView] = useState<'all' | 'overdue' | 'today' | 'upcoming'>('all');
  const localToday = indianDateKey();
  const filteredFollowups = followups.filter(f => matchesFollowupView(f, followupView, localToday));
  const [inactiveCustomers, setInactiveCustomers] = useDashboardSnapshotState<Customer[]>('sales-crm:inactive-customers', []);
  const [inactiveDays, setInactiveDays] = useState(60);
  const [customer360, setCustomer360] = useDashboardSnapshotState<any[]>('sales-crm:customer-360', []);
  const [rescheduleDates, setRescheduleDates] = useState<Record<string, string>>({});
  const [targetDrafts, setTargetDrafts] = useState<Record<string, string>>({});
  const [analyticsMonth, setAnalyticsMonth] = useState(indianDateKey().slice(0, 7));
  const [analytics, setAnalytics] = useDashboardSnapshotState<any>('sales-crm:analytics', null);

  // Modals & form state
  const [showCallModal, setShowCallModal] = useState(false);
  const [showVisitModal, setShowVisitModal] = useState(false);
  const [showProspectModal, setShowProspectModal] = useState(false);
  const [showOppModal, setShowOppModal] = useState(false);
  const [showFollowupModal, setShowFollowupModal] = useState(false);

  // Form inputs
  const [callForm, setCallForm] = useState({ customerId: '', shopName: '', contactPerson: '', purpose: 'New Inquiry', outcome: 'Connected - Interested', notes: '', productInterest: '', nextFollowUpDate: '' });
  const [visitForm, setVisitForm] = useState({ customerId: '', shopName: '', contactPerson: '', area: '', purpose: 'Shop Visit', response: 'Positive', notes: '', photoUrl: '', productInterest: '', followUpDate: '' });
  const [prospectForm, setProspectForm] = useState({ fullName: '', shopName: '', mobile: '', area: '', city: 'Surat', businessType: 'Retailer', notes: '', priority: 'Warm' });
  const [oppForm, setOppForm] = useState({ customerId: '', shopName: '', stage: 'New', priority: 'Warm', estimatedValue: 50000, lostReason: '' });
  const [followupForm, setFollowupForm] = useState({ customerId: '', title: '', shopName: '', dueDate: indianDateKey(), type: 'call', description: '' });

  const loadCrmData = async () => {
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const headers = { Authorization: `Bearer ${token}` };

      const [cRes, vRes, pRes, oRes, fRes, iRes, aRes] = await Promise.all([
        fetch('/api/crm/calls', { headers }),
        fetch('/api/crm/visits', { headers }),
        fetch('/api/crm/prospects', { headers }),
        fetch('/api/crm/opportunities', { headers }),
        fetch('/api/crm/followups', { headers }),
        fetch(`/api/crm/inactive-customers?days=${inactiveDays}`, { headers }),
        fetch(`/api/crm/analytics?month=${analyticsMonth}`, { headers })
      ]);

      const [cData, vData, pData, oData, fData, iData, aData] = await Promise.all([
        cRes.json(), vRes.json(), pRes.json(), oRes.json(), fRes.json(), iRes.json(), aRes.json()
      ]);

      if (cRes.ok) setCalls(cData.calls || []);
      if (vRes.ok) setVisits(vData.visits || []);
      if (pRes.ok) setProspects(pData.prospects || []);
      if (oRes.ok) setOpportunities(oData.opportunities || []);
      if (fRes.ok) setFollowups(fData.followups || []);
      if (iRes.ok) setInactiveCustomers(iData.customers || []);
      if (aRes.ok) setAnalytics(aData);
      const customerRes = await fetch('/api/crm/customer-360', { headers });
      if (customerRes.ok) setCustomer360((await customerRes.json()).customers || []);
      const failed = [cRes, vRes, pRes, oRes, fRes, iRes, aRes].find(response => !response.ok);
      if (failed) throw new Error(`CRM data request failed (${failed.status}).`);

    } catch (err: any) {
      setError(err?.message || 'Failed to load CRM data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCrmData();
  }, [inactiveDays, analyticsMonth]);

  const handleCreateCall = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch('/api/crm/calls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(callForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to log call.');
      setSuccessMsg('Call logged successfully.');
      setShowCallModal(false);
      setCallForm({ customerId: '', shopName: '', contactPerson: '', purpose: 'New Inquiry', outcome: 'Connected - Interested', notes: '', productInterest: '', nextFollowUpDate: '' });
      void loadCrmData();
    } catch (err: any) {
      setError(err?.message || 'Failed to log call.');
    }
  };

  const handleCreateVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch('/api/crm/visits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(visitForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to log shop visit.');
      setSuccessMsg('Shop visit logged successfully.');
      setShowVisitModal(false);
      setVisitForm({ customerId: '', shopName: '', contactPerson: '', area: '', purpose: 'Shop Visit', response: 'Positive', notes: '', photoUrl: '', productInterest: '', followUpDate: '' });
      void loadCrmData();
    } catch (err: any) {
      setError(err?.message || 'Failed to log shop visit.');
    }
  };

  const handleCreateProspect = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch('/api/crm/prospects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(prospectForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add prospect.');
      setSuccessMsg('Prospect added successfully.');
      setShowProspectModal(false);
      setProspectForm({ fullName: '', shopName: '', mobile: '', area: '', city: 'Surat', businessType: 'Retailer', notes: '', priority: 'Warm' });
      void loadCrmData();
    } catch (err: any) {
      setError(err?.message || 'Failed to add prospect.');
    }
  };

  const handleConvertProspect = async (id: string) => {
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch(`/api/crm/prospects/${id}/convert`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to convert prospect.');
      setSuccessMsg('Prospect converted to Customer Master successfully!');
      void loadCrmData();
    } catch (err: any) {
      setError(err?.message || 'Failed to convert prospect.');
    }
  };

  const handleCreateOpportunity = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch('/api/crm/opportunities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(oppForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create opportunity.');
      setSuccessMsg('Opportunity created successfully.');
      setShowOppModal(false);
      setOppForm({ customerId: '', shopName: '', stage: 'New', priority: 'Warm', estimatedValue: 50000, lostReason: '' });
      void loadCrmData();
    } catch (err: any) {
      setError(err?.message || 'Failed to create opportunity.');
    }
  };

  const handleUpdateOppStage = async (id: string, newStage: string) => {
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch(`/api/crm/opportunities/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ stage: newStage })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update opportunity stage.');
      void loadCrmData();
    } catch (err: any) {
      setError(err?.message || 'Failed to update opportunity stage.');
    }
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

  const handleDownloadPdf = async (type: 'summary' | 'detailed') => {
    try {
      const token = localStorage.getItem('hoc_member_token') || '';
      const response = await fetch(`/api/reports/pdf?type=${type}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error('Unable to download CRM report.');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `HOC_Sales_CRM_${type}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error: any) { setError(error.message || 'Report download failed.'); }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner & Quick Actions */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-black tracking-tight text-slate-900">Sales Activity CRM Master</h2>
          <p className="text-xs text-slate-500">Manage calls, visits, prospects, opportunities, follow-ups & recovery tracking</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setShowCallModal(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-500">
            <Phone className="h-4 w-4" /> Log Call
          </button>
          <button onClick={() => setShowVisitModal(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-violet-500">
            <MapPin className="h-4 w-4" /> Shop Visit
          </button>
          <button onClick={() => setShowProspectModal(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-500">
            <UserPlus className="h-4 w-4" /> Add Prospect
          </button>
          <button onClick={() => setShowFollowupModal(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-500">
            <Calendar className="h-4 w-4" /> Follow-up
          </button>
          <button onClick={() => handleDownloadPdf('summary')} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100">
            <FileDown className="h-4 w-4 text-blue-600" /> A4 Summary PDF
          </button>
          <button onClick={() => handleDownloadPdf('detailed')} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100">
            <FileDown className="h-4 w-4 text-indigo-600" /> Detailed PDF
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800">{error}</div>}
      {successMsg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">{successMsg}</div>}

      {followups.some(f => matchesFollowupView(f, 'overdue', localToday) || matchesFollowupView(f, 'today', localToday)) && <button type="button" onClick={() => { setActiveSubTab('followups'); setFollowupView('overdue'); }} className="w-full rounded-xl border border-amber-300 bg-amber-50 p-3 text-left text-sm font-semibold text-amber-900">
        Follow-up alert: {followups.filter(f => matchesFollowupView(f, 'overdue', localToday)).length} overdue · {followups.filter(f => matchesFollowupView(f, 'today', localToday)).length} due today
      </button>}
      {activeSubTab === 'customer360' && <div className="space-y-3">{customer360.length === 0 ? <p className="p-4 text-slate-500">No customers in your assigned scope.</p> : customer360.map(entry => <details key={entry.customer.id} className="rounded-xl border border-slate-200 bg-white p-4">
        <summary className="cursor-pointer font-bold">{entry.customer.shopName || entry.customer.fullName} · {entry.customer.mobile}</summary>
        <p className="mt-2 text-xs text-slate-500">Activity is linked using Customer ID. Unlinked historical activity remains in its register.</p>
        {['orders', 'enquiries', 'calls', 'visits', 'opportunities', 'followups'].map(kind => <div key={kind} className="mt-3"><h4 className="text-sm font-bold capitalize">{kind} ({entry[kind].length})</h4>{entry[kind].map((row: any) => <div key={row.id} className="border-b border-slate-100 py-1 text-xs">{row.title || row.purpose || row.stage || row.orderStatus || row.status || kind} · {row.timestamp || row.createdAt || row.date} {kind === 'orders' && <a className="text-blue-700 underline" href={`#order-detail/${encodeURIComponent(row.masterOrderId || row.id)}`}>#{row.masterOrderId || row.id}</a>}</div>)}</div>)}
      </details>)}</div>}

      {/* Sub-tab navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'calls', label: `Calling Register (${calls.length})`, icon: Phone },
          { id: 'visits', label: `Shop Visits (${visits.length})`, icon: MapPin },
          { id: 'prospects', label: `Prospects (${prospects.length})`, icon: Users },
          { id: 'opportunities', label: `Opportunity Pipeline (${opportunities.length})`, icon: TrendingUp },
          { id: 'followups', label: `Follow-up Center (${followups.filter(f => f.status === 'Pending').length})`, icon: Calendar },
          { id: 'inactive', label: `Inactive Recovery (${inactiveCustomers.length})`, icon: AlertTriangle },
          { id: 'analytics', label: 'Analytics & Targets', icon: Target },
          { id: 'customer360', label: 'Customer 360', icon: Store }
        ].map(tab => <button key={tab.id} onClick={() => setActiveSubTab(tab.id as any)} className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${activeSubTab === tab.id ? 'bg-slate-900 text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
          <tab.icon className="h-4 w-4" />{tab.label}
        </button>)}
      </div>

      {/* Sub-tab 1: Calling Register */}
      {activeSubTab === 'calls' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900">Calling Register</h3>
            <button onClick={() => setShowCallModal(true)} className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white"><Plus className="h-3.5 w-3.5" /> Log New Call</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="p-3 font-bold">Shop / Customer Name</th>
                  <th className="p-3 font-bold">Contact Person</th>
                  <th className="p-3 font-bold">Purpose</th>
                  <th className="p-3 font-bold">Outcome</th>
                  <th className="p-3 font-bold">Product Interest</th>
                  <th className="p-3 font-bold">Logged By</th>
                  <th className="p-3 font-bold">Date & Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calls.length === 0 ? <tr><td colSpan={7} className="p-6 text-center text-slate-400">No call records found.</td></tr> : calls.map(c => <tr key={c.id} className="hover:bg-slate-50">
                  <td className="p-3 font-bold text-slate-900">{c.shopName}</td>
                  <td className="p-3 text-slate-600">{c.contactPerson || '—'}</td>
                  <td className="p-3 font-semibold text-blue-700">{c.purpose}</td>
                  <td className="p-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">{c.outcome}</span></td>
                  <td className="p-3 text-slate-600">{c.productInterest || '—'}</td>
                  <td className="p-3 text-slate-600">{c.userName}</td>
                  <td className="p-3 text-slate-500">{new Date(c.timestamp).toLocaleString()}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Shop Visit Register */}
      {activeSubTab === 'visits' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900">Shop Visit Register</h3>
            <button onClick={() => setShowVisitModal(true)} className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white"><Plus className="h-3.5 w-3.5" /> Log Visit</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="p-3 font-bold">Shop Name</th>
                  <th className="p-3 font-bold">Area / Location</th>
                  <th className="p-3 font-bold">Purpose</th>
                  <th className="p-3 font-bold">Response</th>
                  <th className="p-3 font-bold">Notes</th>
                  <th className="p-3 font-bold">Sales Rep</th>
                  <th className="p-3 font-bold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visits.length === 0 ? <tr><td colSpan={7} className="p-6 text-center text-slate-400">No shop visits recorded.</td></tr> : visits.map(v => <tr key={v.id} className="hover:bg-slate-50">
                  <td className="p-3 font-bold text-slate-900">{v.shopName}</td>
                  <td className="p-3 text-slate-600">{v.area}</td>
                  <td className="p-3 font-semibold text-violet-700">{v.purpose}</td>
                  <td className="p-3"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">{v.response}</span></td>
                  <td className="p-3 text-slate-600 truncate max-w-[200px]">{v.notes || '—'}</td>
                  <td className="p-3 text-slate-600">{v.userName}</td>
                  <td className="p-3 text-slate-500">{new Date(v.timestamp).toLocaleDateString()}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Prospect Management */}
      {activeSubTab === 'prospects' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900">Prospect Management</h3>
            <button onClick={() => setShowProspectModal(true)} className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"><UserPlus className="h-3.5 w-3.5" /> Add Prospect</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="p-3 font-bold">Shop Name</th>
                  <th className="p-3 font-bold">Contact Name</th>
                  <th className="p-3 font-bold">Mobile</th>
                  <th className="p-3 font-bold">Area</th>
                  <th className="p-3 font-bold">Priority</th>
                  <th className="p-3 font-bold">Stage</th>
                  <th className="p-3 font-bold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {prospects.length === 0 ? <tr><td colSpan={7} className="p-6 text-center text-slate-400">No prospects registered.</td></tr> : prospects.map(p => <tr key={p.id} className="hover:bg-slate-50">
                  <td className="p-3 font-bold text-slate-900">{p.shopName}</td>
                  <td className="p-3 text-slate-600">{p.fullName || '—'}</td>
                  <td className="p-3 font-mono text-slate-700">{p.mobile}</td>
                  <td className="p-3 text-slate-600">{p.area || p.city}</td>
                  <td className="p-3"><span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">{p.priority}</span></td>
                  <td className="p-3 font-semibold text-slate-700">{p.stage}</td>
                  <td className="p-3">
                    {p.stage !== 'Converted' ? <button onClick={() => void handleConvertProspect(p.id)} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-500">Convert to Customer</button> : <span className="text-[11px] font-bold text-emerald-600">Converted ✓</span>}
                  </td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 4: Opportunity Pipeline */}
      {activeSubTab === 'opportunities' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900">Opportunity Pipeline</h3>
            <button onClick={() => setShowOppModal(true)} className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white"><Plus className="h-3.5 w-3.5" /> New Opportunity</button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            {['New', 'Contacted', 'Interested', 'Follow-up', 'Enquiry/Order', 'Closed'].map(stage => {
              const stageOpps = opportunities.filter(o => o.stage === stage);
              return <div key={stage} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-700">{stage}</span>
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">{stageOpps.length}</span>
                </div>
                <div className="space-y-2.5">
                  {stageOpps.map(o => <div key={o.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                    <div className="font-bold text-slate-900">{o.shopName}</div>
                    <div className="mt-1 text-[11px] font-semibold text-emerald-600">Est: Rs. {Number(o.estimatedValue || 0).toLocaleString()}</div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-400">{o.priority}</span>
                      {stage !== 'Closed' && <select value={o.stage} onChange={e => void handleUpdateOppStage(o.id, e.target.value)} className="rounded border border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-700">
                        {['New', 'Contacted', 'Interested', 'Follow-up', 'Enquiry/Order', 'Closed'].map(s => <option key={s} value={s}>{s}</option>)}
                      </select>}
                    </div>
                  </div>)}
                </div>
              </div>;
            })}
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
            {filteredFollowups.length === 0 ? <div className="p-6 text-center text-slate-400">No follow-ups in this category.</div> : filteredFollowups.map(f => <div key={f.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{f.shopName}</span>
                  <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">{f.type}</span>
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${isClosedFollowup(f.status) ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{f.status}</span>
                </div>
                <div className="mt-1 text-xs text-slate-600">{f.title} — {f.description}</div>
                <div className="mt-1 text-[11px] font-semibold text-slate-400">Due Date: {f.dueDate}</div>
              </div>
              {!isClosedFollowup(f.status) && <div className="flex flex-wrap items-center gap-2"><input type="date" aria-label={`Reschedule ${f.shopName}`} value={rescheduleDates[f.id] || ''} onChange={e => setRescheduleDates(prev => ({ ...prev, [f.id]: e.target.value }))} className="rounded border border-slate-300 p-2 text-xs" /><button type="button" onClick={() => void handleReschedule(f.id)} className="rounded bg-blue-100 px-3 py-2 text-xs font-bold text-blue-900">Reschedule</button></div>}
              {f.history?.length > 0 && <details className="text-xs text-slate-500"><summary>Change history ({f.history.length})</summary>{f.history.map((entry: any, index: number) => <div key={index}>{entry.previousDueDate} → {entry.dueDate} · {entry.status} · {entry.actorName || entry.actorId} · {entry.timestamp}</div>)}</details>}
              {!isClosedFollowup(f.status) && <button onClick={() => void handleCompleteFollowup(f.id)} className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500">
                <Check className="h-4 w-4" /> Complete
              </button>}
            </div>)}
          </div>
        </div>
      )}

      {/* Sub-tab 6: Inactive Customer Recovery */}
      {activeSubTab === 'inactive' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-sm font-black text-slate-900">Inactive Customer Recovery</h3>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Inactivity Period:</span>
              <select value={inactiveDays} onChange={e => setInactiveDays(Number(e.target.value))} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700">
                <option value={30}>30 Days</option>
                <option value={60}>60 Days</option>
                <option value={90}>90 Days</option>
                <option value={180}>180 Days</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="p-3 font-bold">Shop Name</th>
                  <th className="p-3 font-bold">Contact Person</th>
                  <th className="p-3 font-bold">Mobile</th>
                  <th className="p-3 font-bold">City / Area</th>
                  <th className="p-3 font-bold">Assigned Sales Rep</th>
                  <th className="p-3 font-bold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {inactiveCustomers.length === 0 ? <tr><td colSpan={6} className="p-6 text-center text-slate-400">No inactive customers found for {inactiveDays} days.</td></tr> : inactiveCustomers.map(cust => <tr key={cust.id} className="hover:bg-slate-50">
                  <td className="p-3 font-bold text-slate-900">{cust.shopName}</td>
                  <td className="p-3 text-slate-600">{cust.fullName || '—'}</td>
                  <td className="p-3 font-mono text-slate-700">{cust.mobile}</td>
                  <td className="p-3 text-slate-600">{cust.city || 'Surat'}</td>
                  <td className="p-3 text-slate-600">{cust.assignedSalesRepName || 'Unassigned'}</td>
                  <td className="p-3">
                    <button onClick={() => { setCallForm(prev => ({ ...prev, shopName: cust.shopName })); setShowCallModal(true); }} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-500">
                      <Phone className="h-3 w-3" /> Call Recovery
                    </button>
                  </td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 7: Analytics & Targets */}
      {activeSubTab === 'analytics' && (
        <div className="space-y-4">
          <label className="flex items-center gap-2 text-sm font-bold">Analytics month (IST)<input type="month" value={analyticsMonth} onChange={e => setAnalyticsMonth(e.target.value)} className="rounded border border-slate-300 p-2" /></label>
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm">This month: {analytics?.monthly?.calls ?? 0} calls · {analytics?.monthly?.visits ?? 0} visits · {analytics?.monthly?.orders ?? 0} orders · ₹{analytics?.monthly?.bookedRevenue ?? 0}
          <div className="mt-2">{analytics?.targets?.map((target: any) => <div key={target.id}>{target.name} · Monthly target: {target.monthlyTarget ?? 'Not recorded'} {(isSalesHead || ['MAIN_ADMIN', 'ADMIN'].includes(currentUser?.role)) && <span className="ml-2 inline-flex gap-2"><input type="number" min="0" aria-label={`Target for ${target.name}`} value={targetDrafts[target.id] ?? target.monthlyTarget ?? ''} onChange={e => setTargetDrafts(prev => ({ ...prev, [target.id]: e.target.value }))} className="w-24 rounded border border-slate-300 p-1" /><button type="button" onClick={() => void handleUpdateTarget(target.id, target.monthlyTarget)} className="rounded bg-blue-100 px-2 text-blue-900">Save target</button></span>}</div>)}</div></div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: 'Total Calls', value: analytics?.totalCalls ?? 0, color: 'text-blue-700', bg: 'bg-blue-50' },
              { label: 'Connected Calls', value: analytics?.connectedCalls ?? 0, color: 'text-emerald-700', bg: 'bg-emerald-50' },
              { label: 'Shop Visits', value: analytics?.totalVisits ?? 0, color: 'text-violet-700', bg: 'bg-violet-50' },
              { label: 'Productive Visits', value: analytics?.productiveVisits ?? 0, color: 'text-indigo-700', bg: 'bg-indigo-50' },
              { label: 'Total Opportunities', value: analytics?.totalOpportunities ?? 0, color: 'text-amber-700', bg: 'bg-amber-50' },
              { label: 'Won Opportunities', value: analytics?.wonOpportunities ?? 0, color: 'text-emerald-700', bg: 'bg-emerald-50' },
              { label: 'Booked Revenue', value: `Rs. ${Number(analytics?.bookedRevenue || 0).toLocaleString()}`, color: 'text-slate-900', bg: 'bg-slate-100', span: 'col-span-2' }
            ].map(card => <div key={card.label} className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${card.span || ''}`}>
              <div className="text-xs font-semibold text-slate-500">{card.label}</div>
              <div className={`mt-2 text-2xl font-black ${card.color}`}>{card.value}</div>
            </div>)}
          </div>
        </div>
      )}

      {/* Modals for Log Call, Shop Visit, Prospect, Opportunity, Followup */}
      {showCallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-black text-slate-900">Log New Call</h3>
            <form onSubmit={handleCreateCall} className="mt-4 space-y-4">
              <label className="block text-xs font-bold">Next follow-up date (optional)<input type="date" value={callForm.nextFollowUpDate} onChange={e => setCallForm({ ...callForm, nextFollowUpDate: e.target.value })} className="mt-1 w-full rounded border border-slate-300 p-2" /></label>
              <label className="block text-xs font-bold">Link Customer (optional)<select value={callForm.customerId} onChange={e => { const customer = customer360.find(entry => entry.customer.id === e.target.value)?.customer; setCallForm({ ...callForm, customerId: e.target.value, ...(customer ? { shopName: customer.shopName || customer.fullName } : {}) }); }} className="mt-1 w-full rounded border border-slate-300 p-2"><option value="">Unlinked activity</option>{customer360.map(entry => <option key={entry.customer.id} value={entry.customer.id}>{entry.customer.shopName || entry.customer.fullName}</option>)}</select></label>
              <div><label className="text-xs font-bold text-slate-700">Shop / Customer Name *</label><input required value={callForm.shopName} onChange={e => setCallForm({ ...callForm, shopName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="Enter shop name" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Contact Person</label><input value={callForm.contactPerson} onChange={e => setCallForm({ ...callForm, contactPerson: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
                <div><label className="text-xs font-bold text-slate-700">Purpose</label><select value={callForm.purpose} onChange={e => setCallForm({ ...callForm, purpose: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"><option>New Inquiry</option><option>Follow-up</option><option>Payment Reminder</option><option>Complaint</option><option>General</option></select></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Outcome</label><select value={callForm.outcome} onChange={e => setCallForm({ ...callForm, outcome: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"><option>Connected - Interested</option><option>Connected - Callback Requested</option><option>Connected - Not Interested</option><option>Ringing / No Answer</option></select></div>
                <div><label className="text-xs font-bold text-slate-700">Product Interest</label><input value={callForm.productInterest} onChange={e => setCallForm({ ...callForm, productInterest: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" placeholder="e.g. 18W Downlight" /></div>
              </div>
              <div><label className="text-xs font-bold text-slate-700">Notes</label><textarea rows={3} value={callForm.notes} onChange={e => setCallForm({ ...callForm, notes: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCallModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button>
                <button type="submit" className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white">Save Call</button>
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
              <label className="block text-xs font-bold">Link Customer (optional)<select value={visitForm.customerId} onChange={e => { const customer = customer360.find(entry => entry.customer.id === e.target.value)?.customer; setVisitForm({ ...visitForm, customerId: e.target.value, ...(customer ? { shopName: customer.shopName || customer.fullName } : {}) }); }} className="mt-1 w-full rounded border border-slate-300 p-2"><option value="">Unlinked activity</option>{customer360.map(entry => <option key={entry.customer.id} value={entry.customer.id}>{entry.customer.shopName || entry.customer.fullName}</option>)}</select></label>
              <div><label className="text-xs font-bold text-slate-700">Shop Name *</label><input required value={visitForm.shopName} onChange={e => setVisitForm({ ...visitForm, shopName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Area / Location *</label><input required value={visitForm.area} onChange={e => setVisitForm({ ...visitForm, area: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
                <div><label className="text-xs font-bold text-slate-700">Response</label><select value={visitForm.response} onChange={e => setVisitForm({ ...visitForm, response: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"><option>Positive</option><option>Neutral</option><option>Negative</option><option>Order Placed</option><option>Sample Given</option></select></div>
              </div>
              <div><label className="text-xs font-bold text-slate-700">Notes / Discussion</label><textarea rows={3} value={visitForm.notes} onChange={e => setVisitForm({ ...visitForm, notes: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowVisitModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button>
                <button type="submit" className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white">Save Visit</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showProspectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-black text-slate-900">Add New Prospect</h3>
            <form onSubmit={handleCreateProspect} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Shop Name *</label><input required value={prospectForm.shopName} onChange={e => setProspectForm({ ...prospectForm, shopName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
                <div><label className="text-xs font-bold text-slate-700">Mobile *</label><input required value={prospectForm.mobile} onChange={e => setProspectForm({ ...prospectForm, mobile: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Area</label><input value={prospectForm.area} onChange={e => setProspectForm({ ...prospectForm, area: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
                <div><label className="text-xs font-bold text-slate-700">Priority</label><select value={prospectForm.priority} onChange={e => setProspectForm({ ...prospectForm, priority: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"><option>Hot</option><option>Warm</option><option>Cold</option></select></div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowProspectModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button>
                <button type="submit" className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white">Save Prospect</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showOppModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-black text-slate-900">Create Opportunity</h3>
            <form onSubmit={handleCreateOpportunity} className="mt-4 space-y-4">
              <label className="block text-xs font-bold">Link Customer (optional)<select value={oppForm.customerId} onChange={e => { const customer = customer360.find(entry => entry.customer.id === e.target.value)?.customer; setOppForm({ ...oppForm, customerId: e.target.value, ...(customer ? { shopName: customer.shopName || customer.fullName } : {}) }); }} className="mt-1 w-full rounded border border-slate-300 p-2"><option value="">Unlinked activity</option>{customer360.map(entry => <option key={entry.customer.id} value={entry.customer.id}>{entry.customer.shopName || entry.customer.fullName}</option>)}</select></label>
              <div><label className="text-xs font-bold text-slate-700">Shop Name *</label><input required value={oppForm.shopName} onChange={e => setOppForm({ ...oppForm, shopName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Stage</label><select value={oppForm.stage} onChange={e => setOppForm({ ...oppForm, stage: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"><option>New</option><option>Contacted</option><option>Interested</option><option>Follow-up</option><option>Enquiry/Order</option></select></div>
                <div><label className="text-xs font-bold text-slate-700">Estimated Value (Rs.)</label><input type="number" value={oppForm.estimatedValue} onChange={e => setOppForm({ ...oppForm, estimatedValue: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowOppModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button>
                <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white">Save Opportunity</button>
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
              <label className="block text-xs font-bold">Link Customer (optional)<select value={followupForm.customerId} onChange={e => { const customer = customer360.find(entry => entry.customer.id === e.target.value)?.customer; setFollowupForm({ ...followupForm, customerId: e.target.value, ...(customer ? { shopName: customer.shopName || customer.fullName } : {}) }); }} className="mt-1 w-full rounded border border-slate-300 p-2"><option value="">Unlinked activity</option>{customer360.map(entry => <option key={entry.customer.id} value={entry.customer.id}>{entry.customer.shopName || entry.customer.fullName}</option>)}</select></label>
              <div><label className="text-xs font-bold text-slate-700">Shop Name *</label><input required value={followupForm.shopName} onChange={e => setFollowupForm({ ...followupForm, shopName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Title / Purpose *</label><input required value={followupForm.title} onChange={e => setFollowupForm({ ...followupForm, title: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
                <div><label className="text-xs font-bold text-slate-700">Due Date *</label><input type="date" required value={followupForm.dueDate} onChange={e => setFollowupForm({ ...followupForm, dueDate: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              </div>
              <div><label className="text-xs font-bold text-slate-700">Description</label><textarea rows={3} value={followupForm.description} onChange={e => setFollowupForm({ ...followupForm, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowFollowupModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button>
                <button type="submit" className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white">Schedule</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

