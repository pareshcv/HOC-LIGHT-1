import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { OrderRecord, OrderItem } from '../../types';
import { formatOrderItemLine } from '../../utils/universalOrderItemUtils';

interface ThermalPackingSlipProps {
  order: OrderRecord;
  overrideRoute?: 'SKD' | 'FINISH';
  className?: string;
  isBatch?: boolean;
  excludeRejected?: boolean;
}

export const ThermalPackingSlip: React.FC<ThermalPackingSlipProps> = ({
  order,
  overrideRoute,
  className = '',
  isBatch = false,
  excludeRejected = true,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const slipRef = useRef<HTMLDivElement>(null);

  const route: 'SKD' | 'FINISH' = overrideRoute || (
    order.factoryDivision === 'RAW_MATERIAL' ||
    order.orderSource === 'DIRECT_SKD' ||
    order.orderType === 'SKD'
      ? 'SKD'
      : 'FINISH'
  );

  const orderId = order.masterOrderId || order.id;

  useEffect(() => {
    let isMounted = true;
    QRCode.toDataURL(orderId, {
      margin: 1,
      width: 256,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#ffffff'
      }
    })
      .then((url) => {
        if (isMounted) setQrDataUrl(url);
      })
      .catch((err) => {
        console.error('Failed to generate QR code for thermal slip:', err);
      });
    return () => {
      isMounted = false;
    };
  }, [orderId]);

  useLayoutEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const slip = slipRef.current;
      if (!slip) return;
      slip.querySelectorAll<HTMLElement>('[data-fit-print-line]').forEach((line) => {
        const parentWidth = line.parentElement?.clientWidth || 0;
        if (parentWidth <= 0) return;
        line.style.whiteSpace = 'nowrap';
        if (getComputedStyle(line).display === 'inline') line.style.display = 'inline-block';
        line.style.maxWidth = '100%';
        line.style.overflow = 'visible';
        line.style.fontSize = '';
        const naturalWidth = line.scrollWidth;
        if (naturalWidth > parentWidth) {
          const baseFontSize = Number.parseFloat(getComputedStyle(line).fontSize) || 8;
          line.style.fontSize = `${Math.max(5, baseFontSize * parentWidth / naturalWidth)}px`;
        }
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [order.id, excludeRejected]);

  const rawItems: OrderItem[] = order.items && order.items.length > 0 ? order.items : [];

  const checkIsRejected = (item: any) => Boolean(
    item.isRejected || 
    item.status === 'rejected' || 
    item.rejected || 
    item.itemStatus === 'rejected' || 
    item.isCancelled || 
    item.cancelled ||
    item.cancellationStatus === 'APPROVED'
  );

  // Filter items based on excludeRejected preference (DEFAULT: TRUE so cancelled/rejected items are excluded from print)
  const items: OrderItem[] = excludeRejected
    ? rawItems.filter(item => !checkIsRejected(item))
    : rawItems;

  const activeItemsCount = rawItems.filter(item => !checkIsRejected(item)).length;
  const rejectedItemsCount = rawItems.length - activeItemsCount;

  let totalOrdered = 0;
  let totalReady = 0;
  let totalToMake = 0;

  // Strict calculation: Rejected / cancelled items are NEVER added to totals
  rawItems.forEach((item) => {
    const isRej = checkIsRejected(item);
    if (!isRej) {
      const q = Number(item.quantity) || item.orderedQuantity || 0;
      const r = item.readyStockQty ?? 0;
      const m = item.toManufactureQty ?? (q - r > 0 ? q - r : 0);
      totalOrdered += q;
      totalReady += r;
      totalToMake += m;
    }
  });

  const shopName = (order.customerShopName || order.shopName || order.customerName || 'DIRECT CUSTOMER').toUpperCase();
  const cityName = (order.customerCity || order.city || 'GUJARAT').toUpperCase();
  const currentDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const currentTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  return (
    <div
      ref={slipRef}
      id={`thermal-slip-${order.id}`}
      data-order-id={order.id}
      className={`thermal-packing-slip bg-white text-black font-sans w-full max-w-[272px] mx-auto border-2 border-black rounded-none shadow-none leading-normal text-left ${
        isBatch ? 'break-after-page mb-6' : ''
      } ${className}`}
      style={{
        width: '72mm',
        maxWidth: '72mm',
        boxSizing: 'border-box',
        padding: '4mm 1.5mm 4mm 2mm',
        border: '2px solid #000000',
        whiteSpace: 'nowrap',
        backgroundColor: '#ffffff',
        color: '#000000',
      }}
    >
      {/* 1. Header Banner */}
      <div className="border-b-2 border-black pb-1 text-center">
        <div className="text-[11px] font-black tracking-wider uppercase text-black">
          HOC LIGHTING SOLUTIONS
        </div>
        <div className="text-[9px] font-bold text-black uppercase tracking-tight">
          FACTORY PACKING SLIP & JOB CARD
        </div>
        <div className="flex items-center justify-between text-[8px] font-mono text-gray-800 mt-0.5 px-0.5">
          <span>Date: {currentDate} {currentTime}</span>
          <span>Printed By: Factory Head</span>
        </div>
      </div>

      {/* 2. MANDATORY ON TOP: ORDER ID + LINE (SKD OR FINISH LINE - ONLY FINISH LINE OR SKD, NO ROUTE WORD) */}
      <div className="border-b-2 border-black py-1.5">
        <div className="flex items-center justify-between gap-1">
          <div className="min-w-0 flex-1">
            <div className="text-[8px] font-black uppercase tracking-widest text-black">
              ORDER ID:
            </div>
            <div data-fit-print-line className="text-xl sm:text-2xl font-black font-mono tracking-tight text-black leading-none mt-0.5">
              #{orderId}
            </div>
          </div>
          <div className="text-right">
            <div className="inline-block px-2.5 py-1 bg-black text-white font-mono font-black text-xs sm:text-sm tracking-wider rounded-none border-2 border-black">
              {route === 'SKD' ? 'SKD' : 'FINISH LINE'}
            </div>
          </div>
        </div>
      </div>

      {/* 3. BIG & BOLD PARTY NAME & CITY WITH SCANNABLE QR CODE */}
      <div className="border-b-2 border-black py-2">
        <div className="flex items-start justify-between gap-1.5">
          <div className="flex-1 min-w-0 pr-0.5">
            <div className="text-[8px] font-black uppercase tracking-wider text-black">
              PARTY / SHOP NAME:
            </div>
            <div data-fit-print-line className="text-sm font-black uppercase text-black leading-tight break-words mt-0.5">
              {shopName}
            </div>
            {order.customerName && order.customerName.toUpperCase() !== shopName && (
              <div data-fit-print-line className="text-[10px] font-bold text-gray-900 mt-0.5">
                Contact: {order.customerName}
              </div>
            )}

            <div className="text-[8px] font-black uppercase tracking-wider text-black mt-1.5">
              CITY & DESTINATION:
            </div>
            <div data-fit-print-line className="text-xs font-black uppercase text-black leading-tight mt-0.5">
              📍 {cityName}
            </div>
            {order.customerMobile && (
              <div data-fit-print-line className="text-[10px] font-mono font-bold text-black mt-0.5">
                Ph: +91 {order.customerMobile}
              </div>
            )}
          </div>

          {/* QR Code Container - Scannable for mobile scanners */}
          <div className="shrink-0 flex flex-col items-center justify-center p-0.5 border-2 border-black bg-white self-center">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="Order QR" className="w-[76px] h-[76px] object-contain" />
            ) : (
              <div className="w-[76px] h-[76px] border border-dashed border-black flex items-center justify-center text-[9px] font-mono">
                QR CODE
              </div>
            )}
            <span className="text-[8px] font-mono font-black tracking-wider mt-0.5 text-center">
              SCAN ORDER
            </span>
          </div>
        </div>
      </div>

      {/* 4. TIMELINE & PRIORITY SPECIFICATION */}
      <div className="border-b-2 border-black py-1 text-[10px] font-mono">
        <div className="flex items-center justify-between font-black">
          <span>
            DELIVERY:{' '}
            {order.deliveryTimeline
              ? `${order.deliveryTimeline} DAYS`
              : order.dueDate
              ? `DUE: ${order.dueDate}`
              : 'STANDARD SLA'}
          </span>
          <span className="text-black font-black uppercase text-[9px] px-1 bg-gray-200 border border-black">
            {order.emergencyProduction ? '⚡ URGENT' : (order.priorityStatus || 'NORMAL')}
          </span>
        </div>
        <div className="flex items-center justify-between text-[8px] text-gray-800 mt-0.5 font-bold">
          <span>Order Date: {order.date || new Date(order.createdAt).toLocaleDateString()}</span>
          <span>Source: {order.orderSource === 'DIRECT_SKD' ? 'SKD Kit' : 'Production'}</span>
        </div>
      </div>

      {/* 5. SUMMARY QUANTITIES - STRICTLY NON-REJECTED TOTALS */}
      <div className="border-b-2 border-black py-1 bg-gray-100 font-mono text-[10px] px-0.5 font-bold flex items-center justify-between">
        <div className="flex items-center gap-0.5">
          <span>TOTALS:</span>
          {rejectedItemsCount > 0 && (
            <span className="text-[8px] bg-black text-white px-0.5 py-0.2 rounded-none font-sans font-bold">
              {rejectedItemsCount} REJ EXCL
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-[10px]">
          <span>Ord: <strong className="font-black text-black">{totalOrdered}</strong></span>
          <span>|</span>
          <span>Rdy: <strong className="font-black text-black">{totalReady}</strong></span>
          <span>|</span>
          <span>
            {route === 'SKD' ? 'ISS' : 'MK'}: <strong className="font-black text-black">{totalToMake}</strong>
          </span>
        </div>
      </div>

      {/* 6. ORDER LINE ITEMS - MANDATORY: 1 ROW PER ITEM (NO CUTTING) */}
      <div className="py-1.5 border-b-2 border-black">
        <div className="text-[8px] font-black uppercase tracking-wider mb-0.5 flex items-center justify-between">
          <span>ORDER LINE ITEMS (1 ROW PER ITEM):</span>
          <span className="font-mono">
            {activeItemsCount} ACTIVE{rejectedItemsCount > 0 ? ` (${rejectedItemsCount} REJ)` : ''}
          </span>
        </div>

        <table className="w-full border-collapse text-[9px] table-fixed">
          <thead>
            <tr className="border-y-2 border-black bg-black text-white font-black">
              <th className="py-0.5 px-0.5 text-center w-[18px] border-r border-white">#</th>
              <th className="py-0.5 px-1 text-left border-r border-white">MODEL & TECHNICAL SPECS</th>
              <th className="py-0.5 px-0.5 text-center w-[30px] border-r border-white">ORD</th>
              <th className="py-0.5 px-0.5 text-center w-[30px] border-r border-white">RDY</th>
              <th className="py-0.5 px-0.5 text-center w-[34px]">{route === 'SKD' ? 'ISS' : 'MK'}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => {
              const isRej = checkIsRejected(item);
              const q = Number(item.quantity) || item.orderedQuantity || 0;
              const r = item.readyStockQty ?? 0;
              const m = item.toManufactureQty ?? (q - r > 0 ? q - r : 0);

              const universalLine = formatOrderItemLine(item, {});

              return (
                <tr
                  key={item.id || idx}
                  className={`border-b border-black ${isRej ? 'bg-gray-100 text-gray-500' : 'hover:bg-gray-50'}`}
                  style={{
                    pageBreakInside: 'avoid',
                    ...(isRej ? { backgroundColor: '#f3f4f6', color: '#6b7280' } : {})
                  }}
                >
                  <td 
                    className="py-1 px-1 text-center font-bold font-mono border-r border-black align-middle text-[10px]"
                    style={isRej ? { textDecoration: 'line-through', textDecorationThickness: '2px', textDecorationColor: '#000000', color: '#888888' } : undefined}
                  >
                    {idx + 1}
                  </td>
                  <td className="py-1 px-1 font-semibold border-r border-black align-middle leading-tight break-words">
                    <div 
                      className={`font-mono font-black text-[11px] tracking-tight flex items-center gap-1.5 flex-wrap ${
                        isRej ? 'text-gray-600' : 'text-black'
                      }`}
                      style={isRej ? { textDecoration: 'line-through', textDecorationThickness: '2.5px', textDecorationColor: '#000000', color: '#4b5563' } : undefined}
                    >
                      <span data-fit-print-line style={isRej ? { textDecoration: 'line-through', textDecorationThickness: '2.5px', textDecorationColor: '#000000' } : undefined}>
                        {universalLine || item.modelNumber || `Item #${idx + 1}`}
                      </span>
                      {isRej && (
                        <span 
                          className="no-underline inline-block px-1 py-0.5 bg-black text-white text-[8px] font-mono font-black uppercase tracking-wider rounded-none shrink-0"
                          style={{ textDecoration: 'none' }}
                        >
                          ❌ REJECTED (0 PCS)
                        </span>
                      )}
                    </div>
                    {item.notes && (
                      <div 
                        className={`text-[9px] ${isRej ? 'text-gray-400' : 'text-gray-600'} italic`}
                        style={isRej ? { textDecoration: 'line-through', textDecorationThickness: '1.5px', textDecorationColor: '#000000' } : undefined}
                      >
                        Note: {item.notes}
                      </div>
                    )}
                  </td>
                  <td 
                    className="py-1 px-0.5 text-center font-black font-mono border-r border-black align-middle text-[11px]"
                    style={isRej ? { textDecoration: 'line-through', textDecorationThickness: '2px', textDecorationColor: '#000000', color: '#000000' } : undefined}
                  >
                    {isRej ? (
                      <div className="flex flex-col items-center leading-none">
                        <span className="text-[8px] line-through text-gray-500" style={{ textDecoration: 'line-through', textDecorationColor: '#000' }}>
                          {q}
                        </span>
                        <span className="text-[10px] font-black text-black">
                          0
                        </span>
                      </div>
                    ) : (
                      q
                    )}
                  </td>
                  <td 
                    className="py-1 px-0.5 text-center font-bold font-mono border-r border-black align-middle text-[11px]"
                    style={isRej ? { textDecoration: 'line-through', textDecorationThickness: '1.5px', textDecorationColor: '#000000', color: '#888888' } : undefined}
                  >
                    {isRej ? 0 : r}
                  </td>
                  <td 
                    className="py-1 px-0.5 text-center font-black font-mono align-middle text-[11px]"
                    style={isRej ? { textDecoration: 'line-through', textDecorationThickness: '1.5px', textDecorationColor: '#000000', color: '#888888' } : undefined}
                  >
                    {isRej ? 0 : m}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-black bg-gray-100 font-black font-mono text-[10px]">
              <td colSpan={2} className="py-1 px-1.5 text-left border-r border-black">
                TOTAL: {activeItemsCount} ACTIVE ITEMS
                {rejectedItemsCount > 0 && ` (${rejectedItemsCount} REJECTED EXCLUDED)`}
              </td>
              <td className="py-1 text-center border-r border-black text-[11px] font-black">{totalOrdered}</td>
              <td className="py-1 text-center border-r border-black text-[11px] font-bold">{totalReady}</td>
              <td className="py-1 text-center text-[11px] font-black">{totalToMake}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* 7. SPECIAL INSTRUCTIONS & NOTES */}
      <div className="border-b-2 border-black py-2">
        <div className="text-[9px] font-black uppercase tracking-wider text-black">
          SPECIAL INSTRUCTIONS / FACTORY REMARKS:
        </div>
        <div data-fit-print-line className="text-[9px] font-medium text-black mt-0.5 p-1 bg-gray-50 border border-black/30 break-words leading-tight min-h-[24px]">
          {order.factoryInstructions || order.notes || (
            <span className="text-gray-500 italic">Standard assembly, QC, and packaging workflow.</span>
          )}
        </div>
      </div>

      {/* 8. SHOP FLOOR STAGE SIGN-OFF CHECKLIST */}
      <div className="border-b-2 border-black py-2">
        <div className="text-[9px] font-black uppercase tracking-wider text-black mb-1">
          PRODUCTION FLOOR SIGN-OFF CHECKLIST:
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[9px] font-mono text-black">
          <div className="border border-black p-1 flex items-center justify-between">
            <span>[ ] Mat. Issued:</span>
            <span className="text-gray-400">______</span>
          </div>
          <div className="border border-black p-1 flex items-center justify-between">
            <span>[ ] Assembly Done:</span>
            <span className="text-gray-400">______</span>
          </div>
          <div className="border border-black p-1 flex items-center justify-between">
            <span>[ ] QC Verified:</span>
            <span className="text-gray-400">______</span>
          </div>
          <div className="border border-black p-1 flex items-center justify-between">
            <span>[ ] Packed / Ready:</span>
            <span className="text-gray-400">______</span>
          </div>
        </div>
      </div>

      {/* 9. PERFORATION CUT LINE */}
      <div className="pt-2 text-center text-[9px] font-mono text-gray-500 tracking-widest uppercase">
        - - - - - - - - - - - - - - CUT HERE - - - - - - - - - - - - - -
      </div>
    </div>
  );
};
