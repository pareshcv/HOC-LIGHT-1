import { InlineOrderRow, PipelineSplitPane } from '../dashboard/CleanPipelineCard';
import { CompactOrderHeading } from '../dashboard/CompactOrderHeading';
import { useMobileViewport } from '../../hooks/useMobileViewport';
import { fetchReadWithRetry } from '../../utils/mobileReadRetry';
import { OrderActionSymbol } from '../common/OrderActionPresentation';
import { onAppDataRefresh, registerBackgroundRefresh } from '../../utils/appDataRefresh';
import React, { useState, useEffect } from 'react';
import { findApprovalRelatedOrder } from '../../../shared/erp/orderApprovalMatching';
import { useDashboardSnapshotState } from '../../utils/dashboardSnapshotState';
import { OrderRecord, OrderRequestRecord, OrderApprovalRequest } from '../../types';
import { isOrderCancelled, isOrderRejected } from '../../utils/universalOrderItemUtils';
import { highlightNotificationTarget, useNotificationTargetListener } from '../../utils/notificationNavigation';
import { 
  ShieldCheck, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Clock, 
  RefreshCw, 
  Search, 
  Filter, 
  ArrowRight, 
  User, 
  Factory, 
  Check, 
  X, 
  Layers, 
  FileText,
  Building2,
  ExternalLink,
  ArrowUpRight
} from 'lucide-react';

