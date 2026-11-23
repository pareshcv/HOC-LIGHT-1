import React, { useState, useEffect, useMemo } from 'react';
import { Boxes, Search, RefreshCw, Layers, ShoppingBag, ArrowUpDown, AlertCircle } from 'lucide-react';
import { getSupplyTypeBadgeKey } from '../../utils/universalOrderItemUtils';
import { UniversalOrderSortOption, UNIVERSAL_SORT_OPTIONS, sortOrdersUniversally } from '../../utils/orderSortingUtils';
import { OrderCardItemMatrix } from './OrderCardItemMatrix';

export interface CompanyRunningOrdersTabProps {
  embedded?: boolean;
  isSalesHead?: boolean;
}

export const CompanyRunningOrdersTab: React.FC<CompanyRunningOrdersTabProps> = ({ embedded = false }) => {
  const [data, setData] = useState<{
    totalRunningOrders: number;
    totalRunningUnits: number;
    distinctModelsCount: number;
    runningOrders: any[];
    completedOrders: any[];
    consolidatedModels: any[];
  } | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [sortOption, setSortOption] = useState<UniversalOrderSortOption>('NEWEST_FIRST');
  const [viewMode, setViewMode] = useState<'consolidated' | 'orders'>('orders');
  const [completedHours, setCompletedHours] = useState(0);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function loadData() {
      setLoading(true);
      setError('');
      try {
        const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_rep_token') || localStorage.getItem('hoc_admin_token') || '';
        const res = await fetch(`/api/company-running-orders?completedHours=${completedHours}`, {
          signal: controller.signal,
          cache: 'no-store',
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        const result = await res.json();
        if (!res.ok) {
          throw new Error(result.error || 'Failed to load company running orders.');
        }
        if (!controller.signal.aborted) setData(result);
      } catch (err: any) {
        if (controller.signal.aborted) return;
        setData(null);
        setError(err.message || 'Unable to load company running orders.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadData();
    return () => controller.abort();
  }, [completedHours, refresh]);

  // Stage options
  const STAGES: { id: string; label: string }[] = [
    { id: 'ALL', label: 'All Stages' },
    { id: 'new_order', label: 'New / Confirmed' },
    { id: 'order_confirmed', label: 'Order Confirmed' },
    { id: 'material_requested', label: 'Material Requested' },
    { id: 'material_issued', label: 'Material Issued' },
    { id: 'in_production', label: 'In Production' },
    { id: 'qc_inspection', label: 'QC Inspection' },
    { id: 'packing', label: 'Packing' },
    { id: 'dispatch', label: 'Ready for Dispatch' },
    ...(completedHours ? [{ id: 'completed', label: 'Completed' }] : [])
  ];

  // Filtered consolidated models
  const filteredModels = useMemo(() => {
    if (!data?.consolidatedModels) return [];
    const q = search.trim().toLowerCase();
    return data.consolidatedModels.filter(m => {
      if (!q) return true;
      const modelNum = (m.modelNumber || '').toLowerCase();
      const prodName = (m.productName || '').toLowerCase();
      const variants = (m.variants || []).join(' ').toLowerCase();
      return modelNum.includes(q) || prodName.includes(q) || variants.includes(q) || String(m.supplyType || '').toLowerCase().includes(q);
    });
  }, [data?.consolidatedModels, search]);

  // Filtered and sorted running orders
  const filteredOrders = useMemo(() => {
    if (!data?.runningOrders) return [];
    const q = search.trim().toLowerCase();

    const filtered = [...data.runningOrders, ...(data.completedOrders || [])].filter(ord => {
      // Stage filter
      if (stageFilter !== 'ALL') {
        const stage = String(ord.factoryStage || ord.orderStatus || '');
        if (stageFilter === 'new_order') {
          if (stage !== 'new_order' && stage !== 'order_confirmed' && stage !== 'new') return false;
        } else if (stage !== stageFilter) {
          return false;
        }
      }

      // Search query
      if (!q) return true;
      const orderId = String(ord.id || '').toLowerCase();
      const masterId = String(ord.masterOrderId || '').toLowerCase();
      const rep = String(ord.salesRepName || '').toLowerCase();
      const shop = String(ord.customerShopName || '').toLowerCase();
      const city = String(ord.customerCity || '').toLowerCase();
      const itemsMatch = (ord.items || []).some((it: any) =>
        String(it.modelNumber || '').toLowerCase().includes(q) ||
        String(it.productName || '').toLowerCase().includes(q) ||
        String(it.variant || '').toLowerCase().includes(q)
      );

      return orderId.includes(q) || masterId.includes(q) || rep.includes(q) || shop.includes(q) || city.includes(q) || itemsMatch;
    });

    return sortOrdersUniversally(filtered, sortOption);
  }, [data, search, stageFilter, sortOption]);

  const partyGroups = useMemo(() => {
    const groups = new Map<string, typeof filteredOrders>();
    for (const order of filteredOrders) {
      const key = order.customerId || JSON.stringify([order.customerShopName, order.customerCity]);
      const group = groups.get(key);
      if (group) group.push(order);
      else groups.set(key, [order]);
    }
    return [...groups.entries()];
  }, [filteredOrders]);

  const formatStageLabel = (stage?: string) => {
    switch (stage) {
      case 'order_confirmed':
      case 'new_order':
      case 'new':
        return 'Confirmed / Queue';
      case 'material_requested':
        return 'Material Requested';
      case 'material_issued':
        return 'Material Issued';
      case 'in_production':
        return 'In Assembly / Production';
      case 'qc_inspection':
        return 'QC Testing';
      case 'packing':
        return 'Packing Department';
      case 'dispatch':
        return 'Dispatch Ready';
      case 'completed':
        return 'Completed';
      default:
        return stage || 'In Pipeline';
    }
  };

  const getStageColor = (stage?: string) => {
    switch (stage) {
      case 'order_confirmed':
      case 'new_order':
      case 'new':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'material_requested':
      case 'material_issued':
        return 'bg-amber-100 text-amber-900 border-amber-300';
      case 'in_production':
        return 'bg-indigo-100 text-indigo-900 border-indigo-200';
      case 'qc_inspection':
        return 'bg-purple-100 text-purple-900 border-purple-200';
      case 'packing':
        return 'bg-teal-100 text-teal-900 border-teal-200';
      case 'dispatch':
        return 'bg-emerald-100 text-emerald-900 border-emerald-300';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" data-theme-button="primary" className="rounded-lg border px-3 py-2 text-xs font-bold"
          onClick={() => setViewMode(viewMode === 'orders' ? 'consolidated' : 'orders')}>
          {viewMode === 'orders' ? 'Show item list' : 'Show party-wise orders'}
        </button>
        <select aria-label="Include recently completed orders" className="rounded-lg border px-3 py-2 text-xs" value={completedHours}
          onChange={event => {
            setCompletedHours(Number(event.target.value));
            if (stageFilter === 'completed') setStageFilter('ALL');
          }}>
          <option value={0}>Running orders only</option>
          <option value={12}>Add completed · last 12 hours</option>
          <option value={24}>Add completed · last 24 hours</option>
          <option value={168}>Add completed · last 7 days</option>
        </select>
        <button
          type="button"
          onClick={() => setRefresh(current => current + 1)}
          disabled={loading}
          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 border border-amber-300 text-amber-900 rounded-lg text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
          title="Refresh running orders"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span className="inline">Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <div data-theme-surface-level="3" className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold mb-1">
            <ShoppingBag className="w-4 h-4 text-indigo-600" />
            <span>Active Running Orders</span>
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {data?.totalRunningOrders ?? '—'}
          </div>
        </div>

        <div data-theme-surface-level="3" className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold mb-1">
            <Boxes className="w-4 h-4 text-amber-600" />
            <span>Total Units in Pipeline</span>
          </div>
          <div className="text-2xl font-black text-amber-950 font-mono">
            {data ? `${data.totalRunningUnits} Pcs` : '—'}
          </div>
        </div>

        <div data-theme-surface-level="3" className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs col-span-2 md:col-span-1">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold mb-1">
            <Layers className="w-4 h-4 text-emerald-600" />
            <span>Active Models Being Produced</span>
          </div>
          <div className="text-2xl font-black text-emerald-950 font-mono">
            {data?.distinctModelsCount ?? '—'}
          </div>
        </div>
      </div>

      {/* Controls Bar: Search, Sort, Stage Filter & Mode Switch */}
      <div data-theme-surface-level="2" className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="crm-scroll-row flex flex-row items-center justify-between gap-2 overflow-x-auto flex-nowrap py-0.5">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[165px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search model, item specs, rep name, or order ID..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-amber-500"
            />
          </div>

          {/* Sort Selector */}
          {viewMode === 'orders' && <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/30 rounded-xl px-2.5 py-1.5 shadow-3xs shrink-0">
            <ArrowUpDown className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span className="text-[11px] font-bold text-amber-900 whitespace-nowrap">Sort:</span>
            <select
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value as UniversalOrderSortOption)}
              className="bg-transparent text-slate-900 text-xs font-bold outline-hidden cursor-pointer focus:text-amber-700 truncate"
            >
              {UNIVERSAL_SORT_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>}

        </div>

        {/* Stage Filter Pills (internally scrollable on mobile) */}
        {viewMode === 'orders' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs scrollbar-thin">
            {STAGES.map(st => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStageFilter(st.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  stageFilter === st.id
                    ? 'bg-slate-900 text-white font-bold'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content: Mode 1 - Consolidated Models Planning */}
      {viewMode === 'consolidated' && (
        <div data-theme-surface-level="2" className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-xs sm:text-sm">Item list</h3>
            </div>
            <span className="text-xs font-mono font-bold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
              {filteredModels.length} Models
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-400 text-sm">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-500" />
              Loading consolidated models...
            </div>
          ) : filteredModels.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-sm">
              No matching running models found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
                    <th className="py-2.5 px-3 w-10 text-center">#</th>
                    <th className="py-2.5 px-3">Supply Type</th>
                    <th className="py-2.5 px-3">Product Name</th>
                    <th className="py-2.5 px-3 text-center">Orders</th>
                    <th className="py-2.5 px-3 text-right bg-amber-50 font-black text-amber-950">Quantity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredModels.map((m, idx) => (
                    <tr key={`${m.modelNumber || 'model'}-${m.supplyType || ''}-${m.wattage || ''}-${m.cct || ''}-${m.bodyColor || ''}-${m.variant || ''}-${m.unit || ''}-${idx}`} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-3 text-center font-mono text-slate-400">#{idx + 1}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                        <span data-order-supply-type={getSupplyTypeBadgeKey(m.supplyType)} data-theme-foreground="fixed" className="order-supply-badge inline-block rounded-full px-2 py-0.5 text-[10px] font-black uppercase">{m.supplyType}</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 font-semibold">
                        {m.productName}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold font-mono">
                          {m.orderCount} {m.orderCount === 1 ? 'order' : 'orders'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-sm font-black text-amber-950 bg-amber-50/50">
                        {m.totalRunningQty} {m.unit || 'Pcs'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Main Content: Mode 2 - All Running Orders Detailed Table */}
      {viewMode === 'orders' && (
        <div data-theme-surface-level="2" className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-xs sm:text-sm">Party-wise orders</h3>
            </div>
            <span className="text-xs font-mono font-bold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
              {filteredOrders.length} Orders
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-400 text-sm">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-500" />
              Loading running orders...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-sm">
              No matching running orders found for the selected filter.
            </div>
          ) : (
            <div className="space-y-3 p-2">
              {partyGroups.map(([key, orders]) => (
                <section key={key} className="space-y-2">
                  <h4 className="break-words text-sm font-bold">{orders[0].customerShopName || 'Unlisted party'} {orders[0].customerCity && <small>· {orders[0].customerCity}</small>}</h4>
                  {orders.map(ord => (
                    <article key={ord.id} data-theme-surface-level="3" className="min-w-0 rounded-xl border p-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <strong>#{ord.masterOrderId || ord.id}</strong>
                        <span className={`rounded border px-2 py-0.5 ${getStageColor(ord.factoryStage)}`}>{formatStageLabel(ord.factoryStage)}</span>
                        {ord.emergencyProduction && <strong className="text-rose-700">Emergency</strong>}
                        <span>Rep: {ord.salesRepName}</span>
                        {ord.dueDate && <span>Due: {ord.dueDate}</span>}
                      </div>
                      <OrderCardItemMatrix order={ord} compact showTotalQuantity />
                    </article>
                  ))}
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
