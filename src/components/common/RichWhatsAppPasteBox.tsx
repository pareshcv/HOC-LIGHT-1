import React, { useState, useRef } from 'react';
import { 
  Paperclip, 
  ImageIcon, 
  FileSpreadsheet, 
  FileText, 
  X, 
  CheckCircle2, 
  Eye, 
  Clipboard, 
  Check,
  RefreshCw
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { compressImageDataUrlForUpload, compressImageFile } from '../../utils/imageCompression';

export interface RichWhatsAppPasteBoxProps {
  onFileSelect: (url: string, fileName: string, fileType?: string) => void;
  fileUrl: string;
  fileName: string;
  label?: string;
  required?: boolean;
  accentColor?: 'amber' | 'orange' | 'emerald' | 'blue' | 'indigo';
  placeholderText?: string;
  compact?: boolean;
}

export const RichWhatsAppPasteBox: React.FC<RichWhatsAppPasteBoxProps> = ({
  onFileSelect,
  fileUrl,
  fileName,
  label = 'Upload PI Document (PDF / Scan / Excel Paste)',
  required = false,
  accentColor = 'amber',
  compact = false,
  placeholderText = 'Tap here & long-press to Paste copied Excel cells, or click Paste button...'
}) => {
  const [pasteInputText, setPasteInputText] = useState<string>('');
  const [pastedTableData, setPastedTableData] = useState<string[][] | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusNote, setStatusNote] = useState<string>('');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [clipboardSuccess, setClipboardSuccess] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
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

  // Verify that the uploaded resource can actually be rendered before attaching it to a PI.
  const verifyPreview = async (url: string, mimeType: string): Promise<void> => {
    if (mimeType.startsWith('image/')) {
      await new Promise<void>((resolve, reject) => {
        const image = new Image();
        image.onload = () => image.naturalWidth > 0 && image.naturalHeight > 0
          ? resolve()
          : reject(new Error('The uploaded image has no readable preview.'));
        image.onerror = () => reject(new Error('The uploaded image preview could not be loaded.'));
        image.src = url;
      });
      return;
    }
    if (mimeType === 'application/pdf') {
      const response = await fetch(url);
      if (!response.ok) throw new Error('The uploaded PDF could not be opened.');
      const header = new Uint8Array(await response.arrayBuffer()).slice(0, 5);
      if (String.fromCharCode(...header) !== '%PDF-') throw new Error('The uploaded PDF is invalid or unreadable.');
      return;
    }
    throw new Error('Upload a previewable PDF/image, or paste the Excel content as a table.');
  };

  // Upload succeeds only when the server returns a file that can be previewed.
  const uploadDataUrl = async (dataUrl: string, name: string): Promise<{ url: string; fileName: string }> => {
    const prepared = await compressImageDataUrlForUpload(dataUrl, { preset: 'document', maxDimension: 2560 });
    const extension = prepared.file.name.match(/\.[^.]+$/)?.[0] || '';
    const fileName = extension ? name.replace(/\.[^.]+$/, '') + extension : name;
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl: prepared.dataUrl, name: fileName })
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.url) throw new Error(d.error || 'The document upload failed.');
    await verifyPreview(d.url, prepared.mimeType);
    return { url: d.url, fileName };
  };

  const readFileAsDataUrl = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read this file.'));
    reader.onerror = () => reject(new Error('Could not read this file.'));
    reader.readAsDataURL(file);
  });

  // Process standard file input or drop. A new selection clears the previous PI attachment first.
  const handleFile = async (file: File) => {
    if (!file) return;
    onFileSelect('', '', '');
    setIsProcessing(true);
    setStatusNote(`Processing ${file.name}...`);

    try {
      if (compact && /\.xlsx$/i.test(file.name)) {
        if (file.size > 5 * 1024 * 1024) throw new Error('Choose an Excel file smaller than 5 MB.');
        const { readSheet } = await import('read-excel-file/browser');
        const cells = await readSheet(file);
        if (!cells.length || cells.length > 300 || cells.some(row => row.length > 30)) throw new Error('Choose a sheet with up to 300 rows and 30 columns.');
        const rows = cells.map(row => row.map(cell => cell instanceof Date ? cell.toLocaleDateString('en-IN') : String(cell ?? '')));
        setPastedTableData(rows);
        await new Promise(resolve => window.setTimeout(resolve, 100));
        const rendered = await renderTableToImage(rows);
        const uploaded = await uploadDataUrl(rendered.dataUrl, file.name.replace(/\.xlsx$/i, '.png'));
        onFileSelect(uploaded.url, uploaded.fileName, 'image');
        setStatusNote('Excel PI attached.');
        return;
      }
      if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
        throw new Error('Choose a PDF or image, or paste Excel content to create a previewable PI.');
      }
      const dataUrl = file.type.startsWith('image/')
        ? (await compressImageFile(file, { preset: 'document', maxDimension: 2560, quality: 0.86 })).dataUrl
        : await readFileAsDataUrl(file);
      const uploaded = await uploadDataUrl(dataUrl, file.name);
      onFileSelect(uploaded.url, uploaded.fileName, file.type.startsWith('image/') ? 'image' : 'pdf');
      setStatusNote(`✓ ${file.type.startsWith('image/') ? 'Image' : 'PDF document'} attached: ${file.name}`);
    } catch (err) {
      console.error('File process error:', err);
      setStatusNote(err instanceof Error ? `Error: ${err.message}` : 'Error processing file');
    } finally {
      setIsProcessing(false);
    }
  };

  // Convert tab-separated text (Excel copy) to structured array
  const parseTSV = (text: string): string[][] => {
    const lines = text.trim().split(/\r?\n/).filter(line => line.trim().length > 0);
    return lines.map(line => line.split('\t').map(cell => cell.trim()));
  };

  // Convert parsed table rows to crisp rendered PNG image via HTML canvas
  const renderTableToImage = async (rows: string[][]): Promise<{ dataUrl: string; name: string }> => {
    if (!tableRenderRef.current) throw new Error('Render container missing');

    await new Promise(resolve => setTimeout(resolve, 80));

    const canvas = await html2canvas(tableRenderRef.current, {
      scale: 2, // High DPI capture
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false
    });

    const dataUrl = canvas.toDataURL('image/png', 0.95);
    const timestamp = new Date().toISOString().replace(/[-:T.]/g, '').slice(0, 14);
    const name = `Excel_Pasted_PI_${timestamp}.png`;
    return { dataUrl, name };
  };

  // Process text data (from textarea paste, onChange, or clipboard API)
  const processPastedText = async (rawText: string) => {
    if (!rawText || rawText.trim().length === 0) return;

    setIsProcessing(true);
    setStatusNote('Converting pasted content...');

    try {
      // 1. Check for TSV table structure (Excel / Google Sheets / Numbers copied cells)
      if (rawText.includes('\t') || rawText.includes('\n')) {
        const rowsArr = parseTSV(rawText);
        if (rowsArr.length > 0 && (rowsArr[0].length > 1 || rowsArr.length > 1)) {
          setPastedTableData(rowsArr);
          setTimeout(async () => {
            try {
              const { dataUrl, name } = await renderTableToImage(rowsArr);
              const uploaded = await uploadDataUrl(dataUrl, name);
              onFileSelect(uploaded.url, uploaded.fileName, 'image');
              setStatusNote(`✓ Pasted Excel Table (${rowsArr.length} rows) converted to document!`);
              setPasteInputText('');
            } catch (renderErr) {
              console.error('Table capture error:', renderErr);
              setStatusNote('Failed to convert table to image');
            } finally {
              setIsProcessing(false);
            }
          }, 120);
          return;
        }
      }

      // 2. Plain Text / Notes fallback
      const textRows = [['PROFORMA INVOICE / STATEMENT NOTE'], [rawText.trim()]];
      setPastedTableData(textRows);
      setTimeout(async () => {
        try {
          const { dataUrl, name } = await renderTableToImage(textRows);
          const uploaded = await uploadDataUrl(dataUrl, name);
          onFileSelect(uploaded.url, uploaded.fileName, 'image');
          setStatusNote('✓ Pasted text saved as document!');
          setPasteInputText('');
        } catch (renderErr) {
          console.error('Text capture error:', renderErr);
          setStatusNote('Failed to capture document');
        } finally {
          setIsProcessing(false);
        }
      }, 120);
    } catch (err) {
      console.error('Text processing error:', err);
      setStatusNote('Error processing pasted text');
      setIsProcessing(false);
    }
  };

  // Native onPaste event handler for textarea/box
  const handlePasteEvent = async (e: React.ClipboardEvent) => {
    const clipboardData = e.clipboardData;
    if (!clipboardData) return;

    // 1. Check for clipboard image files or screenshots
    const items = Array.from(clipboardData.items || []);
    const imageItem = items.find(item => item.type.startsWith('image/'));

    if (imageItem) {
      e.preventDefault();
      const file = imageItem.getAsFile();
      if (file) {
        setIsProcessing(true);
        setStatusNote('Attaching pasted screenshot/image...');
        const timestamp = new Date().toISOString().replace(/[-:T.]/g, '').slice(0, 14);
        const screenshotName = `Pasted_Screenshot_${timestamp}.png`;
        const compressed = await compressImageFile(file, { maxDimension: 1200, quality: 0.82 });
        const uploaded = await uploadDataUrl(compressed.dataUrl, screenshotName);
        onFileSelect(uploaded.url, uploaded.fileName, 'image');
        setPastedTableData(null);
        setPasteInputText('');
        setStatusNote('✓ Screenshot image attached!');
        setIsProcessing(false);
        return;
      }
    }

    // 2. Check for HTML Table
    const pastedHtml = clipboardData.getData('text/html');
    if (pastedHtml && pastedHtml.includes('<table')) {
      e.preventDefault();
      setIsProcessing(true);
      setStatusNote('Converting copied table...');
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
              const uploaded = await uploadDataUrl(dataUrl, name);
              onFileSelect(uploaded.url, uploaded.fileName, 'image');
              setStatusNote(`✓ Pasted Table (${rowsArr.length} rows) converted to document!`);
              setPasteInputText('');
            } catch (renderErr) {
              console.error('Table capture error:', renderErr);
              setStatusNote('Failed to capture table image');
            } finally {
              setIsProcessing(false);
            }
          }, 120);
          return;
        }
      }
    }

    // 3. Let plain text paste into textarea, then handle via processPastedText
    const pastedPlain = clipboardData.getData('text/plain');
    if (pastedPlain && (pastedPlain.includes('\t') || pastedPlain.includes('\n'))) {
      e.preventDefault();
      await processPastedText(pastedPlain);
    }
  };

  // Direct Button: Paste from Clipboard (Desktop + Mobile navigator.clipboard API)
  const handleDirectClipboardPaste = async () => {
    setIsProcessing(true);
    setStatusNote('Reading clipboard...');

    try {
      // 1. Try reading clipboard items (checks for images)
      if (navigator.clipboard && navigator.clipboard.read) {
        try {
          const items = await navigator.clipboard.read();
          for (const item of items) {
            const imageType = item.types.find(t => t.startsWith('image/'));
            if (imageType) {
              const blob = await item.getType(imageType);
              const file = new File([blob], `Pasted_Image_${Date.now()}.png`, { type: imageType });
              await handleFile(file);
              setClipboardSuccess(true);
              setTimeout(() => setClipboardSuccess(false), 2000);
              return;
            }
          }
        } catch {
          // If read() was rejected (common on some mobile browsers), fallback to readText()
        }
      }

      // 2. Try reading clipboard text (Excel rows, CSV, or text)
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text && text.trim().length > 0) {
          setPasteInputText(text);
          await processPastedText(text);
          setClipboardSuccess(true);
          setTimeout(() => setClipboardSuccess(false), 2000);
          return;
        }
      }

      // 3. Fallback: focus textarea for mobile long-press
      textareaRef.current?.focus();
      setStatusNote('Please tap & long-press in the box below, then select "Paste"');
    } catch (err: any) {
      console.warn('Clipboard read permission or API failed:', err);
      textareaRef.current?.focus();
      setStatusNote('Clipboard auto-read blocked: Long-press in the box below to paste');
    } finally {
      setIsProcessing(false);
    }
  };

  const clearAttachment = () => {
    onFileSelect('', '', '');
    setPastedTableData(null);
    setPasteInputText('');
    setStatusNote('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const isImage = fileUrl.startsWith('data:image/') || fileUrl.includes('/uploads/') || fileUrl.match(/\.(png|jpg|jpeg|webp|gif)$/i);
  const isPdf = fileUrl.startsWith('data:application/pdf') || fileUrl.match(/\.pdf$/i);

  return (
    <div className="space-y-2 w-full">
      {/* Field Label & Quick Status */}
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label className="block text-xs font-bold text-slate-800">
            {label} {required && <span className="text-rose-500">*</span>}
          </label>
          <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            Excel & Mobile Paste Ready
          </span>
        </div>
      )}

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,image/*,.csv,.xlsx"
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) {
            void handleFile(e.target.files[0]);
            e.currentTarget.value = '';
          }
        }}
        className="hidden"
      />

      {/* STATE A: Document is Attached */}
      {fileUrl ? (
        <div className="bg-white rounded-2xl border-2 border-emerald-300 p-3 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {isImage ? (
                <div 
                  onClick={() => setPreviewModalOpen(true)}
                  className="relative w-12 h-12 rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200 cursor-pointer hover:opacity-90 transition-opacity"
                  title="Click to view image"
                >
                  <img src={fileUrl} alt="PI Document Preview" className="w-full h-full object-cover" />
                </div>
              ) : isPdf ? (
                <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                  <FileText className="w-6 h-6" />
                </div>
              ) : (
                <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-xs font-bold text-slate-900 truncate">
                    {fileName || 'Attached PI Document'}
                  </span>
                </div>
                <p className="text-[10px] text-emerald-700 font-medium truncate mt-0.5">
                  {isImage ? '✓ Ready as Document Image' : isPdf ? '✓ PDF Attached' : '✓ Document Attached'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isImage && (
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(true)}
                  className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl cursor-pointer transition-colors border border-slate-200"
                  title="View Full Preview"
                >
                  <Eye className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={clearAttachment}
                className="p-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl cursor-pointer transition-colors border border-rose-200"
                title="Remove & Replace"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
            <span>To replace, paste new content or choose another file.</span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="font-bold text-emerald-700 hover:underline cursor-pointer"
            >
              Browse New File
            </button>
          </div>
        </div>
      ) : (
        /* STATE B: Clean, Uncluttered Mobile & Desktop Paste Box */
        <div className="bg-slate-50 rounded-2xl border-2 border-slate-300 p-3 sm:p-4 space-y-3 transition-all focus-within:border-amber-500 focus-within:bg-white shadow-xs">
          {/* Top Quick Actions Bar: Large Paste Button & Choose File Button */}
          <div className="flex items-center gap-2">
            {/* Primary Mobile + Desktop Paste Button */}
            <button
              type="button"
              onClick={handleDirectClipboardPaste}
              disabled={isProcessing}
              className={`flex-1 py-2 px-3 text-xs font-black rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 ${currentTheme.btn}`}
              title="Paste directly from clipboard (Android / iPhone / Desktop)"
            >
              {clipboardSuccess ? (
                <>
                  <Check className="w-4 h-4 text-emerald-950" />
                  <span>Pasted Successfully!</span>
                </>
              ) : isProcessing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Pasting...</span>
                </>
              ) : (
                <>
                  <Clipboard className="w-4 h-4" />
                  <span>📋 Paste from Clipboard</span>
                </>
              )}
            </button>

            {/* Choose File (PDF / Gallery Image) */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className="py-2 px-3 bg-white hover:bg-slate-100 active:scale-98 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 shadow-2xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              title="Upload PDF, Image or Scan"
            >
              <Paperclip className="w-3.5 h-3.5 text-slate-500" />
              <span>Choose File</span>
            </button>
          </div>

          {/* Interactive Textbox with Visible Blinking Cursor for Mobile Long-Press / Native Paste */}
          <div className="relative">
            <textarea
              aria-label="Paste PI content"
              ref={textareaRef}
              rows={2}
              value={pasteInputText}
              onChange={(e) => {
                const val = e.target.value;
                setPasteInputText(val);
                // If user pasted multi-line Excel TSV or content into the box
                if (val && (val.includes('\t') || val.includes('\n') || val.length > 20)) {
                  processPastedText(val);
                }
              }}
              onPaste={handlePasteEvent}
              placeholder={placeholderText}
              className="w-full p-2.5 bg-white border border-slate-300 focus:border-amber-500 focus:ring-2 focus:ring-amber-200/50 rounded-xl text-xs font-sans text-slate-800 placeholder:text-slate-400 outline-none resize-none transition-all leading-relaxed"
            />
          </div>

          {!compact && <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] text-slate-500 px-0.5 leading-snug">
            <span>💡 <strong>Mobile tip:</strong> Tap the box above, long-press, & tap <strong>Paste</strong>.</span>
            <span className="shrink-0 font-medium">Supports Excel, PDF & Images</span>
          </div>}
        </div>
      )}

      {/* Status note toast if active */}
      {statusNote && (
        <div className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center justify-between transition-all ${
          statusNote.includes('✓') 
            ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' 
            : statusNote.includes('Error') || statusNote.includes('blocked')
              ? 'bg-amber-50 border border-amber-200 text-amber-900'
              : 'bg-slate-100 border border-slate-200 text-slate-700'
        }`}>
          <span>{statusNote}</span>
          <button 
            type="button" 
            onClick={() => setStatusNote('')} 
            className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer ml-2"
          >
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
              <p className="text-xs text-slate-500 font-mono">Pasted from spreadsheet • {new Date().toLocaleDateString('en-GB')}</p>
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