export const AdminOrderRequestsTab: React.FC = () => {
  const mobile = useMobileViewport();
  const [orders, setOrders] = useDashboardSnapshotState<OrderRecord[]>('admin-order-requests:orders', []);
  const [requests, setRequests] = useDashboardSnapshotState<OrderRequestRecord[]>('admin-order-requests:requests', []);
  const [approvalRequests, setApprovalRequests] = useDashboardSnapshotState<OrderApprovalRequest[]>('admin-order-requests:approvals', []);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'GATES' | 'MODIFICATIONS'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  useNotificationTargetListener(['admin'], target => {
    const identifier = target.masterOrderId || target.orderId;
    if (identifier) {
      setSearchQuery(String(identifier));
      setStatusFilter('ALL');
      highlightNotificationTarget(target);
    }
  });

  // Decision Modal / Processing State
  const [processingReqId, setProcessingReqId] = useState<string | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [decisionFeedback, setDecisionFeedback] = useState<string | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  const [loadError, setLoadError] = useState('');
  const loadController = React.useRef<AbortController | null>(null);
  const loadData = async () => {
    if (loadController.current && !loadController.current.signal.aborted) return;
    loadController.current?.abort();
    const controller = new AbortController();
    loadController.current = controller;
    setLoading(true);
    try {
      const response = await fetchReadWithRetry('/api/admin/order-approval-center', { signal: controller.signal });
      if (!response.ok) throw new Error('Order approval history could not be loaded.');
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!Array.isArray(data.orders) || !Array.isArray(data.requests) || !Array.isArray(data.approvals))
        throw new Error('Invalid order approval history response.');
      const pendingFirst = (a: { status: string }, b: { status: string }) =>
        Number(b.status === 'PENDING') - Number(a.status === 'PENDING');
      setOrders(data.orders);
      setRequests(data.requests.sort((a: OrderRequestRecord, b: OrderRequestRecord) =>
        pendingFirst(a, b) || (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0)));
      setApprovalRequests(data.approvals.sort((a: OrderApprovalRequest, b: OrderApprovalRequest) =>
        pendingFirst(a, b) || (Date.parse(a.requestedAt) || 0) - (Date.parse(b.requestedAt) || 0)));
      setLoadError('');
    } catch (error) {
      if (!controller.signal.aborted) setLoadError('Order approval history could not be loaded. Please retry.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
      if (loadController.current === controller) loadController.current = null;
    }
  };

  useEffect(() => {
    void loadData();
    const stopEvents = onAppDataRefresh(() => { void loadData(); }, ['orders', 'notifications']);
    const stopPolling = registerBackgroundRefresh(loadData, 15000, { suppressWhenRevisionHealthy: true });
    return () => { loadController.current?.abort(); stopEvents(); stopPolling(); };
  }, []);

  // Handle standard modification request decision
  const handleDecision = async (reqId: string, decision: 'APPROVE' | 'REJECT') => {
    setProcessingReqId(reqId);
    setDecisionFeedback(null);
    setDecisionError(null);

    try {
      const res = await fetch(`/api/orders/requests/${reqId}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          adminNotes: adminNotes.trim() || undefined,
          adminName: 'Super Admin'
        })
      });

      const data = await res.json();
      setProcessingReqId(null);

      if (!res.ok || !data.success) {
        setDecisionError(data.error || 'Failed to record decision.');
      } else {
        const isApprove = decision === 'APPROVE';
        setDecisionFeedback(
          isApprove 
            ? `Request #${reqId} APPROVED! Order details and downstream pipeline updated.`
            : `Request #${reqId} REJECTED.`
        );
        setAdminNotes('');
        loadData();
        setTimeout(() => setDecisionFeedback(null), 4000);
      }
    } catch (err) {
      setProcessingReqId(null);
      setDecisionError('Network error executing admin decision.');
    }
  };

  // Handle Division Approval Gate decision (Partial Acceptance, Rejection, Cancellation)
  const handleApprovalGateDecision = async (orderId: string, decision: 'APPROVE' | 'DECLINE') => {
    setProcessingReqId(orderId);
    setDecisionFeedback(null);
    setDecisionError(null);

    try {
      const res = await fetch(`/api/orders/${orderId}/admin-approval-decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          adminNotes: adminNotes.trim() || undefined,
          adminName: 'Super Admin'
        })
      });

      const data = await res.json();
      setProcessingReqId(null);

      if (!res.ok || !data.success) {
        setDecisionError(data.error || 'Failed to record decision.');
      } else {
        const isApprove = decision === 'APPROVE';
        setDecisionFeedback(
          isApprove 
            ? `Order #${orderId} approval gate APPROVED! Downstream stages unlocked.`
            : `Order #${orderId} approval gate DECLINED.`
        );
        setAdminNotes('');
        loadData();
        setTimeout(() => setDecisionFeedback(null), 4000);
      }
    } catch (err) {
      setProcessingReqId(null);
      setDecisionError('Network error executing admin approval gate decision.');
    }
  };

  const filteredRequests = requests.filter(r => {
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
    const q = searchQuery.toLowerCase();
    return (
      String(r.id || '').toLowerCase().includes(q) ||
      String(r.masterOrderId || '').toLowerCase().includes(q) ||
      String(r.requesterName || '').toLowerCase().includes(q) ||
      String(r.reason || '').toLowerCase().includes(q)
    );
  });

  const filteredApprovals = approvalRequests.filter(a => {
    const s = a.status === 'DECLINED' ? 'REJECTED' : a.status;
    if (statusFilter !== 'ALL' && s !== statusFilter) return false;
    const q = searchQuery.toLowerCase();
    return (
      String(a.id || '').toLowerCase().includes(q) ||
      String(a.orderId || '').toLowerCase().includes(q) ||
      (a.masterOrderId && a.masterOrderId.toLowerCase().includes(q)) ||
      String(a.requestedBy || '').toLowerCase().includes(q) ||
      String(a.reason || '').toLowerCase().includes(q)
    );
  });

  const pendingModCount = requests.filter(r => r.status === 'PENDING').length;
  const pendingGateCount = approvalRequests.filter(a => a.status === 'PENDING').length;
  const totalPending = pendingModCount + pendingGateCount;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-black text-slate-900 tracking-tight">
              Order Approval Gates & Modification Hub
            </h2>
            {totalPending > 0 ? (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-500 text-white animate-pulse">
                {totalPending} PENDING ACTION
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                All Cleared ✓
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Main Admin authority for Factory Partial Acceptances, Order Rejections, Cancellations, and downstream automated cascades.
          </p>
        </div>

        <button
          onClick={loadData}
          className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Queue</span>
        </button>
      </div>

      {decisionFeedback && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs flex items-center gap-2 shadow-xs animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{decisionFeedback}</span>
        </div>
      )}

      {decisionError && (
        <div className="p-3.5 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl text-xs flex items-center gap-2 shadow-xs animate-in fade-in">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{decisionError}</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div data-theme-approval-stage-tabs="true" className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          <button
            onClick={() => setStatusFilter('PENDING')}
            aria-pressed={statusFilter === 'PENDING'}
            className={`theme-filter-tab px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              statusFilter === 'PENDING'
                ? 'bg-amber-500 text-slate-950 shadow-xs font-black'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Pending Actions ({totalPending})
          </button>
          <button
            onClick={() => setStatusFilter('APPROVED')}
            aria-pressed={statusFilter === 'APPROVED'}
            className={`theme-filter-tab px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              statusFilter === 'APPROVED'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Approved
          </button>
          <button
            onClick={() => setStatusFilter('REJECTED')}
            aria-pressed={statusFilter === 'REJECTED'}
            className={`theme-filter-tab px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              statusFilter === 'REJECTED'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Declined / Rejected
          </button>
          <button
            onClick={() => setStatusFilter('ALL')}
            aria-pressed={statusFilter === 'ALL'}
            className={`theme-filter-tab px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              statusFilter === 'ALL'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All History
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search order #, requester, reason..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-amber-500 transition-colors"
          />
        </div>
      </div>

      {loadError && <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-300 p-3 text-sm">
        <span>{loadError}</span><button type="button" onClick={() => { void loadData(); }} className="order-expand-button">Retry</button>
      </div>}
      {/* Main Content Area */}
      {loadError && orders.length === 0 && requests.length === 0 && approvalRequests.length === 0 ? null : loading && orders.length === 0 && requests.length === 0 && approvalRequests.length === 0 ? (
        <div className="text-center py-16">
          <RefreshCw className="w-8 h-8 text-amber-500 animate-spin mx-auto mb-2" />
          <p className="text-xs text-slate-400">Loading Order Requests & Approval Gates...</p>
        </div>
      ) : filteredApprovals.length === 0 && filteredRequests.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-300 p-6">
          <ShieldCheck className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700">No requests matching this filter</p>
          <p className="text-xs text-slate-400 mt-1">All modification and approval gate tickets have been handled.</p>
        </div>
      ) : (
        <div data-theme-surface-level="2" className="space-y-6 rounded-2xl p-3 sm:p-4">
          {/* 1. Division Approval Gates Section */}
          {filteredApprovals.length > 0 && (
            <div className="space-y-3">
              <div className="flex min-h-8 items-center gap-2 py-1">
                <Factory className="w-4 h-4 shrink-0 text-amber-600" />
                <h3 className="font-bold text-sm leading-tight text-slate-900 uppercase tracking-wider">
                  Division Approval Gates ({filteredApprovals.length})
                </h3>
              </div>

              <div className="space-y-3.5">
                {filteredApprovals.map(app => {
                  const matchedOrder = findApprovalRelatedOrder(orders, app);
                  const isPending = app.status === 'PENDING';

                  const fullCard = (
                    <div
                      key={app.id}
                      data-order-id={app.masterOrderId || app.orderId}
                      data-theme-order-card="true"
                      data-order-cancelled={((app.type === 'CANCEL' && app.status === 'APPROVED') || isOrderCancelled(matchedOrder)) ? 'true' : undefined}
                      data-order-rejected={((app.type === 'REJECT' && app.status === 'APPROVED') || isOrderRejected(matchedOrder)) ? 'true' : undefined}
                      className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 hover:border-slate-300 transition-all"
                    >
                      <div data-approval-card-header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-2.5 py-0.5 rounded text-[11px] font-black uppercase tracking-wider ${
                              app.type === 'PARTIAL_ACCEPT'
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : 'bg-rose-100 text-rose-800 border border-rose-300'
                            }`}>
                              GATE: {app.type.replace('_', ' ')}
                            </span>

                            <span className="font-mono font-bold text-sm text-slate-900">
                              Order <span className={matchedOrder && isOrderCancelled(matchedOrder) ? 'cancelled-order-id' : ''}>#{app.masterOrderId || app.orderId}</span>
                            </span>

                            {matchedOrder && (
                              <span className="text-xs font-bold text-slate-700">
                                • {matchedOrder.shopName || matchedOrder.customerShopName}
                              </span>
                            )}
                          </div>

                          <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
                            <User className="w-3 h-3 text-slate-500" />
                            <span>Requested by: <strong>{app.requestedBy}</strong> ({app.requestedByRole})</span>
                            <span>•</span>
                            <span>Division: <strong>{app.division || 'Factory Operations'}</strong></span>
                            <span>•</span>
                            <span>{new Date(app.requestedAt).toLocaleString()}</span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className={`px-3 py-1 rounded-xl text-xs font-black uppercase ${
                            app.status === 'PENDING'
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : app.status === 'APPROVED'
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              : 'bg-rose-100 text-rose-900 border border-rose-300'
                          }`}>
                            {app.status}
                          </span>

                          <a
                            href={`#order-detail/${findApprovalRelatedOrder(orders, app)?.id || app.orderId || app.masterOrderId || ''}`}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl border border-slate-300 flex items-center gap-1"
                            title="Inspect Master Order Timeline & Specs"
                            data-order-action-button data-order-action-kind="history"
                          >
                            <Clock className="w-3 h-3 text-amber-600" />
                            <span>Timeline</span>
                          </a>
                        </div>
                      </div>

                      {/* Details & Reason */}
                      <div data-theme-surface-level="3" className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-1.5">
                        {app.type === 'PARTIAL_ACCEPT' && (
                          <div className="flex items-center gap-3 font-semibold text-slate-800">
                            <span>Requested Accepted Quantity: <strong className="text-amber-700 font-mono">{app.requestedQuantity} pcs</strong></span>
                            <span>/ Total Quantity: <span className="font-mono">{app.totalQuantity || matchedOrder?.totalQuantity || '100'}</span></span>
                          </div>
                        )}
                        <div>
                          <span className="text-[11px] font-bold text-slate-500 block">Operator Remarks / Reason:</span>
                          <p data-theme-surface-level="4" className="italic text-slate-800 mt-0.5 bg-white p-2 rounded border border-slate-200">
                            "{app.reason}"
                          </p>
                        </div>
                      </div>

                      {/* Pending Decisions */}
                      {isPending && (
                        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
                          <input
                            type="text"
                            placeholder="Admin review notes for this approval decision..."
                            value={adminNotes}
                            onChange={(e) => setAdminNotes(e.target.value)}
                            className="w-full sm:w-auto flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-amber-500"
                          />

                          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                            <button
                              data-order-action-button data-order-action-kind="danger"
                              onClick={() => handleApprovalGateDecision(app.orderId, 'DECLINE')}
                              disabled={processingReqId === app.orderId}
                              className="flex-1 sm:flex-none px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <X className="w-4 h-4" />
                              <span>Decline Request</span>
                            </button>

                            <button
                              data-order-action-button data-order-action-kind="accept"
                              onClick={() => handleApprovalGateDecision(app.orderId, 'APPROVE')}
                              disabled={processingReqId === app.orderId}
                              className="flex-1 sm:flex-none px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-4 h-4" />
                              <span>Approve & Unlock Factory Stage</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Resolved metadata */}
                      {!isPending && (
                        <div className="pt-1 text-[11px] text-slate-500 flex items-center justify-between border-t border-slate-100">
                          <span>Decided by: <strong>{app.adminDecisionBy || 'Main Admin'}</strong> at {app.adminDecisionAt ? new Date(app.adminDecisionAt).toLocaleString() : 'N/A'}</span>
                          {app.adminNotes && <span>Notes: "{app.adminNotes}"</span>}
                        </div>
                      )}
                    </div>
                  );
                  const terminalDecision = (app.type === 'CANCEL' || app.type === 'REJECT') && app.status === 'APPROVED';
                  const terminalOrder = isOrderCancelled(matchedOrder) || isOrderRejected(matchedOrder);
                  return <details key={app.id} data-desktop-approval-card={!mobile || undefined} data-order-cancelled={((app.type === 'CANCEL' && app.status === 'APPROVED') || isOrderCancelled(matchedOrder)) ? 'true' : undefined} data-order-rejected={terminalOrder && !isOrderCancelled(matchedOrder) ? 'true' : undefined} data-mobile-approval-card={mobile || undefined}
                    data-mobile-approval-terminal={terminalDecision || terminalOrder ? 'true' : undefined}
                    data-mobile-approval-cancel={((app.type === 'CANCEL' && app.status === 'APPROVED') || isOrderCancelled(matchedOrder)) ? 'true' : undefined}
                    data-order-id={app.masterOrderId || app.orderId} data-theme-order-card="true">
                    <summary>
                      <span data-approval-summary-line><strong>{matchedOrder?.shopName || matchedOrder?.customerShopName || 'Order request'}</strong><b>{app.status}</b></span>
                      <span data-approval-summary-line><strong>#{app.masterOrderId || app.orderId}</strong><small>Gate: {app.type.replace('_', ' ')}</small></span>
                    </summary>
                    <div data-approval-card-body>
                      <a href={`#order-detail/${findApprovalRelatedOrder(orders, app)?.id || app.orderId || app.masterOrderId || ''}`} data-order-action-button data-order-action-kind="history"><OrderActionSymbol kind="history" /> Timeline</a>
                      {fullCard}
                    </div>
                  </details>;
                })}
              </div>
            </div>
          )}

          {/* 2. Customer & Factory Modification Requests Section */}
          {filteredRequests.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider">
                  Order Modification Requests ({filteredRequests.length})
                </h3>
              </div>

              <PipelineSplitPane>
                {filteredRequests.map(req => {
                  const matchedOrder = findApprovalRelatedOrder(orders, req);

                  return (
                    <div key={req.id} data-order-id={req.masterOrderId} data-theme-order-card="true">
                      <InlineOrderRow hidePending summary={<CompactOrderHeading
                        name={matchedOrder?.shopName || matchedOrder?.customerShopName || 'Order request'}
                        reference={req.masterOrderId} timestamp={new Date(req.createdAt).toLocaleString()}
                        stage={<span data-order-stage-badge>{req.status}</span>}
                        badges={<span className="rounded-full border px-2 py-0.5 text-xs">{req.requestType} request</span>}
                      />} controls={<a href={`#order-detail/${matchedOrder?.id || req.masterOrderId}`} className="order-expand-button" title="Inspect Master Order Timeline & Specs"><Clock size={14} /> Timeline</a>}>
                      <p className="text-xs">Submitted by <strong>{req.requesterName}</strong> ({req.requesterRole}) {req.priority === 'URGENT' && <strong> · Urgent</strong>}</p>
                      {/* SIDE-BY-SIDE / STACKED COMPARISON */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        {/* Left Column: Current Order Data */}
                        <div data-theme-surface-level="3" className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                          <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px] block">
                            Current Order Data:
                          </span>
                          <div className="space-y-1 text-slate-700">
                            <p><strong>Total Quantity:</strong> {matchedOrder?.totalQuantity || req.currentData?.totalQuantity || 'N/A'}</p>
                            <p><strong>Order Status:</strong> <span className="font-mono uppercase">{matchedOrder?.orderStatus || req.currentData?.orderStatus || 'N/A'}</span></p>
                            <p><strong>Factory Stage:</strong> <span className="font-mono uppercase">{matchedOrder?.factoryStage || req.currentData?.factoryStage || 'N/A'}</span></p>
                            <p><strong>PI Status:</strong> <span className="font-mono uppercase text-amber-700 font-bold">{matchedOrder?.piStatus || 'N/A'}</span></p>
                          </div>
                        </div>

                        {/* Right Column: Requested Change & Reason */}
                        <div data-theme-surface-level="3" className="bg-amber-50/50 p-4 rounded-xl border border-amber-200 space-y-2">
                          <span className="font-bold text-amber-900 uppercase tracking-wider text-[10px] block">
                            Requested Action / Changes:
                          </span>
                          <div className="space-y-1.5 text-slate-800">
                            {req.requestType === 'CANCELLATION' ? (
                              <p className="font-bold text-rose-700 text-xs">
                                Complete cancellation of Master Order #{req.masterOrderId}
                              </p>
                            ) : (
                              <p>
                                <strong>Revised Quantity:</strong> {req.requestedData?.totalQuantity || 'Keep Same'}
                              </p>
                            )}
                            <div>
                              <strong className="text-slate-600 block text-[11px]">Reason Provided:</strong>
                              <p data-theme-surface-level="4" className="bg-white p-2 rounded-lg border border-amber-200 text-slate-900 font-medium italic mt-0.5">
                                "{req.reason}"
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Decision Actions for Pending Requests */}
                      {req.status === 'PENDING' && (
                        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                          <div className="w-full sm:w-auto flex-1">
                            <input
                              type="text"
                              placeholder="Admin notes or instructions for this decision (optional)..."
                              value={adminNotes}
                              onChange={(e) => setAdminNotes(e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-amber-500"
                            />
                          </div>

                          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                            <button
                              data-order-action-button data-order-action-kind="danger"
                              onClick={() => handleDecision(req.id, 'REJECT')}
                              disabled={processingReqId === req.id}
                              className="flex-1 sm:flex-none px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
                            >
                              <X className="w-4 h-4" />
                              <span>Reject Request</span>
                            </button>

                            <button
                              data-order-action-button data-order-action-kind="accept"
                              onClick={() => handleDecision(req.id, 'APPROVE')}
                              disabled={processingReqId === req.id}
                              className="flex-1 sm:flex-none px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
                            >
                              {processingReqId === req.id ? (
                                <>
                                  <RefreshCw className="w-4 h-4 animate-spin" />
                                  <span>Processing...</span>
                                </>
                              ) : (
                                <>
                                  <Check className="w-4 h-4" />
                                  <span>Approve & Apply Cascade</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Display recorded decision metadata if already resolved */}
                      {req.status !== 'PENDING' && (
                        <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
                          <span>Decided by: <strong>{req.adminDecisionBy || 'Admin'}</strong> at {req.adminDecisionAt ? new Date(req.adminDecisionAt).toLocaleString() : 'N/A'}</span>
                          {req.adminNotes && <span>Admin Note: "{req.adminNotes}"</span>}
                        </div>
                      )}
                      </InlineOrderRow>
                    </div>
                  );
                })}
              </PipelineSplitPane>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

