import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  Boxes, 
  Search, 
  RefreshCw, 
  Layers, 
  ShoppingBag, 
  Filter, 
  ArrowUpDown, 
  Info, 
  Calendar, 
  User, 
  AlertCircle,
  Clock,
  Sparkles,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { UniversalOrderSortOption, UNIVERSAL_SORT_OPTIONS, sortOrdersUniversally } from '../../utils/orderSortingUtils';
import { formatUniversalItemLine } from '../../utils/universalOrderItemUtils';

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
    consolidatedModels: any[];
  } | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [sortOption, setSortOption] = useState<UniversalOrderSortOption>('NEWEST_FIRST');
  const [viewMode, setViewMode] = useState<'consolidated' | 'orders'>('consolidated');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_rep_token') || localStorage.getItem('hoc_admin_token') || '';
      const res = await fetch('/api/company-running-orders', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || 'Failed to load company running orders.');
      }
      setData(result);
    } catch (err: any) {
      setError(err.message || 'Unable to load company running orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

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
    { id: 'dispatch', label: 'Ready for Dispatch' }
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
      return modelNum.includes(q) || prodName.includes(q) || variants.includes(q);
    });
  }, [data?.consolidatedModels, search]);

  // Filtered and sorted running orders
  const filteredOrders = useMemo(() => {
    if (!data?.runningOrders) return [];
    const q = search.trim().toLowerCase();

    const filtered = data.runningOrders.filter(ord => {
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
  }, [data?.runningOrders, search, stageFilter, sortOption]);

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
      {/* Notice Banner */}
      <div className="flex items-start gap-3 p-3.5 bg-amber-50 border border-amber-300/80 rounded-2xl text-xs text-amber-950 shadow-2xs">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-bold text-amber-900">
            Read-Only Stock Planning Reference (Company-Wide Running Orders)
          </p>
          <p className="text-amber-800 text-[11px] leading-relaxed">
            This dashboard displays active production demand placed by all company sales representatives to assist with stock planning and delivery estimations. It does not deduct or reserve inventory and does not alter customer accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-50 border border-amber-300 text-amber-900 rounded-lg text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
          title="Refresh running orders"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Refresh</span>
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
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold mb-1">
            <ShoppingBag className="w-4 h-4 text-indigo-600" />
            <span>Active Running Orders</span>
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {data?.totalRunningOrders ?? '—'}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Across all company reps</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold mb-1">
            <Boxes className="w-4 h-4 text-amber-600" />
            <span>Total Units in Pipeline</span>
          </div>
          <div className="text-2xl font-black text-amber-950 font-mono">
            {data?.totalRunningUnits ? `${data.totalRunningUnits} Pcs` : '—'}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Each active item counted once</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs col-span-2 md:col-span-1">
          <div className="flex items-center gap-2 text-slate-500 text-xs font-semibold mb-1">
            <Layers className="w-4 h-4 text-emerald-600" />
            <span>Active Models Being Produced</span>
          </div>
          <div className="text-2xl font-black text-emerald-950 font-mono">
            {data?.distinctModelsCount ?? '—'}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Distinct model catalog references</div>
        </div>
      </div>

      {/* Controls Bar: Search, Sort, Stage Filter & Mode Switch */}
      <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          {/* Search Box */}
          <div className="relative flex-1 min-w-0">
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
          <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/30 rounded-xl px-2.5 py-1.5 shadow-3xs shrink-0">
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
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('consolidated')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                viewMode === 'consolidated'
                  ? 'bg-slate-900 text-amber-400 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Consolidated Models ({data?.distinctModelsCount ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('orders')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                viewMode === 'orders'
                  ? 'bg-slate-900 text-amber-400 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active Orders ({data?.totalRunningOrders ?? 0})
            </button>
          </div>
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
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-xs sm:text-sm">Model-Wise Consolidated Running Quantities</h3>
              <p className="text-[11px] text-slate-500">Aggregate active demand grouped by product model number across all company orders.</p>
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
              <table className="w-full min-w-[720px] text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
                    <th className="py-2.5 px-3 w-10 text-center">#</th>
                    <th className="py-2.5 px-3">Model Number</th>
                    <th className="py-2.5 px-3">Product Name</th>
                    <th className="py-2.5 px-3">Variants / Details</th>
                    <th className="py-2.5 px-3 text-center">Active Orders</th>
                    <th className="py-2.5 px-3 text-right bg-amber-50 font-black text-amber-950">Total Running Demand</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredModels.map((m, idx) => (
                    <tr key={m.modelNumber || idx} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-3 text-center font-mono text-slate-400">#{idx + 1}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                        {m.modelNumber}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 font-semibold">
                        {m.productName}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center gap-1 max-w-xs">
                          {m.wattage && <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-200">{m.wattage}</span>}
                          {m.cct && <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 font-bold text-[10px] border border-amber-200">{m.cct}</span>}
                          {m.bodyColor && <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px] border border-slate-200">{m.bodyColor}</span>}
                          {m.supplyType && <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold text-[10px] border border-purple-200">{m.supplyType}</span>}
                          {m.variant && <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold text-[10px] border border-emerald-200">{m.variant}</span>}
                          {!m.wattage && !m.cct && !m.bodyColor && !m.supplyType && !m.variant && (
                            <span className="text-slate-400 text-[11px]">Standard</span>
                          )}
                        </div>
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
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-xs sm:text-sm">Company Running Orders List</h3>
              <p className="text-[11px] text-slate-500">Read-only company pipeline with item-wise running quantities and quoted price references.</p>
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
            <div className="divide-y divide-slate-100">
              {filteredOrders.map((ord, idx) => {
                const isExpanded = expandedOrderId === ord.id;
                const itemsCount = (ord.items || []).length;

                return (
                  <div key={ord.id || idx} className="p-3.5 hover:bg-slate-50/60 transition-colors">
                    {/* Order Row Summary */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono font-bold text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                          #{ord.masterOrderId || ord.id}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase tracking-wider ${getStageColor(ord.factoryStage)}`}>
                          {formatStageLabel(ord.factoryStage)}
                        </span>
                        {ord.emergencyProduction && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-600 text-white animate-pulse">
                            🚨 EMERGENCY
                          </span>
                        )}
                        <span className="text-xs text-slate-500 font-medium">
                          Rep: <strong className="text-slate-800">{ord.salesRepName}</strong>
                        </span>
                        {ord.customerShopName && (
                          <span className="text-xs text-slate-400 hidden lg:inline">
                            · {ord.customerShopName} {ord.customerCity && `(${ord.customerCity})`}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0 self-end md:self-auto">
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 block uppercase font-bold">Total Demand</span>
                          <span className="font-mono text-xs font-black text-slate-900">
                            {ord.totalRunningQty} Pcs
                          </span>
                        </div>

                        {ord.dueDate && (
                          <div className="text-right hidden sm:block">
                            <span className="text-[10px] text-slate-400 block uppercase font-bold">Due Date</span>
                            <span className="font-mono text-xs text-slate-700">{ord.dueDate}</span>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => setExpandedOrderId(isExpanded ? null : ord.id)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <span>{itemsCount} {itemsCount === 1 ? 'Item' : 'Items'}</span>
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* Expanded Items Table */}
                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-slate-100 overflow-x-auto">
                        <table className="w-full min-w-[650px] text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-100/70 text-slate-600 font-bold uppercase text-[9px]">
                              <th className="py-1.5 px-2 w-8 text-center">#</th>
                              <th className="py-1.5 px-2">Model & Product</th>
                              <th className="py-1.5 px-2">Type</th>
                              <th className="py-1.5 px-2">Specifications / Variant</th>
                              <th className="py-1.5 px-2 text-right">Running Qty</th>
                              <th className="py-1.5 px-2 text-right bg-indigo-50/60 text-indigo-900">Quoted Price</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(ord.items || []).map((it: any, iIdx: number) => {
                              const isRej = Boolean(it.isRejected);
                              const specs = [it.wattage, it.shape, it.bodyColor, it.reflectorColor, it.cct, it.driverType].filter(Boolean).join(' · ');
                              return (
                                <tr key={it.id || iIdx} className={isRej ? 'line-through text-slate-400 bg-rose-50/40' : 'text-slate-800'}>
                                  <td className="py-2 px-2 text-center font-mono text-slate-400">#{iIdx + 1}</td>
                                  <td className="py-2 px-2">
                                    <div className="font-bold text-slate-900">{it.productName}</div>
                                    <div className="text-[10px] font-mono text-slate-500">Model: {it.modelNumber}</div>
                                  </td>
                                  <td className="py-2 px-2">
                                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                      it.supplyType === 'SKD' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                                    }`}>
                                      {it.supplyType || 'Finish'}
                                    </span>
                                  </td>
                                  <td className="py-2 px-2 text-[11px] text-slate-600">
                                    <div>{it.variant || 'Standard'}</div>
                                    {specs && <div className="text-[10px] text-slate-400">{specs}</div>}
                                  </td>
                                  <td className="py-2 px-2 text-right font-mono font-bold text-slate-900">
                                    {it.quantity} {it.unit || 'PCS'}
                                  </td>
                                  <td className="py-2 px-2 text-right font-mono font-bold text-indigo-700 bg-indigo-50/40">
                                    {it.quotedPrice ? `₹${it.quotedPrice}` : '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
