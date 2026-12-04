import { StagePhotoPicker } from './StagePhotoPicker';
import React, { useEffect, useRef, useState } from 'react';
import { OrderRecord } from '../../types';
import { X, CheckCircle2, RefreshCw } from 'lucide-react';
import { AuthenticatedMediaImage } from '../common/AuthenticatedMediaImage';
import { extractAllOrderPhotos } from './OrderStagePhotosGrid';

interface ReplaceDispatchPhotosModalProps {
  isOpen: boolean;
  stageCamera?: boolean;
  onClose: () => void;
  order: OrderRecord | null;
  currentUserRole?: string;
  currentUserName?: string;
  onPhotosReplaced?: (updatedOrder: OrderRecord) => void;
}

const photosForStage = (order: OrderRecord, stage: 'MATERIAL' | 'PACKING' | 'PARCEL' | 'BILTY') =>
  [...new Set(extractAllOrderPhotos(order).filter(photo => photo.stageKey === stage).map(photo => photo.url))];

export const ReplaceDispatchPhotosModal: React.FC<ReplaceDispatchPhotosModalProps> = ({
  isOpen,
  stageCamera = false,
  onClose,
  order,
  currentUserRole = 'FACTORY_MANAGER',
  currentUserName = 'Factory Head',
  onPhotosReplaced
}) => {
  const [materialPhotoUrls, setMaterialPhotoUrls] = useState<string[]>([]);
  const [biltyPhotoUrls, setBiltyPhotoUrls] = useState<string[]>([]);
  const [packingPhotoUrls, setPackingPhotoUrls] = useState<string[]>([]);
  const [parcelPhotoUrls, setParcelPhotoUrls] = useState<string[]>([]);
  const [replacementReason, setReplacementReason] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const initializedOrderIdRef = useRef<string | null>(null);
  const originalPhotoListsRef = useRef({ material: [] as string[], bilty: [] as string[], packing: [] as string[], parcel: [] as string[] });

  useEffect(() => {
    if (!isOpen) {
      initializedOrderIdRef.current = null;
      return;
    }
    if (!order || initializedOrderIdRef.current === order.id) return;

    initializedOrderIdRef.current = order.id;
    const originalPhotos = {
      material: photosForStage(order, 'MATERIAL'),
      bilty: photosForStage(order, 'BILTY'),
      packing: photosForStage(order, 'PACKING'),
      parcel: photosForStage(order, 'PARCEL')
    };
    originalPhotoListsRef.current = originalPhotos;
    setMaterialPhotoUrls(originalPhotos.material);
    setBiltyPhotoUrls(originalPhotos.bilty);
    setPackingPhotoUrls(originalPhotos.packing);
    setParcelPhotoUrls(originalPhotos.parcel);
    setReplacementReason('');
    setError(null);
    setSuccessMsg(null);
  }, [isOpen, order]);

  if (!isOpen || !order) return null;

  const originalPhotos = originalPhotoListsRef.current;
  const hasChanges =
    JSON.stringify(materialPhotoUrls) !== JSON.stringify(originalPhotos.material) ||
    JSON.stringify(biltyPhotoUrls) !== JSON.stringify(originalPhotos.bilty) ||
    JSON.stringify(packingPhotoUrls) !== JSON.stringify(originalPhotos.packing) ||
    JSON.stringify(parcelPhotoUrls) !== JSON.stringify(originalPhotos.parcel);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replacementReason.trim()) {
      setError('Please provide a mandatory photo update reason.');
      return;
    }
    if (!hasChanges) {
      setError('Add or remove at least one Material Issue, Packing, Parcel, or Bilty photo before saving.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const token = localStorage.getItem('hoc_auth_token') || sessionStorage.getItem('hoc_auth_token') || '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/replace-dispatch-photos`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          replaceMaterialIssuePhotos: true,
          materialPhotoUrls,
          replaceBiltyPhotos: true,
          biltyPhotoUrl: biltyPhotoUrls[0] || '',
          replacePackingPhotos: true,
          packingPhotoUrls,
          replaceParcelPhotos: true,
          parcelPhotoUrls,
          replacementReason: replacementReason.trim(),
          updatedBy: currentUserName
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update order photos.');
      }

      setSuccessMsg('Order photos updated successfully.');
      if (onPhotosReplaced && data.order) onPhotosReplaced(data.order);
      window.setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 700);
    } catch (err: any) {
      setError(err?.message || 'Could not update order photos.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderCurrentPhotos = (
    urls: string[],
    setUrls: React.Dispatch<React.SetStateAction<string[]>>,
    label: string
  ) => urls.length > 0 ? (
    <div className="flex flex-nowrap gap-2 overflow-x-auto overscroll-x-contain pb-2" aria-label={label}>
      {urls.map((url, index) => (
        <div key={url + index} className="relative shrink-0">
          <AuthenticatedMediaImage url={url} alt={`${label} ${index + 1}`} className="h-20 w-20 rounded-lg border border-slate-300 bg-slate-100 object-contain" />
          <button
            type="button"
            aria-label={`Remove ${label} photo ${index + 1}`}
            title="Remove photo"
            disabled={submitting}
            onClick={() => { setUrls(current => current.filter((_, itemIndex) => itemIndex !== index)); setError(null); }}
            className="absolute -right-1.5 -top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-red-600 text-white shadow"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  ) : (
    <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">No current {label.toLowerCase()} photos.</p>
  );

  const section = (
    number: number,
    label: string,
    urls: string[],
    setUrls: React.Dispatch<React.SetStateAction<string[]>>,
    kind: 'Material Issue' | 'Bilty' | 'Packing' | 'Parcel',
    multiple = true
  ) => (
    <section className="space-y-2 border-t border-slate-200 pt-3">
      <div className="flex items-center justify-between gap-2">
        <label className="font-bold text-slate-800 text-xs">{number}. {label} <span className="font-medium text-slate-500">({urls.length})</span></label>
      </div>
      {renderCurrentPhotos(urls, setUrls, label)}
      <StagePhotoPicker
        kind={kind}
        multiple={multiple}
        cameraEnabled={stageCamera}
        galleryLabel={`Add ${label} Photo${multiple ? '(s)' : ''}`}
        disabled={submitting || uploading}
        onBusy={setUploading}
        onPhoto={url => { setUrls(current => multiple ? [...current, url] : [url]); setError(null); }}
      />
    </section>
  );

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-slate-950/80 p-3 backdrop-blur-xs">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between bg-slate-900 p-4 text-white">
          <div className="flex items-center gap-2">
            <RefreshCw className="h-5 w-5 text-amber-400" />
            <h3 className="text-sm font-bold sm:text-base">Manage Completed Order Photos</h3>
          </div>
          <button type="button" disabled={submitting} onClick={onClose} aria-label="Close photo manager" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-700 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form id="order-photo-manager-form" onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-4 text-xs sm:p-6">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
            <p className="font-bold">Order #{order.masterOrderId || order.id} — {order.customerShopName || order.customerName}</p>
            <p className="mt-0.5 text-[11px] text-amber-800">
              Add or remove Material Issue, Packing, Parcel, and Bilty photos. Order status, quantities, and billing remain unchanged; photo changes are recorded in the audit history.
            </p>
          </div>

          {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 font-medium text-red-800">{error}</div>}
          {successMsg && (
            <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 font-bold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" /><span>{successMsg}</span>
            </div>
          )}

          {section(1, 'Material Issue Photos', materialPhotoUrls, setMaterialPhotoUrls, 'Material Issue')}
          {section(2, 'Packing Photos', packingPhotoUrls, setPackingPhotoUrls, 'Packing')}
          {section(3, 'Parcel Box Photos', parcelPhotoUrls, setParcelPhotoUrls, 'Parcel')}
          {section(4, 'Bilty / LR Transport Receipt Photos', biltyPhotoUrls, setBiltyPhotoUrls, 'Bilty', false)}

          <div className="space-y-1 border-t border-slate-200 pt-3">
            <label className="block text-xs font-bold text-slate-900">Photo Update Reason <span className="text-red-600">*</span></label>
            <textarea
              value={replacementReason}
              onChange={e => { setReplacementReason(e.target.value); setError(null); }}
              placeholder="e.g. Removed duplicate uploads and added the clear final packing photo"
              rows={3}
              aria-required="true"
              className="w-full rounded-xl border border-slate-300 p-2.5 text-xs font-medium outline-none focus:border-amber-500"
            />
          </div>
        </form>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 p-3">
          <button type="button" disabled={submitting} onClick={onClose} className="rounded-xl bg-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-300">Cancel</button>
          <button
            type="submit"
            form="order-photo-manager-form"
            disabled={submitting || uploading || !hasChanges}
            className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2 text-xs font-extrabold text-slate-950 shadow-sm hover:bg-amber-400 disabled:opacity-50"
          >
            {submitting ? 'Saving Photo Changes...' : 'Save Photo Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};
