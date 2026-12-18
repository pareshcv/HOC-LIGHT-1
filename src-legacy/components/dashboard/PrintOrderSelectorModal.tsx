import React, { useState, useMemo } from 'react';
import { X, Search, Printer, CheckSquare, Square, Download, Factory, Boxes, CheckCircle2, Clock, Filter } from 'lucide-react';
import { OrderRecord } from '../../types';
import { getOrderStatusPresentation } from '../../utils/crmOrderStatusUtils';
import { isOrderCancelled } from '../../utils/universalOrderItemUtils';
import { getOrderTimelineLabel } from '../../utils/urgencyUtils';
import { ThermalPrintModal } from './ThermalPrintModal';
import { generateThermalPackingSlipPdf, downloadPdfBlob } from '../../utils/thermalPdfGenerator';

interface PrintOrderSelectorModalProps {
  orders: OrderRecord[];
  onClose: () => void;
}

export const PrintOrderSelectorModal: React.FC<PrintOrderSelectorModalProps> = ({
  orders,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'running' | 'completed_recent'>('all');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [previewOrders, setPreviewOrders] = useState<OrderRecord[] | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // 48-Hour Filter Engine:
  // 1. All running/ongoing orders (factoryStage !== 'completed')
  // 2. Completed orders finished within last 48 hours (2 days)
  // 3. Exclude completed orders > 48 hours old automatically
  const eligibleOrders = useMemo(() => {
    const twoDaysAgoMs = Date.now() - 48 * 60 * 60 * 1000;

    return orders.filter((order) => {
      // Completed check
      if (order.factoryStage === 'completed' || order.orderStatus === 'completed') {
        const completedTimestamp = new Date(
          order.completedAt || order.updatedAt || order.createdAt || 0
        ).getTime();
        // If older than 2 days, automatically filter out!
        return completedTimestamp >= twoDaysAgoMs;
      }

      // If cancelled, omit from printable running orders
      if (order.orderStatus === 'cancelled' || order.cancellationStatus === 'APPROVED') {
        return false;
      }

      // Otherwise, it is an ongoing running order!
      return true;
    });
  }, [orders]);

  // Tab filtering & Search filtering
  const filteredOrders = useMemo(() => {
    let result = eligibleOrders;

    if (filterTab === 'running') {
      result = result.filter(
        (o) => o.factoryStage !== 'completed' && o.orderStatus !== 'completed'
      );
    } else if (filterTab === 'completed_recent') {
      result = result.filter(
        (o) => o.factoryStage === 'completed' || o.orderStatus === 'completed'
      );
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((o) => {
        const id = (o.masterOrderId || o.id || '').toLowerCase();
        const shop = (o.customerShopName || o.shopName || '').toLowerCase();
        const cust = (o.customerName || '').toLowerCase();
        const city = (o.customerCity || o.city || '').toLowerCase();
        const itemsMatch = o.items && o.items.some(
          (i) =>
            (i.modelNumber && i.modelNumber.toLowerCase().includes(q)) ||
            (i.productName && i.productName.toLowerCase().includes(q))
        );
        return id.includes(q) || shop.includes(q) || cust.includes(q) || city.includes(q) || itemsMatch;
      });
    }

    // Sort by recent first
    return [...result].sort((a, b) => {
      const timeA = new Date(a.createdAt || a.date || 0).getTime();
      const timeB = new Date(b.createdAt || b.date || 0).getTime();
      return timeB - timeA;
    });
  }, [eligibleOrders, filterTab, searchQuery]);

  // Toggle selection
  const handleToggleOrder = (id: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedOrderIds.length === filteredOrders.length) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(filteredOrders.map((o) => o.id));
    }
  };

  // Get selected order records
  const selectedOrders = useMemo(() => {
    return eligibleOrders.filter((o) => selectedOrderIds.includes(o.id));
  }, [eligibleOrders, selectedOrderIds]);

  // Single order print action
  const handlePrintSingle = (order: OrderRecord) => {
    setPreviewOrders([order]);
  };

  // Batch print action
  const handlePrintSelected = () => {
    if (selectedOrders.length === 0) return;
    setPreviewOrders(selectedOrders);
  };

  // Batch PDF download action
  const handleDownloadSelectedPdf = async () => {
    if (selectedOrders.length === 0) return;
    try {
      setIsExportingPdf(true);
      const pdfBytes = await generateThermalPackingSlipPdf(selectedOrders, { excludeRejected: true });
      downloadPdfBlob(
        pdfBytes,
        `Factory_Packing_Slips_${selectedOrders.length}_Orders.pdf`
      );
    } catch (err) {
      console.error('Failed to generate batch PDF:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
        <div className="bg-white w-full max-w-4xl my-auto sm:my-0 max-h-[calc(100dvh-4.5rem)] sm:max-h-[calc(100dvh-1.5rem)] rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-slate-950 text-white p-3.5 sm:p-5 flex items-center justify-between border-b border-slate-800 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
                <Printer className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm sm:text-base text-white">
                  Factory Head Order Print Selector
                </h3>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Filter Bar & Search */}
          <div className="p-3 sm:p-4 bg-slate-50 border-b border-slate-200 space-y-3 shrink-0">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {/* Status Tabs */}
              <div className="flex items-center gap-1.5 bg-slate-200/80 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setFilterTab('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    filterTab === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Eligible ({eligibleOrders.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterTab('running')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                    filterTab === 'running'
                      ? 'bg-white text-blue-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 text-blue-600" />
                  <span>Running Jobs</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFilterTab('completed_recent')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                    filterTab === 'completed_recent'
                      ? 'bg-white text-emerald-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Done (≤ 48h)</span>
                </button>
              </div>

              {/* Multi-Select & Batch Actions */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  {selectedOrderIds.length > 0 && selectedOrderIds.length === filteredOrders.length ? (
                    <CheckSquare className="w-4 h-4 text-amber-600" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )}
                  <span>
                    {selectedOrderIds.length === filteredOrders.length ? 'Deselect All' : 'Select All'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadSelectedPdf}
                  disabled={selectedOrderIds.length === 0 || isExportingPdf}
                  className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs cursor-pointer transition-all disabled:opacity-40"
                  title="Download consolidated PDF for selected orders"
                >
                  <Download className="w-3.5 h-3.5 text-slate-600" />
                  <span>{isExportingPdf ? 'Exporting...' : 'Download PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintSelected}
                  disabled={selectedOrderIds.length === 0}
                  className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition-all disabled:opacity-40"
                >
                  <Printer className="w-4 h-4 text-slate-950" />
                  <span>Print Packing Slip ({selectedOrderIds.length})</span>
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by Order ID, Party Name (Shop), City, or Product Model..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:border-amber-400 focus:outline-hidden"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 font-bold cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Orders Table List */}
          <div className="p-3 sm:p-5 overflow-y-auto min-h-0 flex-1 overscroll-contain">
            {filteredOrders.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                  <Filter className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-700">No matching orders found</p>
                <p className="text-xs text-slate-400">
                  Orders completed more than 48 hours ago are automatically excluded.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredOrders.map((order) => {
                  const isSelected = selectedOrderIds.includes(order.id);
                  const isSkd =
                    order.factoryDivision === 'RAW_MATERIAL' ||
                    order.orderSource === 'DIRECT_SKD' ||
                    order.orderType === 'SKD';
                  const isDone =
                    order.factoryStage === 'completed' || order.orderStatus === 'completed';

                  // Calculate items count & total pcs
                  const itemsCount = order.items?.length || 0;
                  const totalPcs = (order.items || []).reduce((acc, it) => {
                    return acc + (Number(it.quantity) || it.orderedQuantity || 0);
                  }, 0);

                  return (
                    <div
                      key={order.id}
                      onClick={() => handleToggleOrder(order.id)}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isSelected
                          ? 'border-amber-500 bg-amber-50/40 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      {/* Left: Checkbox + Primary Info */}
                      <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleOrder(order.id);
                          }}
                          className="mt-0.5 sm:mt-0 text-slate-400 hover:text-amber-600 cursor-pointer"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-5 h-5 text-amber-600" />
                          ) : (
                            <Square className="w-5 h-5 text-slate-300" />
                          )}
                        </button>

                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`font-mono font-black text-xs text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200 ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}>
                              #{order.masterOrderId || order.id}
                            </span>

                            {/* Route Badge */}
                            <span
                              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider flex items-center gap-1 ${
                                isSkd
                                  ? 'bg-purple-100 text-purple-800 border border-purple-200'
                                  : 'bg-blue-100 text-blue-800 border border-blue-200'
                              }`}
                            >
                              {isSkd ? (
                                <>
                                  <Boxes className="w-3 h-3" />
                                  <span>SKD LINE</span>
                                </>
                              ) : (
                                <>
                                  <Factory className="w-3 h-3" />
                                  <span>FINISH LINE</span>
                                </>
                              )}
                            </span>

                            {/* Status */}
                            {isDone ? (
                              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Delivered (≤ 48h)</span>
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                                {getOrderStatusPresentation(order).label}
                              </span>
                            )}

                            {order.emergencyProduction && (
                              <span className="text-[10px] font-black bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full">
                                ⚡ URGENT
                              </span>
                            )}
                          </div>

                          {/* Party & City */}
                          <div className="flex items-center gap-2 flex-wrap text-xs">
                            <span className="font-black text-slate-900 uppercase">
                              {order.customerShopName || order.shopName || order.customerName}
                            </span>
                            <span className="text-slate-400">•</span>
                            <span className="font-bold text-slate-700">
                              📍 {order.customerCity || order.city || 'Gujarat'}
                            </span>
                          </div>

                          {/* Items and Timeline */}
                          <div className="text-[11px] text-slate-500 flex items-center gap-3">
                            <span>
                              Items: <strong className="text-slate-700">{itemsCount}</strong> ({totalPcs} pcs)
                            </span>
                            <span>•</span>
                            <span>
                              Timeline:{' '}
                              <strong className="text-slate-700">
                                {getOrderTimelineLabel(order).replace(/^Timeline:\\s*/, '')}
                              </strong>
                            </span>
                            {order.factoryInstructions && (
                              <>
                                <span>•</span>
                                <span className="text-amber-700 font-semibold truncate max-w-[200px]">
                                  "{order.factoryInstructions}"
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Quick 1-Click Print Button */}
                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePrintSingle(order);
                          }}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-98 transition-all"
                        >
                          <Printer className="w-3.5 h-3.5 text-amber-400" />
                          <span>Print Packing Slip</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer Bar */}
          <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
            <span className="text-xs text-slate-600 font-medium">
              Showing <strong>{filteredOrders.length}</strong> eligible jobs • Completed orders &gt;48h filtered out
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Direct Thermal Slip Preview & Print Modal */}
      {previewOrders && (
        <ThermalPrintModal
          orders={previewOrders}
          onClose={() => setPreviewOrders(null)}
        />
      )}
    </>
  );
};
