import React, { useState, useRef, useEffect } from 'react';
import { Camera, Image as ImageIcon, Upload, X, Check, AlertCircle } from 'lucide-react';
import { compressImageFile } from '../../utils/imageCompression';

export interface PhotoUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description: string;
  orderNumber?: string;
  onConfirmPhoto: (photoUrl: string) => Promise<void> | void;
  submitting?: boolean;
}

export const PhotoUploadModal: React.FC<PhotoUploadModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  orderNumber,
  onConfirmPhoto,
  submitting = false
}) => {
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [uploading, setUploading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Force reset state whenever the modal opens so fresh photo is always captured
  useEffect(() => {
    if (isOpen) {
      setPhotoPreview('');
      setError('');
      setUploading(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setUploading(true);

    try {
      // 1. Compress image to under 900px / 82% quality
      const compressed = await compressImageFile(file, { maxDimension: 900, quality: 0.82 });

      // 2. Upload to server disk storage via /api/upload
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dataUrl: compressed.dataUrl,
          name: `doc_${Date.now()}`
        })
      });

      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Failed to upload photo to server');
      }

      setPhotoPreview(data.url);
    } catch (err: any) {
      setError(err.message || 'Error processing photo. Please try again.');
    } finally {
      setUploading(false);
      // Reset input value so user can re-select same file if needed
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    if (!photoPreview) {
      setError('Please take a camera photo or choose an image from gallery first.');
      return;
    }
    await onConfirmPhoto(photoPreview);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white w-full max-w-md my-auto rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-center justify-between border-b border-slate-800 shrink-0">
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
            disabled={submitting || uploading}
            className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-3.5 sm:p-5 space-y-4 overflow-y-auto min-h-0 flex-1 text-xs touch-pan-y">
          <p className="text-xs text-slate-600 leading-relaxed">
            {description}
          </p>

          {/* Hidden inputs */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFileChange}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />

          {/* Photo Preview Box */}
          {photoPreview ? (
            <div className="relative rounded-2xl overflow-hidden border-2 border-emerald-500 bg-slate-900 group">
              <img
                src={photoPreview}
                alt="Preview"
                className="w-full h-52 object-contain bg-slate-950"
              />
              <div className="absolute top-2 right-2 bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                <Check className="w-3 h-3" />
                <span>Verified</span>
              </div>
              <div className="absolute bottom-2 left-2 right-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex-1 py-1.5 bg-slate-950/80 hover:bg-slate-950 text-white text-xs font-semibold rounded-lg backdrop-blur-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-amber-400" />
                  <span>Retake</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex-1 py-1.5 bg-slate-950/80 hover:bg-slate-950 text-white text-xs font-semibold rounded-lg backdrop-blur-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-blue-400" />
                  <span>Gallery</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center bg-slate-50 space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-100 flex items-center justify-center text-amber-600">
                <Upload className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {uploading ? 'Compressing & uploading photo...' : 'Upload Required Photo'}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Select live device camera or local storage image
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-xs active:scale-98 transition-all"
                >
                  <Camera className="w-4 h-4 text-amber-400" />
                  <span>Use Camera</span>
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex-1 py-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs active:scale-98 transition-all"
                >
                  <ImageIcon className="w-4 h-4 text-blue-500" />
                  <span>From Gallery</span>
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
            disabled={submitting || uploading}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!photoPreview || submitting || uploading}
            className="px-5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-black rounded-xl shadow-xs cursor-pointer transition-all active:scale-98"
          >
            {submitting ? 'Saving Photo...' : 'Confirm & Proceed'}
          </button>
        </div>
      </div>
    </div>
  );
};
