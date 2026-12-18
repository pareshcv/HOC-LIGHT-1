import React, { useRef, useState } from 'react';
import { Camera, Upload, X, Image as ImageIcon, Link as LinkIcon } from 'lucide-react';
import { compressImageFile } from '../../utils/imageCompression';
import { getFullMediaUrl, getStaffAuthHeaders } from '../../utils/privateMedia';
import { AuthenticatedMediaImage } from './AuthenticatedMediaImage';

interface PhotoUploadInputProps {
  label?: string;
  subLabel?: string;
  value?: string;
  onChange: (url: string) => void;
  placeholderText?: string;
  shape?: 'square' | 'circle';
  className?: string;
  buttonStyle?: 'default' | 'customer-form';
}

export const PhotoUploadInput: React.FC<PhotoUploadInputProps> = ({
  label = 'Photo / Shop Logo',
  subLabel = 'Upload shop logo or profile photo (Optional)',
  value,
  onChange,
  placeholderText = 'Select photo from device or paste image link',
  shape = 'square',
  className = '',
  buttonStyle = 'default'
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [compressing, setCompressing] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [fullPreviewUrl, setFullPreviewUrl] = useState('');

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCompressing(true);
    try {
      const [fullImage, thumbnail] = await Promise.all([
        compressImageFile(file, { preset: 'document', maxDimension: 2560, quality: 0.86 }),
        compressImageFile(file, { maxDimension: 320, quality: 0.72, targetMaxBytes: 80 * 1024 })
      ]);
      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getStaffAuthHeaders() },
        credentials: 'same-origin',
        body: JSON.stringify({ image: fullImage.dataUrl, thumbnailDataUrl: thumbnail.dataUrl, name: file.name || 'profile_photo' })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.url) throw new Error(payload.error || payload.message || 'Could not upload photo.');
      onChange(payload.url);
    } catch (err: any) {
      console.error('Image upload error:', err);
      window.alert(err?.message || 'Could not upload photo.');
    } finally {
      setCompressing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemove = () => {
    onChange('');
    setUrlDraft('');
    setShowUrlInput(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleApplyUrl = () => {
    if (urlDraft.trim()) {
      onChange(urlDraft.trim());
      setShowUrlInput(false);
    }
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <div className="flex items-center justify-between">
          <label className="block text-xs font-semibold text-slate-700">
            {label} <span className="text-slate-400 font-normal text-[11px]">(Optional)</span>
          </label>
          {subLabel && (
            <span className="text-[10px] text-slate-400 truncate max-w-[200px]">
              {subLabel}
            </span>
          )}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelect}
        className="hidden"
      />

      {value ? (
        <div className="flex items-center gap-3 p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
          <div className={`relative shrink-0 overflow-hidden border border-slate-300 bg-white shadow-2xs ${
            shape === 'circle' ? 'w-12 h-12 rounded-full' : 'w-12 h-12 rounded-xl'
          }`}>
            <button type="button" onClick={() => setFullPreviewUrl(getFullMediaUrl(value))} className="h-full w-full" aria-label="Open full-size photo">
              <AuthenticatedMediaImage
                url={value}
                alt="Uploaded Preview"
                className="h-full w-full object-cover"
              />
            </button>
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-800 truncate">
              Photo Attached
            </p>
            <p className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
              ✓ Ready to save
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1 text-[11px] font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg cursor-pointer transition-colors"
              title="Change image"
            >
              Change
            </button>
            <button
              type="button"
              onClick={handleRemove}
              className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
              title="Remove image"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {!showUrlInput ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={compressing}
                data-customer-form-action={buttonStyle === 'customer-form' ? 'photo' : undefined}
                className={buttonStyle === 'customer-form'
                  ? 'flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm'
                  : 'flex-1 flex items-center justify-center gap-2 py-2 px-3 bg-slate-50 hover:bg-amber-50/60 border border-dashed border-slate-300 hover:border-amber-400 rounded-xl text-xs font-semibold text-slate-700 hover:text-amber-900 transition-all cursor-pointer shadow-2xs'}
              >
                {compressing ? (
                  <span className="animate-pulse flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 animate-bounce text-amber-600" />
                    Optimizing photo…
                  </span>
                ) : (
                  <>
                    <Camera className="w-3.5 h-3.5 text-amber-600" />
                    <span>Upload Photo / Logo</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowUrlInput(true)}
                data-customer-form-action={buttonStyle === 'customer-form' ? 'link' : undefined}
                className={buttonStyle === 'customer-form'
                  ? 'px-2.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-sm'
                  : 'px-2.5 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors'}
                title="Paste image web link"
              >
                <LinkIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Link</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 p-1 bg-slate-50 border border-slate-200 rounded-xl">
              <input
                type="url"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="https://example.com/logo.png"
                className="flex-1 px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleApplyUrl}
                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg cursor-pointer transition-colors"
              >
                Attach
              </button>
              <button
                type="button"
                onClick={() => setShowUrlInput(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {fullPreviewUrl && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Full-size photo" onClick={() => setFullPreviewUrl('')}>
          <button type="button" onClick={() => setFullPreviewUrl('')} className="absolute right-4 top-4 rounded-lg bg-white px-3 py-2 text-sm font-bold text-slate-900">Close</button>
          <AuthenticatedMediaImage url={fullPreviewUrl} alt="Full-size photo" className="max-h-[90vh] max-w-[92vw] object-contain" />
        </div>
      )}
    </div>
  );
};
