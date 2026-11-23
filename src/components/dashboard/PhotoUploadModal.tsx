import { StagePhotoPicker } from './StagePhotoPicker';
import React, { useState, useRef, useEffect } from 'react';
import { Camera, Image as ImageIcon, Upload, X, Check, AlertCircle, Trash2, Plus, Eye } from 'lucide-react';
import { compressImageFile } from '../../utils/imageCompression';
import { useDocumentViewer } from '../../context/DocumentViewerContext';
import { getStaffAuthHeaders, getThumbnailMediaUrl } from '../../utils/privateMedia';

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
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Force reset state whenever the modal opens
  useEffect(() => {
    if (isOpen) {
      setPhotoList([]);
      setError('');
      setUploading(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setError('');
    setUploading(true);

    try {
      const uploadedUrls: string[] = [];

      for (const file of files) {
        // 1. Compress image to Full HD-class resolution with adaptive clarity
        const compressed = await compressImageFile(file);
        const thumbnail = await compressImageFile(file, { maxDimension: 320, quality: 0.72, targetMaxBytes: 80 * 1024 });

        // 2. Upload full-resolution and dashboard thumbnail assets via /api/upload
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getStaffAuthHeaders() },
          body: JSON.stringify({
            dataUrl: compressed.dataUrl,
            thumbnailDataUrl: thumbnail.dataUrl,
            name: `doc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`
          })
        });

        const data = await res.json();
        if (!res.ok || typeof data.url !== 'string' || !data.url.trim()) {
          throw new Error(data.error || 'Failed to upload photo to server');
        }

        uploadedUrls.push(data.url);
      }

      setPhotoList(prev => [...prev, ...uploadedUrls]);
    } catch (err: any) {
      setError(err.message || 'Error processing photo(s). Please try again.');
    } finally {
      setUploading(false);
      // Reset input value so user can re-select same file if needed
      e.target.value = '';
    }
  };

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

          {stagePhotoKind && (allowMultiple || uploading || photoList.length === 0) && (
            <StagePhotoPicker kind={stagePhotoKind} multiple={allowMultiple} disabled={submitting}
              onBusy={setUploading} onPhoto={url => setPhotoList(list => [...list, url])} />
          )}
          {!stagePhotoKind && <>
          {/* Hidden inputs */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFilesChange}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple={allowMultiple}
            className="hidden"
            onChange={handleFilesChange}
          />

          </>}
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

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {photoList.map((url, idx) => (
                  <div key={idx} className="relative rounded-2xl overflow-hidden border-2 border-emerald-500 bg-slate-900 group h-32 shadow-2xs">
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
                      className="w-full h-full object-cover bg-slate-950 cursor-pointer group-hover:scale-105 transition-transform"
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

                {/* Add More Photos Card */}
                {!stagePhotoKind && allowMultiple && (
                  <div className="h-32 border-2 border-dashed border-amber-300 hover:border-amber-500 rounded-2xl bg-amber-50/40 flex flex-col items-center justify-center p-2 text-center space-y-1.5">
                    <span className="text-[10px] font-bold text-amber-900">Add More Photos</span>
                    <div className="flex gap-1.5 w-full">
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => cameraInputRef.current?.click()}
                        className="flex-1 py-1.5 bg-slate-900 text-white text-[10px] font-bold rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Camera className="w-3 h-3 text-amber-400" />
                        <span>Camera</span>
                      </button>
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => galleryInputRef.current?.click()}
                        className="flex-1 py-1.5 bg-white border border-slate-300 text-slate-800 text-[10px] font-bold rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <ImageIcon className="w-3 h-3 text-blue-500" />
                        <span>Gallery</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Initial Empty Upload Box */}
          {!stagePhotoKind && photoList.length === 0 && (
            <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center bg-slate-50 space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-100 flex items-center justify-center text-amber-600">
                <Upload className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {uploading ? 'Compressing & uploading photo(s)...' : 'Upload Packing Photo(s)'}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Capture live camera photos or select multiple images from gallery
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex-1 py-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-xs active:scale-98 transition-all"
                >
                  <Camera className="w-4 h-4 text-amber-400" />
                  <span>Use Camera</span>
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex-1 py-3 bg-blue-50 border-2 border-blue-200 hover:bg-blue-100 text-blue-900 text-xs font-extrabold rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-xs active:scale-98 transition-all"
                >
                  <ImageIcon className="w-4 h-4 text-blue-600" />
                  <span>Upload from Local Gallery / Files</span>
                </button>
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

