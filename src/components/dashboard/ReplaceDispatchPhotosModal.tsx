import { StagePhotoPicker } from './StagePhotoPicker';
import React, { useState } from 'react';
import { OrderRecord } from '../../types';
import { Camera, Upload, X, AlertTriangle, Image as ImageIcon, CheckCircle2, RefreshCw } from 'lucide-react';
import { compressImageFile } from '../../utils/imageCompression';
import { AuthenticatedMediaImage } from '../common/AuthenticatedMediaImage';

interface ReplaceDispatchPhotosModalProps {
  isOpen: boolean;
  stageCamera?: boolean;
  onClose: () => void;
  order: OrderRecord | null;
  currentUserRole?: string;
  currentUserName?: string;
  onPhotosReplaced?: (updatedOrder: OrderRecord) => void;
}

export const ReplaceDispatchPhotosModal: React.FC<ReplaceDispatchPhotosModalProps> = ({
  isOpen,
  stageCamera = false,
  onClose,
  order,
  currentUserRole = 'FACTORY_MANAGER',
  currentUserName = 'Factory Head',
  onPhotosReplaced
}) => {
  const [biltyPhotoUrl, setBiltyPhotoUrl] = useState<string>('');
  const [parcelPhotoUrls, setParcelPhotoUrls] = useState<string[]>([]);
  const [replacementReason, setReplacementReason] = useState<string>('');
  const [uploadingBilty, setUploadingBilty] = useState(false);
  const [uploadingParcels, setUploadingParcels] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen || !order) return null;

  const handleBiltyFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBilty(true);
    setError(null);
    try {
      const compressed = await compressImageFile(file, { maxDimension: 1200, quality: 0.82 });
      const thumbnail = await compressImageFile(file, { maxDimension: 320, quality: 0.72, targetMaxBytes: 80 * 1024 });
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl: compressed.dataUrl, thumbnailDataUrl: thumbnail.dataUrl, name: `bilty-replace-${Date.now()}` })
      });
      const data = await res.json();
      if (data?.url) {
        setBiltyPhotoUrl(data.url);
      } else {
        setError('Failed to upload Bilty photo.');
      }
    } catch (err: any) {
      setError(err?.message || 'Bilty photo upload failed.');
    } finally {
      setUploadingBilty(false);
    }
  };

  const handleParcelFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingParcels(true);
    setError(null);
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const compressed = await compressImageFile(file, { maxDimension: 1200, quality: 0.82 });
        const thumbnail = await compressImageFile(file, { maxDimension: 320, quality: 0.72, targetMaxBytes: 80 * 1024 });
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl: compressed.dataUrl, thumbnailDataUrl: thumbnail.dataUrl, name: `parcel-replace-${Date.now()}` })
        });
        const data = await res.json();
        if (data?.url) uploaded.push(data.url);
      }
      if (uploaded.length > 0) {
        setParcelPhotoUrls(prev => [...prev, ...uploaded]);
      }
    } catch (err: any) {
      setError(err?.message || 'Parcel photos upload failed.');
    } finally {
      setUploadingParcels(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replacementReason.trim()) {
      setError('Please provide a mandatory replacement reason.');
      return;
    }
    if (!biltyPhotoUrl && parcelPhotoUrls.length === 0) {
      setError('Please select or upload at least one replacement Bilty or Parcel photo.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const token = localStorage.getItem('hoc_auth_token') || sessionStorage.getItem('hoc_auth_token') || '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/crm/orders/${encodeURIComponent(order.id)}/replace-dispatch-photos`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          biltyPhotoUrl: biltyPhotoUrl || undefined,
          parcelPhotoUrls: parcelPhotoUrls.length > 0 ? parcelPhotoUrls : undefined,
          replacementReason: replacementReason.trim(),
          updatedBy: currentUserName
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to replace dispatch photos.');
      }

      setSuccessMsg('Dispatch photos replaced successfully!');
      if (onPhotosReplaced && data.order) {
        onPhotosReplaced(data.order);
      }
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 1200);
    } catch (err: any) {
      setError(err?.message || 'Could not replace dispatch photos.');
    } finally {
      setSubmitting(false);
    }
  };

  const currentBilty = order.biltyPhotoUrl || order.biltyPhoto;
  const currentParcels = order.parcelPhotoUrls || (order.parcelPhotoUrl ? [order.parcelPhotoUrl] : []);

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-slate-900 text-white p-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-5 h-5 text-amber-400" />
            <h3 className="font-bold text-sm sm:text-base">Replace Completed Order Photos</h3>
          </div>
          <button type="button" disabled={stageCamera && (uploadingBilty || uploadingParcels)} onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 text-xs">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-900">
            <p className="font-bold">Order #{order.masterOrderId || order.id} — {order.customerShopName || order.customerName}</p>
            <p className="text-[11px] text-amber-800 mt-0.5">
              Authorized Photo Correction: Order status, quantities, and billing remain 100% untouched. Superseded photo references are saved in audit history.
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 font-medium">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Current vs Replacement Bilty */}
          <div className="space-y-2 pt-1 border-t border-slate-200">
            <label className="font-bold text-slate-800 block text-xs">
              1. Bilty / LR Transport Receipt Photo
            </label>
            <div className="flex items-center gap-3">
              {currentBilty ? (
                <div className="shrink-0 text-center">
                  <span className="text-[10px] font-bold text-slate-500 block mb-1">Current Photo</span>
                  <AuthenticatedMediaImage url={currentBilty} alt="Current Bilty" className="w-20 h-20 object-cover rounded-lg border border-slate-200" />
                </div>
              ) : (
                <div className="shrink-0 w-20 h-20 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400 font-bold text-[10px]">
                  No Current
                </div>
              )}

              <div className="flex-1 space-y-1.5 min-w-0">
                {stageCamera ? <StagePhotoPicker kind="Bilty" disabled={submitting || uploadingParcels} onBusy={setUploadingBilty} onPhoto={setBiltyPhotoUrl} /> : (
                <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl cursor-pointer shadow-xs transition-colors text-xs">
                  <Upload className="w-4 h-4" />
                  <span>{uploadingBilty ? 'Uploading...' : 'Upload Replacement Bilty'}</span>
                  <input type="file" accept="image/*" onChange={handleBiltyFileChange} disabled={uploadingBilty} className="hidden" />
                </label>
                )}
                {biltyPhotoUrl && (
                  <div className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>New Bilty Photo Ready</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Current vs Replacement Parcel Photos */}
          <div className="space-y-2 pt-2 border-t border-slate-200">
            <label className="font-bold text-slate-800 block text-xs">
              2. Parcel Box Photos
            </label>
            <div className="space-y-2">
              {currentParcels.length > 0 && (
                <div>
                  <span className="text-[10px] font-bold text-slate-500 block mb-1">Current ({currentParcels.length})</span>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {currentParcels.map((url, i) => (
                      <AuthenticatedMediaImage key={i} url={url} alt={`Current Parcel ${i}`} className="w-16 h-16 object-cover rounded-lg border border-slate-200 shrink-0" />
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 flex-wrap">
                {stageCamera ? <StagePhotoPicker kind="Parcel" multiple disabled={submitting || uploadingBilty} onBusy={setUploadingParcels} onPhoto={url => setParcelPhotoUrls(list => [...list, url])} /> : (
                <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer shadow-xs transition-colors text-xs">
                  <Camera className="w-4 h-4 text-amber-400" />
                  <span>{uploadingParcels ? 'Uploading...' : 'Upload Replacement Parcel Photo(s)'}</span>
                  <input type="file" accept="image/*" multiple onChange={handleParcelFilesChange} disabled={uploadingParcels} className="hidden" />
                </label>
                )}
                {parcelPhotoUrls.length > 0 && (
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                    {parcelPhotoUrls.length} Replacement Parcel Photo(s) Added
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Replacement Reason */}
          <div className="space-y-1 pt-2 border-t border-slate-200">
            <label className="font-bold text-slate-900 block text-xs">
              3. Mandatory Replacement Reason <span className="text-red-600">*</span>
            </label>
            <textarea
              value={replacementReason}
              onChange={(e) => setReplacementReason(e.target.value)}
              placeholder="e.g. Cleared blurry scan of transport Bilty receipt / Updated final parcel box photo"
              rows={3}
              required
              className="w-full p-2.5 border border-slate-300 rounded-xl font-medium outline-none focus:border-amber-500 text-xs"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              disabled={stageCamera && (uploadingBilty || uploadingParcels)} onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingBilty || uploadingParcels || !replacementReason.trim()}
              className="px-5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-sm"
            >
              {submitting ? 'Saving Photo Replacement...' : 'Confirm Photo Replacement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
