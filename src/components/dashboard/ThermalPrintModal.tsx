import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, Download, CheckCircle, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { OrderRecord } from '../../types';
import { ThermalPackingSlip } from './ThermalPackingSlip';
import { generateThermalPackingSlipPdf, downloadPdfBlob } from '../../utils/thermalPdfGenerator';

let thermalPrintSessionActive = false;

export interface ThermalMountingPcbVoucher {
  voucherNo: string;
  date: string;
  partyName: string;
  lines: { id?: string; itemType: 'Bare PCB' | 'SMD'; itemName: string; quantity: number }[];
}

const ThermalMountingPcbSlipPreview: React.FC<{ voucher: ThermalMountingPcbVoucher }> = ({ voucher }) => {
  const totalQuantity = voucher.lines.reduce((sum, line) => sum + Number(line.quantity || 0), 0);
  return (
    <div
      className="thermal-packing-slip thermal-mounting-pcb-slip mx-auto bg-white font-sans text-left text-black"
      style={{ width: '74mm', maxWidth: '74mm', boxSizing: 'border-box', padding: '4mm 0.5mm', border: '2px solid #000000', whiteSpace: 'normal', backgroundColor: '#ffffff', color: '#000000' }}
    >
      <div className="flex items-start justify-between gap-1 border-b-2 border-black py-1.5">
        <div className="min-w-0 flex-1">
          <div className="text-[8px] font-black uppercase tracking-widest">OUTWARD VOUCHER</div>
          <div className="break-all font-mono text-lg font-black leading-tight">{voucher.voucherNo}</div>
        </div>
        <div className="shrink-0 border-2 border-black bg-black px-2 py-1 font-mono text-[10px] font-black tracking-wider text-white">PCB ISSUE</div>
      </div>
      <div className="border-b-2 border-black py-2">
        <div className="text-[8px] font-black uppercase tracking-wider">ISSUED TO PARTY</div>
        <div className="mt-0.5 break-words text-sm font-black uppercase leading-tight">{voucher.partyName}</div>
        <div className="mt-1 text-[9px] font-bold">ISSUE DATE: {voucher.date}</div>
      </div>
      <div className="py-1.5">
        <div className="mb-1 border-b border-black pb-1 text-[8px] font-black uppercase tracking-wider">ISSUED PCB / SMD ITEMS</div>
        <table className="w-full table-fixed border-collapse text-left text-[9px]">
          <thead><tr className="border-b border-black text-[8px] font-black uppercase"><th className="w-[12%] py-1 pr-1">#</th><th className="w-[18%] py-1 pr-1">Type</th><th className="w-[48%] py-1 pr-1">Item</th><th className="w-[22%] py-1 text-right">Qty</th></tr></thead>
          <tbody>{voucher.lines.map((line, index) => <tr key={line.id || index} className="border-b border-slate-300 align-top">
            <td className="py-1.5 pr-1 font-bold">{index + 1}</td>
            <td className="py-1.5 pr-1 font-bold">{line.itemType === 'Bare PCB' ? 'PCB' : 'SMD'}</td>
            <td className="break-words py-1.5 pr-1 font-semibold">{line.itemName}</td>
            <td className="py-1.5 text-right font-black">{Number(line.quantity).toLocaleString('en-IN')} pcs</td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t-2 border-black py-1.5 font-mono text-[9px] font-black">
        <span>LINES: {voucher.lines.length}</span><span>TOTAL QTY: {totalQuantity.toLocaleString('en-IN')} PCS</span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 text-center text-[8px] font-bold uppercase">
        <div className="border-t border-black pt-1">Issued By</div>
        <div className="border-t border-black pt-1">Received By</div>
      </div>
    </div>
  );
};

interface ThermalPrintModalProps {
  orders: OrderRecord[];
  overrideRoute?: 'SKD' | 'FINISH';
  mountingPcbVoucher?: ThermalMountingPcbVoucher;
  onClose: () => void;
}

export const ThermalPrintModal: React.FC<ThermalPrintModalProps> = ({
  orders,
  overrideRoute,
  mountingPcbVoucher,
  onClose,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const printInProgressRef = useRef(false);
  const printUnlockTimerRef = useRef<number | null>(null);
  const releasePrintLockRef = useRef<() => void>(() => {});
  const [printing, setPrinting] = useState(false);
  const printPortalRef = useRef<HTMLDivElement>(null);

  // A source can contain repeated copies of the same order after refresh/merge.
  // Print each persisted order once per dialog session.
  const printableOrders = orders.filter((order, index, allOrders) =>
    allOrders.findIndex(candidate => String(candidate.id) === String(order.id)) === index
  );

  useEffect(() => {
    const releasePrintLock = () => releasePrintLockRef.current();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') releasePrintLockRef.current();
    };
    window.addEventListener('afterprint', releasePrintLock);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('afterprint', releasePrintLock);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (printUnlockTimerRef.current !== null) window.clearTimeout(printUnlockTimerRef.current);
      if (printInProgressRef.current) {
        thermalPrintSessionActive = false;
        printInProgressRef.current = false;
      }
    };
  }, []);

  // Check if any order has rejected items
  const hasRejectedItems = printableOrders.some(o => 
    (o.items || []).some(i => Boolean(i.isRejected || i.status === 'rejected' || i.rejected))
  );

  // Preference: Whether to omit rejected items from the printed slip (default true for clean factory floor routing)
  const [excludeRejected, setExcludeRejected] = useState(true);

  const handleBrowserPrint = async () => {
    if (thermalPrintSessionActive || printInProgressRef.current) return;
    const printPortal = printPortalRef.current;
    const slips = Array.from(
      printPortal?.querySelectorAll<HTMLElement>('.thermal-packing-slip') || []
    );

    if (slips.length === 0) {
      setErrorMsg('The packing slip is not ready to print. Please close and reopen the preview.');
      return;
    }
    if (!printPortal) return;
    thermalPrintSessionActive = true;
    printInProgressRef.current = true;
    document.querySelectorAll<HTMLElement>('#thermal-print-portal').forEach((portal) => {
      portal.removeAttribute('data-thermal-print-active');
    });
    printPortal.setAttribute('data-thermal-print-active', 'true');
    setPrinting(true);
    const releasePrintLock = () => {
      if (printUnlockTimerRef.current !== null) {
        window.clearTimeout(printUnlockTimerRef.current);
        printUnlockTimerRef.current = null;
      }
      printInProgressRef.current = false;
      thermalPrintSessionActive = false;
      printPortal.removeAttribute('data-thermal-print-active');
      setPrinting(false);
    };
    releasePrintLockRef.current = releasePrintLock;
    printUnlockTimerRef.current = window.setTimeout(() => releasePrintLockRef.current(), 60_000);

    try {
      const pageRules: string[] = [];
      const pageHeights: number[] = [];
      slips.forEach((slip, index) => {
        // CSS uses 96px per inch. Round up to 0.1mm so the final line is not clipped.
        // Reserve 8mm below the rendered slip so browser and printer rounding cannot push the slip onto a second page.
        const heightMm = Math.ceil((slip.getBoundingClientRect().height * 25.4 / 96) * 10) / 10 + 8;
        pageHeights.push(heightMm);
        if (slips.length > 1) {
          const pageName = `thermalSlip${index + 1}`;
          slip.style.setProperty('page', pageName);
          pageRules.push(`@page ${pageName} { size: 80mm ${heightMm}mm; margin: 0; }`);
        } else {
          // A global page rule is more consistently honored by browser print dialogs
          // than a named page for a single receipt.
          slip.style.removeProperty('page');
        }
      });

      let pageStyle = document.getElementById('thermal-slip-page-sizes') as HTMLStyleElement | null;
      if (!pageStyle) {
        pageStyle = document.createElement('style');
        pageStyle.id = 'thermal-slip-page-sizes';
        document.head.appendChild(pageStyle);
      }
      const singlePageRule = slips.length === 1
        ? `@page { size: 80mm ${pageHeights[0]}mm; margin: 0; }`
        : '';
      pageStyle.textContent = `@media print { ${singlePageRule} ${pageRules.join(' ')} }`;

      // Let the browser reflow with the exact receipt page size before opening its
      // native print dialog; otherwise some drivers retain the previous Letter layout.
      await new Promise<void>(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
      void document.documentElement.getBoundingClientRect();
      window.print();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not open the browser print dialog. Please try again.');
      releasePrintLockRef.current();
    }
  };

  const handleDownloadPdf = async () => {
    try {
      setDownloading(true);
      setErrorMsg('');
      const pdfBytes = await generateThermalPackingSlipPdf(printableOrders, { 
        overrideRoute, 
        excludeRejected 
      });
      const filename = printableOrders.length === 1
        ? `ThermalSlip_${printableOrders[0].masterOrderId || printableOrders[0].id}.pdf`
        : `Batch_ThermalSlips_${printableOrders.length}_Orders.pdf`;
      downloadPdfBlob(pdfBytes, filename);
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 3000);
    } catch (err: any) {
      console.error('Failed to generate thermal packing slip PDF:', err);
      setErrorMsg(err?.message || 'Could not generate PDF. Please try browser print.');
    } finally {
      setDownloading(false);
    }
  };

  return createPortal(
    <>
      {/* Global Print Style for 80mm Thermal Printers */}
      <style>{`
        @media print {
          @page {
            /* Each slip gets its exact page size in #thermal-slip-page-sizes. */
            margin: 0mm;
          }
          html, body {
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          /* Hide all application elements except thermal slips */
          body > *:not(#thermal-print-portal[data-thermal-print-active="true"]) {
            display: none !important;
          }
          #thermal-print-portal:not([data-thermal-print-active="true"]) {
            display: none !important;
          }
          #thermal-print-portal[data-thermal-print-active="true"] {
            display: block !important;
            position: absolute !important;
            top: 0 !important;
            right: auto !important;
            bottom: auto !important;
            left: 0 !important;
            width: 80mm !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          #thermal-print-portal > div {
            display: block !important;
            width: 80mm !important;
            max-width: 80mm !important;
            max-height: none !important;
            height: auto !important;
            overflow: visible !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .thermal-slip-list {
            display: block !important;
            flex: none !important;
            min-height: 0 !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            gap: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
          }
          .no-print {
            display: none !important;
          }
          .thermal-packing-slip {
            width: 74mm !important;
            max-width: 74mm !important;
            margin: 0 !important;
            padding: 4mm 0.5mm !important;
            box-sizing: border-box !important;
            border: 2px solid #000000 !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-before: avoid !important;
            break-before: avoid-page !important;
            white-space: nowrap !important;
            page-break-after: auto !important;
            break-after: auto !important;
            display: block !important;
          }
          .thermal-mounting-pcb-slip {
            white-space: normal !important;
          }
          .thermal-mounting-pcb-slip th,
          .thermal-mounting-pcb-slip td {
            white-space: normal !important;
            overflow-wrap: anywhere !important;
          }
          .thermal-packing-slip table {
            display: table !important;
            width: 100% !important;
          }
          .thermal-packing-slip thead {
            display: table-header-group !important;
          }
          .thermal-packing-slip tbody {
            display: table-row-group !important;
          }
          .thermal-packing-slip:not(:last-child) {
            page-break-after: always !important;
            break-after: page !important;
          }
          .thermal-packing-slip tfoot {
            display: table-footer-group !important;
          }
          .thermal-packing-slip tr {
            display: table-row !important;
          }
          .thermal-packing-slip td, .thermal-packing-slip th {
            display: table-cell !important;
          }
        }
      `}</style>

      <div
        id="thermal-print-portal"
        ref={printPortalRef}
        data-theme-overlay="true"
        className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-12 sm:pt-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto"
      >
        <div data-theme-surface-level="2" data-thermal-print-modal="true" className="bg-white w-full max-w-2xl my-auto sm:my-0 max-h-[calc(100dvh-3.75rem)] sm:max-h-[calc(100dvh-1.5rem)] rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
          {/* Header */}
          <div data-theme-navigation className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between gap-2 border-b border-slate-800 shrink-0 no-print">
            <div className="flex items-center gap-2 min-w-0">
              <Printer className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <h3 data-theme-foreground="navigation" className="font-bold text-sm truncate">
                  Packing Slip Preview
                </h3>
                <p className="text-[11px] text-slate-300 truncate">
                  {mountingPcbVoucher
                    ? `Outward voucher ${mountingPcbVoucher.voucherNo} • ${mountingPcbVoucher.partyName}`
                    : printableOrders.length === 1
                      ? `Order #${printableOrders[0].masterOrderId || printableOrders[0].id} • Ready to print`
                      : `Batch Print: ${printableOrders.length} Orders Selected`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              data-theme-button="close"
              aria-label="Close Packing Slip Preview"
              className="text-slate-400 hover:text-white p-1.5 rounded-lg cursor-pointer transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Action Bar */}
          <div className="p-3 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 no-print">
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-700">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>Packing Slip (80mm paper • 74mm slip • flush left on 80mm paper)</span>
              </div>

              {/* Rejected Items Display Option */}
              {hasRejectedItems && (
                <button
                  type="button"
                  onClick={() => setExcludeRejected(!excludeRejected)}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-all flex items-center gap-1.5 cursor-pointer ${
                    excludeRejected
                      ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                  title={excludeRejected ? "Click to show rejected rows with strike-through" : "Click to hide rejected rows completely from print"}
                >
                  {excludeRejected ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5 text-amber-700" />
                      <span>Rejected Rows Hidden ✓</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5 text-slate-500" />
                      <span>Showing Strikethrough (0 Pcs)</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!mountingPcbVoucher && <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloading}
                className="px-3.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-98 transition-all disabled:opacity-50"
              >
                <Download className="w-4 h-4 text-slate-600" />
                <span>{downloading ? 'Building PDF...' : 'Download PDF'}</span>
              </button>}

              <button
                type="button"
                onClick={handleBrowserPrint}
                disabled={printing}
                className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-98 transition-all disabled:cursor-wait disabled:opacity-60"
              >
                <Printer className="w-4 h-4 text-slate-950" />
                <span>{printing ? 'Opening print dialog…' : mountingPcbVoucher ? 'Print Outward Slip' : 'Print Packing Slip'}</span>
              </button>
            </div>
          </div>

          {/* Alert / Feedback */}
          {downloadSuccess && (
            <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 text-xs font-bold text-emerald-800 flex items-center gap-2 no-print">
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Packing slip PDF downloaded successfully! Check your downloads folder.</span>
            </div>
          )}

          {errorMsg && (
            <div className="bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs font-bold text-rose-800 flex items-center gap-2 no-print">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Notice if rejected items exist */}
          {hasRejectedItems && (
            <div className="bg-amber-50/80 border-b border-amber-200 px-4 py-1.5 text-[11px] text-amber-900 font-medium flex items-center justify-between no-print">
              <span>
                ⚠️ This order contains rejected / cancelled line item(s). {excludeRejected ? 'They are excluded from the job card to prevent factory misproduction.' : 'They are printed with bold strikethrough, 0 qty, and rejected badge.'}
              </span>
              <button
                type="button"
                onClick={() => setExcludeRejected(!excludeRejected)}
                className="font-bold underline text-amber-950 cursor-pointer ml-2 text-[10px]"
              >
                {excludeRejected ? 'Show Strikethrough' : 'Hide Them'}
              </button>
            </div>
          )}

          {/* Slip Content Viewport */}
          <div data-thermal-preview-viewport="true" className="thermal-slip-list px-3 py-5 pb-12 sm:p-6 overflow-y-auto overflow-x-auto min-h-0 flex-1 bg-slate-200/80 flex flex-col items-center gap-4">
            {mountingPcbVoucher ? (
              <div className="shrink-0 mx-auto">
                <ThermalMountingPcbSlipPreview voucher={mountingPcbVoucher} />
              </div>
            ) : printableOrders.map((ord, idx) => (
              <div key={ord.id || idx} className="shrink-0 mx-auto">
                <ThermalPackingSlip
                  order={ord}
                  overrideRoute={overrideRoute}
                  isBatch={printableOrders.length > 1}
                  excludeRejected={excludeRejected}
                />
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="bg-slate-50 p-3 sm:p-4 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0 no-print">
            <span className="text-[11px] text-slate-500 truncate">
              {mountingPcbVoucher ? 'Format: 80mm paper • 74mm slip • Outward item list' : 'Format: Standard 4" Slip • Single Row Per Item • Scannable QR Code'}
            </span>
            <button
              type="button"
              onClick={onClose}
              data-theme-button="secondary"
              className="px-4 py-1.5 text-xs font-bold text-slate-700 bg-slate-200 hover:bg-slate-300 rounded-xl cursor-pointer shrink-0"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </>,
    document.body
  );
};
