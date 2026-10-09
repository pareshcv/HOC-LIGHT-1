import React, { useState, useRef } from 'react';
import { 
  Paperclip, 
  ImageIcon, 
  FileSpreadsheet, 
  FileText, 
  X, 
  CheckCircle2, 
  Eye, 
  Sparkles, 
  Clipboard, 
  Table as TableIcon
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { compressImageFile } from '../../utils/imageCompression';

export interface RichWhatsAppPasteBoxProps {
  onFileSelect: (url: string, fileName: string, fileType?: string) => void;
  fileUrl: string;
  fileName: string;
  label?: string;
  required?: boolean;
  accentColor?: 'amber' | 'orange' | 'emerald' | 'blue' | 'indigo';
  placeholderText?: string;
}

export const RichWhatsAppPasteBox: React.FC<RichWhatsAppPasteBoxProps> = ({
  onFileSelect,
  fileUrl,
  fileName,
  label = 'Upload PI Document (PDF / Scan / Excel Paste)',
  required = false,
  accentColor = 'amber',
  placeholderText = 'Paste copied Excel table (Ctrl+V), paste screenshot image, drop file, or choose file...'
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [pastedTableData, setPastedTableData] = useState<string[][] | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusNote, setStatusNote] = useState<string>('');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const tableRenderRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Accent styles mapping
  const colorMap = {
    amber: {
      border: 'border-amber-400 focus-within:border-amber-500 focus-within:ring-amber-200',
      badge: 'bg-amber-100 text-amber-800 border-amber-300',
      btn: 'bg-amber-500 hover:bg-amber-400 text-slate-950',
      ring: 'ring-amber-400'
    },
    orange: {
      border: 'border-orange-400 focus-within:border-orange-500 focus-within:ring-orange-200',
      badge: 'bg-orange-100 text-orange-800 border-orange-300',
      btn: 'bg-orange-600 hover:bg-orange-500 text-white',
      ring: 'ring-orange-400'
    },
    emerald: {
      border: 'border-emerald-400 focus-within:border-emerald-500 focus-within:ring-emerald-200',
      badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      btn: 'bg-emerald-600 hover:bg-emerald-500 text-white',
      ring: 'ring-emerald-400'
    },
    blue: {
      border: 'border-blue-400 focus-within:border-blue-500 focus-within:ring-blue-200',
      badge: 'bg-blue-100 text-blue-800 border-blue-300',
      btn: 'bg-blue-600 hover:bg-blue-500 text-white',
      ring: 'ring-blue-400'
    },
    indigo: {
      border: 'border-indigo-400 focus-within:border-indigo-500 focus-within:ring-indigo-200',
      badge: 'bg-indigo-100 text-indigo-800 border-indigo-300',
      btn: 'bg-indigo-600 hover:bg-indigo-500 text-white',
      ring: 'ring-indigo-400'
    }
  };

  const currentTheme = colorMap[accentColor] || colorMap.amber;

  // Helper to upload data URL to server or return as data URL
  const uploadDataUrl = async (dataUrl: string, name: string): Promise<string> => {
    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl, name })
      });
      if (res.ok) {
        const d = await res.json();
        if (d.url) return d.url;
      }
    } catch (err) {
      console.warn('Server upload fallback to data URL:', err);
    }
    return dataUrl;
  };

  // Process standard file input or drop
  const handleFile = async (file: File) => {
    if (!file) return;
    setIsProcessing(true);
    setStatusNote(`Processing ${file.name}...`);

    try {
      if (file.type.startsWith('image/')) {
        const compressed = await compressImageFile(file, { maxDimension: 1200, quality: 0.82 });
        const finalUrl = await uploadDataUrl(compressed.dataUrl, file.name);
        onFileSelect(finalUrl, file.name, 'image');
        setStatusNote(`✓ Image attached successfully`);
      } else if (file.type === 'application/pdf') {
        const reader = new FileReader();
        reader.onload = async (e) => {
          const res = e.target?.result as string;
          const finalUrl = await uploadDataUrl(res, file.name);
          onFileSelect(finalUrl, file.name, 'pdf');
          setStatusNote(`✓ PDF document attached`);
        };
        reader.readAsDataURL(file);
      } else {
        const reader = new FileReader();
        reader.onload = async (e) => {
          const res = e.target?.result as string;
          const finalUrl = await uploadDataUrl(res, file.name);
          onFileSelect(finalUrl, file.name, file.type);
          setStatusNote(`✓ File attached: ${file.name}`);
        };
        reader.readAsDataURL(file);
      }
    } catch (err) {
      console.error('File process error:', err);
      setStatusNote('Error processing file');
    } finally {
      setIsProcessing(false);
    }
  };

  // Convert tab-separated text (Excel copy) to structured array
  const parseTSV = (text: string): string[][] => {
    const lines = text.trim().split(/\r?\n/);
    return lines.map(line => line.split('\t').map(cell => cell.trim()));
  };

  // Convert parsed table rows to crisp rendered PNG image via HTML canvas
  const renderTableToImage = async (rows: string[][]): Promise<{ dataUrl: string; name: string }> => {
    if (!tableRenderRef.current) throw new Error('Render container missing');

    await new Promise(resolve => setTimeout(resolve, 60));

    const canvas = await html2canvas(tableRenderRef.current, {
      scale: 2, // High DPI capture
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false
    });

    const dataUrl = canvas.toDataURL('image/png', 0.95);
    const timestamp = new Date().toISOString().replace(/[-:T.]/g, '').slice(0, 14);
    const name = `Excel_Pasted_PI_Table_${timestamp}.png`;
    return { dataUrl, name };
  };

  // Paste Event Handler (WhatsApp-style)
  const handlePaste = async (e: React.ClipboardEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const clipboardData = e.clipboardData;
    if (!clipboardData) return;

    setIsProcessing(true);
    setStatusNote('Pasting clipboard content...');

    try {
      // 1. Check for pasted image files or screenshots
      const items = Array.from(clipboardData.items || []);
      const imageItem = items.find(item => item.type.startsWith('image/'));

      if (imageItem) {
        const file = imageItem.getAsFile();
        if (file) {
          const timestamp = new Date().toISOString().replace(/[-:T.]/g, '').slice(0, 14);
          const screenshotName = `Pasted_Screenshot_${timestamp}.png`;
          const compressed = await compressImageFile(file, { maxDimension: 1200, quality: 0.82 });
          const finalUrl = await uploadDataUrl(compressed.dataUrl, screenshotName);
          onFileSelect(finalUrl, screenshotName, 'image');
          setPastedTableData(null);
          setStatusNote('✓ Screenshot image pasted successfully!');
          setIsProcessing(false);
          return;
        }
      }

      // 2. Check for pasted Excel table or TSV data
      const pastedHtml = clipboardData.getData('text/html');
      const pastedPlain = clipboardData.getData('text/plain');

      if (pastedHtml && pastedHtml.includes('<table')) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(pastedHtml, 'text/html');
        const table = doc.querySelector('table');
        if (table) {
          const rowsArr: string[][] = [];
          const trs = table.querySelectorAll('tr');
          trs.forEach(tr => {
            const rowCells: string[] = [];
            const tds = tr.querySelectorAll('th, td');
            tds.forEach(td => rowCells.push(td.textContent?.trim() || ''));
            if (rowCells.length > 0) rowsArr.push(rowCells);
          });

          if (rowsArr.length > 0) {
            setPastedTableData(rowsArr);
            setTimeout(async () => {
              try {
                const { dataUrl, name } = await renderTableToImage(rowsArr);
                const finalUrl = await uploadDataUrl(dataUrl, name);
                onFileSelect(finalUrl, name, 'image');
                setStatusNote(`✓ Pasted Excel Table (${rowsArr.length} rows) converted to PI document image!`);
              } catch (renderErr) {
                console.error('Table capture error:', renderErr);
                setStatusNote('Failed to capture table image');
              } finally {
                setIsProcessing(false);
              }
            }, 100);
            return;
          }
        }
      }

      // 3. Check for TSV plain text (Excel / Spreadsheet cell copy)
      if (pastedPlain && (pastedPlain.includes('\t') || pastedPlain.includes('\n'))) {
        const rowsArr = parseTSV(pastedPlain);
        if (rowsArr.length > 0 && rowsArr[0].length > 1) {
          setPastedTableData(rowsArr);
          setTimeout(async () => {
            try {
              const { dataUrl, name } = await renderTableToImage(rowsArr);
              const finalUrl = await uploadDataUrl(dataUrl, name);
              onFileSelect(finalUrl, name, 'image');
              setStatusNote(`✓ Pasted Excel Table (${rowsArr.length} rows) converted to PI document image!`);
            } catch (renderErr) {
              console.error('TSV table capture error:', renderErr);
              setStatusNote('Failed to capture table image');
            } finally {
              setIsProcessing(false);
            }
          }, 100);
          return;
        }
      }

      // 4. Plain Text fallback
      if (pastedPlain && pastedPlain.trim().length > 0) {
        const textRows = [[ 'Pasted Proforma Text Note' ], [ pastedPlain.trim() ]];
        setPastedTableData(textRows);
        setTimeout(async () => {
          try {
            const { dataUrl, name } = await renderTableToImage(textRows);
            const finalUrl = await uploadDataUrl(dataUrl, name);
            onFileSelect(finalUrl, name, 'image');
            setStatusNote('✓ Pasted text rendered as document image!');
          } catch (renderErr) {
            console.error('Text capture error:', renderErr);
          } finally {
            setIsProcessing(false);
          }
        }, 100);
        return;
      }

      setStatusNote('No compatible image, file, or Excel table found in clipboard.');
    } catch (err) {
      console.error('Paste handler error:', err);
      setStatusNote('Error handling paste');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle Drag & Drop
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsHovered(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const clearAttachment = () => {
    onFileSelect('', '', '');
    setPastedTableData(null);
    setStatusNote('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const isImage = fileUrl.startsWith('data:image/') || fileUrl.includes('/uploads/') || fileUrl.match(/\.(png|jpg|jpeg|webp|gif)$/i);
  const isPdf = fileUrl.startsWith('data:application/pdf') || fileUrl.match(/\.pdf$/i);

  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <div className="flex items-center justify-between">
          <label className="block text-xs font-bold text-slate-800">
            {label} {required && <span className="text-rose-500">*</span>}
          </label>
          <span className="text-[10px] text-slate-500 font-medium flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-emerald-600 animate-pulse" />
            WhatsApp Paste (Ctrl+V) Enabled
          </span>
        </div>
      )}

      {/* Main WhatsApp Style Paste Box */}
      <div
        ref={containerRef}
        tabIndex={0}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onPaste={handlePaste}
        onDragOver={(e) => { e.preventDefault(); setIsHovered(true); }}
        onDragLeave={() => setIsHovered(false)}
        onDrop={handleDrop}
        className={`relative rounded-2xl border-2 transition-all cursor-pointer p-3 sm:p-4 outline-none ${
          isHovered 
            ? 'border-emerald-500 bg-emerald-50/50 shadow-md' 
            : isFocused 
              ? `${currentTheme.border} bg-slate-50/90 shadow-md ring-2` 
              : fileUrl 
                ? 'border-emerald-300 bg-emerald-50/30' 
                : 'border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-slate-100/80'
        }`}
      >
        {/* Hidden File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,image/*,.csv,.xlsx"
          onChange={(e) => {
            if (e.target.files && e.target.files[0]) {
              handleFile(e.target.files[0]);
            }
          }}
          className="hidden"
        />

        {/* State A: File or Image or Pasted Data is Already Attached */}
        {fileUrl ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-emerald-200 shadow-xs">
              <div className="flex items-center gap-3 overflow-hidden">
                {isImage ? (
                  <div className="relative w-12 h-12 rounded-lg bg-slate-100 overflow-hidden shrink-0 border border-slate-200">
                    <img src={fileUrl} alt="PI Preview" className="w-full h-full object-cover" />
                  </div>
                ) : isPdf ? (
                  <div className="w-12 h-12 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                    <FileText className="w-6 h-6" />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-900 truncate">{fileName || 'Attached PI Document'}</span>
                  </div>
                  <p className="text-[10px] text-emerald-700 font-medium truncate mt-0.5">
                    {isImage ? '✓ Image Document Ready' : isPdf ? '✓ PDF Document Attached' : '✓ Document Attached'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {isImage && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setPreviewModalOpen(true); }}
                    className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
                    title="View Full Preview"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); clearAttachment(); }}
                  className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                  title="Remove Attachment"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Hint to paste over or re-upload */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span>Need to change? Press <strong>Ctrl + V</strong> to paste new screenshot/Excel, or drop new file.</span>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
                className="text-emerald-700 font-bold hover:underline cursor-pointer"
              >
                Browse File
              </button>
            </div>
          </div>
        ) : (
          /* State B: Empty Box waiting for Paste / Drop / File Select */
          <div className="flex flex-col items-center justify-center py-3 text-center space-y-3">
            <div className="flex items-center justify-center gap-2">
              <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shadow-xs">
                <Clipboard className="w-5 h-5 animate-bounce" />
              </div>
              <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center shadow-xs">
                <ImageIcon className="w-5 h-5" />
              </div>
              <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-800 flex items-center justify-center shadow-xs">
                <TableIcon className="w-5 h-5" />
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-slate-900">
                {placeholderText}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 max-w-md">
                Copy rows from <strong>Excel</strong> or take a <strong>Screenshot</strong> & press <kbd className="px-1.5 py-0.5 bg-slate-200 border border-slate-300 rounded-md text-[10px] font-mono text-slate-800 font-bold">Ctrl + V</kbd> directly inside this box!
              </p>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
                className={`px-4 py-1.5 text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer ${currentTheme.btn}`}
              >
                <Paperclip className="w-3.5 h-3.5" />
                Choose File (PDF/Image)
              </button>
            </div>

            {/* Supported Badges */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <TableIcon className="w-3 h-3" /> Excel Direct Paste
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                <ImageIcon className="w-3 h-3" /> Screenshot Paste
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                <FileText className="w-3 h-3" /> PDF / Images / Drag-Drop
              </span>
            </div>
          </div>
        )}

        {/* Processing Indicator */}
        {isProcessing && (
          <div className="absolute inset-0 bg-white/90 backdrop-blur-xs rounded-2xl flex items-center justify-center gap-2 z-10">
            <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
            <span className="text-xs font-bold text-emerald-900">{statusNote || 'Processing paste...'}</span>
          </div>
        )}
      </div>

      {/* Status note banner if present */}
      {statusNote && !isProcessing && (
        <div className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center justify-between ${
          statusNote.includes('✓') 
            ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' 
            : 'bg-slate-100 border border-slate-200 text-slate-700'
        }`}>
          <span>{statusNote}</span>
          <button onClick={() => setStatusNote('')} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Hidden Offscreen Container for converting pasted Excel table to PNG image */}
      <div className="fixed top-[-9999px] left-[-9999px] pointer-events-none opacity-0">
        <div
          ref={tableRenderRef}
          className="p-6 bg-white border-2 border-slate-300 rounded-xl max-w-4xl"
          style={{ width: '800px', fontFamily: 'sans-serif' }}
        >
          <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3 mb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">PROFORMA INVOICE / EXCEL STATEMENT</h2>
              <p className="text-xs text-slate-500 font-mono">Pasted directly from spreadsheet • {new Date().toLocaleDateString()}</p>
            </div>
            <span className="px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-lg border border-emerald-300">
              COMMERCIAL DOCUMENT
            </span>
          </div>

          {pastedTableData && pastedTableData.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-slate-300">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white font-bold">
                    {pastedTableData[0].map((headerCell, i) => (
                      <th key={i} className="p-2.5 border border-slate-700">
                        {headerCell || `Col ${i + 1}`}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pastedTableData.slice(1).map((row, rIdx) => (
                    <tr key={rIdx} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="p-2.5 border border-slate-200 text-slate-800 font-medium">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-slate-200 flex justify-between items-center text-[10px] text-slate-500 font-mono">
            <span>Verified Proforma Attachment</span>
            <span>Generated via Accounting Dashboard</span>
          </div>
        </div>
      </div>

      {/* Preview Modal for Image / Screenshot */}
      {previewModalOpen && fileUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-amber-400" />
                <h4 className="font-bold text-sm">{fileName || 'PI Document Preview'}</h4>
              </div>
              <button onClick={() => setPreviewModalOpen(false)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-auto flex-1 flex items-center justify-center bg-slate-100">
              <img src={fileUrl} alt="Document" className="max-w-full max-h-[75vh] object-contain rounded-xl shadow-md border border-slate-200" />
            </div>
            <div className="p-3 bg-white border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                className="px-4 py-1.5 text-xs font-bold bg-slate-800 text-white rounded-xl cursor-pointer hover:bg-slate-700"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
