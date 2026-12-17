import { StagePhotoPicker } from './StagePhotoPicker';
import React, { useState, useEffect } from 'react';
import { Camera, X, Check, AlertCircle, Trash2, Eye } from 'lucide-react';
import { useDocumentViewer } from '../../context/DocumentViewerContext';
import { getThumbnailMediaUrl } from '../../utils/privateMedia';

export interface PhotoUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description: string;
  stagePhotoKind?: string;
  orderNumber?: string;
  onConfirmPhoto?: (photoUrl: string) => Promise<void> | void;
  onConfirmPhotos?: (photoUrls: string[]) => Promise<void> | void;
  allowMultiple?: boolean;
  submitting?: boolean;
}

export const PhotoUploadModal: React.FC<PhotoUploadModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  stagePhotoKind,
  orderNumber,
  onConfirmPhoto,
  onConfirmPhotos,
  allowMultiple = true,
  submitting = false
}) => {
  const [photoList, setPhotoList] = useState<string[]>([]);
  const [uploading, setUploading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const { openDocumentViewer } = useDocumentViewer();

  // Force reset state whenever the modal opens
  useEffect(() => {
    if (isOpen) {
      setPhotoList([]);
      setError('');
      setUploading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRemovePhoto = (index: number) => {
    setPhotoList(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async () => {
    if (photoList.length === 0) {
      setError('Please take a camera photo or choose image(s) from gallery first.');
      return;
    }
    
    if (onConfirmPhotos) {
      await onConfirmPhotos(photoList);
    }
    if (onConfirmPhoto && (!stagePhotoKind || !onConfirmPhotos)) {
      await onConfirmPhoto(photoList[0]);
    }
  };

  return (
    <div data-theme-photo-modal="true" className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 pt-12 sm:pt-4">
      <div className="bg-white w-full max-w-lg rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 max-h-[calc(100dvh-3.5rem)] sm:max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div data-stage-packing-header={stagePhotoKind === 'Packing' || undefined} className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="font-bold text-sm text-white">{title}</h3>
              {orderNumber && (
                <p className="text-[10px] text-amber-400 font-mono">Order: #{orderNumber}</p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={submitting || (!stagePhotoKind && uploading)}
            className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto min-h-0 flex-1 text-xs touch-pan-y">
          {stagePhotoKind !== 'Packing' && <div className="p-2.5 bg-amber-50 border border-amber-200/80 rounded-xl text-xs text-amber-900 font-medium">
            {description}
          </div>}

          {(allowMultiple || uploading || photoList.length === 0) && (
            <StagePhotoPicker kind={stagePhotoKind || 'Packing'} multiple={allowMultiple} disabled={submitting}
              onBusy={setUploading} onPhoto={url => setPhotoList(list => [...list, url])} />
          )}
          {/* Uploaded Photos Grid */}
          {photoList.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                  <span>Attached {stagePhotoKind || 'Packing'} Photos:</span>
                  <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-black">
                    {photoList.length} Photo{photoList.length > 1 ? 's' : ''}
                  </span>
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  {allowMultiple ? 'Multiple Upload Enabled' : 'Single Photo'}
                </span>
              </div>

              <div className="flex gap-2 overflow-x-auto md:grid md:grid-cols-[repeat(auto-fill,minmax(80px,1fr))]">
                {photoList.map((url, idx) => (
                  <div key={idx} className="relative w-20 shrink-0 md:w-auto aspect-[3/4] rounded-xl overflow-hidden border-2 border-emerald-500 bg-slate-900 group shadow-2xs">
                    <img
                      src={getThumbnailMediaUrl(url) || url}
                      loading="lazy"
                      decoding="async"
                      alt={`Packing Photo #${idx + 1}`}
                      onClick={() => openDocumentViewer({
                        url,
                        images: photoList,
                        initialIndex: idx,
                        title: `${title} #${idx + 1} (${idx + 1}/${photoList.length})`,
                        orderNumber: orderNumber,
                        documentType: 'PHOTO'
                      })}
                      className="w-full h-full object-contain bg-slate-950 cursor-pointer"
                    />
                    <div className="absolute top-1.5 left-1.5 bg-slate-900/80 text-white text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-md pointer-events-none">
                      #{idx + 1}
                    </div>
                    <div className="absolute inset-0 bg-slate-950/30 opacity-0 group-hover:opacity-100 flex items-center justify-center pointer-events-none transition-opacity">
                      <span className="px-2 py-1 bg-slate-900/90 text-white text-[9px] font-bold rounded-lg flex items-center gap-1">
                        <Eye className="w-3 h-3 text-amber-400" />
                        <span>View ({idx + 1}/{photoList.length})</span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemovePhoto(idx);
                      }}
                      className="absolute top-1.5 right-1.5 p-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition-colors cursor-pointer shadow-xs z-10"
                      title="Remove Photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

              </div>
            </div>
          )}

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 p-3.5 sm:p-4 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting || (!stagePhotoKind && uploading)}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={photoList.length === 0 || submitting || uploading}
            className="px-5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-black rounded-xl shadow-xs cursor-pointer transition-all active:scale-98"
          >
            {submitting ? 'Saving Photo(s)...' : `Confirm & Save ${photoList.length > 0 ? `(${photoList.length} Photos)` : ''}`}
          </button>
        </div>
      </div>
    </div>
  );
};

