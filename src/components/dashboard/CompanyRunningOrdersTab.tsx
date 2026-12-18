import { InlineOrderRow, PipelineSplitPane } from './CleanPipelineCard';
import { CompactOrderHeading } from './CompactOrderHeading';
import { matchesPartySearch } from '../../utils/partySearch';
import React, { useState, useEffect, useMemo } from 'react';
import { Boxes, Search, RefreshCw, Layers, AlertCircle } from 'lucide-react';
import { getSupplyTypeBadgeKey } from '../../utils/universalOrderItemUtils';
import { sortOrdersUniversally } from '../../utils/orderSortingUtils';
import { stockPlanningFamilies } from '../../utils/stockPlanningFamilies';
import { OrderCardItemMatrix } from './OrderCardItemMatrix';
import { getMobileCircleDaysBadge, getOrderTimelineLabel } from '../../utils/urgencyUtils';

export interface CompanyRunningOrdersTabProps {
  embedded?: boolean;
  isSalesHead?: boolean;
  hidePendingActions?: boolean;
}

export const CompanyRunningOrdersTab: React.FC<CompanyRunningOrdersTabProps> = ({ embedded = false, hidePendingActions = false }) => {
  const [data, setData] = useState<{
    totalRunningOrders: number;
    totalRunningUnits: number;
    runningOrders: any[];
    completedOrders: any[];
    modelFinishes?: { model: string; colors: string[] }[];
    consolidatedModels: any[];
  } | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [expandedFamily, setExpandedFamily] = useState<string | null>(null);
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

  const families = useMemo(() => stockPlanningFamilies([...(data?.runningOrders || []), ...(data?.completedOrders || [])], data?.modelFinishes), [data]);
  const query = search.trim().toLowerCase();
  const filteredModels = families.filter(family =>
    !query || [family.productName, family.supplyType].some(value => value.toLowerCase().includes(query)) ||
    family.lines.some(({ order, item, kind }) => [order.masterOrderId, order.id, order.customerShopName, order.salesRepName, kind, item.productName, item.variant, item.cct, item.driverType].some(value => matchesPartySearch(query, value)))
  );

  const modelCountLabel = `${filteredModels.length} ${filteredModels.length === 1 ? 'model' : 'models'}`;

  // Filtered and sorted running orders
  const filteredOrders = useMemo(() => {
    if (!data?.runningOrders) return [];
    const q = search.trim().toLowerCase();

    const filtered = [...data.runningOrders, ...(data.completedOrders || [])].filter(ord => {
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

    return sortOrdersUniversally(filtered, 'NEWEST_FIRST');
  }, [data, search]);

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
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5">
        <button type="button" data-theme-button="primary" className="rounded-lg border px-3 py-2 text-xs font-bold"
          onClick={() => setViewMode(viewMode === 'orders' ? 'consolidated' : 'orders')}>
          {viewMode === 'orders' ? 'Item list' : 'Order list'}
        </button>
        <select aria-label="Include recently completed orders" className="w-full !min-w-0 !max-w-full rounded-lg border py-2 pl-2 pr-6 text-xs" value={completedHours}
          onChange={event => {
            setCompletedHours(Number(event.target.value));
          }}>
          <option value={0}>Running orders only</option>
          <option value={12}>Running + 12h</option>
          <option value={24}>Running + 24h</option>
          <option value={168}>Running + 7 days</option>
        </select>
        <button
          type="button"
          onClick={() => setRefresh(current => current + 1)}
          disabled={loading}
          data-theme-button="secondary"
          aria-label="Refresh running orders"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border bg-[var(--theme-surface-3)] disabled:opacity-50"
          title="Refresh running orders"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              aria-label="Search orders and items"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search model, item specs, rep name, or order ID..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:border-amber-500"
            />
          </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div data-theme-surface-level="3" className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold mb-1">
            <Layers className="w-4 h-4 text-emerald-600" />
            <span>Active Models</span>
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {data ? modelCountLabel : '—'}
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

      </div>

      {/* Main Content: Mode 1 - Consolidated Models Planning */}
      {viewMode === 'consolidated' && (
        <div data-theme-surface-level="2" className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-xs sm:text-sm">Item list</h3>
            </div>
            <span className="text-xs font-mono font-bold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
              {modelCountLabel}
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
            <div className="max-w-full overflow-x-auto touch-auto">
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
                    <React.Fragment key={m.key}>
                    <tr className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-3 text-center font-mono text-slate-400">#{idx + 1}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                        <span data-order-supply-type={getSupplyTypeBadgeKey(m.supplyType)} data-theme-foreground="fixed" className="order-supply-badge inline-block rounded-full px-2 py-0.5 text-[10px] font-black uppercase">{m.supplyType}</span>
                      </td>
                      <td className="whitespace-nowrap py-2.5 px-3 text-slate-800 font-semibold">
                        {m.productName}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button type="button" data-theme-inline-link="true" className="rounded px-2 py-1 underline" aria-expanded={expandedFamily === m.key} onClick={() => setExpandedFamily(expandedFamily === m.key ? null : m.key)}>
                          {m.orderIds.size} {m.orderIds.size === 1 ? 'order' : 'orders'}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-sm font-black text-amber-950 bg-amber-50/50">
                        {m.quantity} {m.unit || 'Pcs'}
                      </td>
                    </tr>
                    {expandedFamily === m.key && <tr><td colSpan={5} className="p-3">
                      <ul className="space-y-2">
                        {m.lines.map(({ order, item, kind, detail }, index) => (
                          <li key={order.id + '-' + index} className="rounded-lg border p-2">
                            <strong>#{order.masterOrderId || order.id} · {order.customerShopName}</strong>
                            <div>{(m.supplyType === 'Housing' || m.supplyType === 'Driver') && kind + ' · '}{detail} · {item.quantity} {m.unit}</div>
                          </li>
                        ))}
                      </ul>
                    </td></tr>}
                    </React.Fragment>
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
              <h3 className="font-bold text-slate-900 text-xs sm:text-sm">Running orders</h3>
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
            <PipelineSplitPane>
              {filteredOrders.map(ord => (
                <article key={ord.id} data-theme-order-card="true" className="min-w-0 rounded-xl border">
                  <InlineOrderRow pendingOrder={ord} hidePending={hidePendingActions} summary={<CompactOrderHeading deliveryOrder={ord}
                    name={ord.customerShopName || ord.shopName || ord.customerName}
                    city={ord.customerCity} reference={ord.masterOrderId || ord.id}
                    timestamp={[ord.date, ord.time].filter(Boolean).join(' · ')}
                    badges={<><span className={`rounded border px-2 py-0.5 text-xs ${getStageColor(ord.factoryStage)}`}>{formatStageLabel(ord.factoryStage)}</span>
                      {ord.emergencyProduction && <strong className="text-xs">Emergency</strong>}
                      <span className="text-xs">{ord.salesRepName}</span><span className="text-xs">{(ord.items || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)} units</span>
                      {ord.dueDate && <span data-theme-foreground="fixed" className={`rounded-full border px-2 py-0.5 text-xs font-bold ${getMobileCircleDaysBadge(ord).badgeColorClass}`}>{getMobileCircleDaysBadge(ord).label}</span>}</>} />}>
                    <OrderCardItemMatrix order={ord} compact showItemsImmediately />
                  </InlineOrderRow>
                </article>
              ))}
            </PipelineSplitPane>
          
          )}
        </div>
      )}
    </div>
  );
};
