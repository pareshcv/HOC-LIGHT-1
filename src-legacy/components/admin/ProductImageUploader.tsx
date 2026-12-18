import React, { useState, useRef, ChangeEvent, DragEvent } from 'react';
import { 
  Upload, 
  Trash2, 
  Star, 
  ArrowLeft, 
  ArrowRight, 
  Plus, 
  Link as LinkIcon, 
  Image as ImageIcon,
  Loader2,
  Check,
  AlertCircle
} from 'lucide-react';
import { compressImageForUpload } from '../../utils/imageCompression';
import { useDocumentViewer } from '../../context/DocumentViewerContext';

interface ProductImageUploaderProps {
  images: string[];
  mainImage: string;
  onChange: (images: string[], mainImage: string) => void;
}

export const ProductImageUploader: React.FC<ProductImageUploaderProps> = ({
  images = [],
  mainImage = '',
  onChange
}) => {
  const { openDocumentViewer } = useDocumentViewer();
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processStatus, setProcessStatus] = useState<string>('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlInputValue, setUrlInputValue] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Normalize image list ensuring mainImage is part of images
  const allImages = React.useMemo(() => {
    let list = [...images];
    if (mainImage && !list.includes(mainImage)) {
      list = [mainImage, ...list];
    }
    return list.filter(Boolean);
  }, [images, mainImage]);

  const activeCover = mainImage || allImages[0] || '';

  const uploadProductPhoto = async (file: File, adminToken: string): Promise<string> => {
    const prepared = await compressImageForUpload(file, { preset: 'photo-4:3' });
    const response = await fetch('/api/upload/image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}`, 'x-auth-token': adminToken },
      body: JSON.stringify({ dataUrl: prepared.dataUrl, name: prepared.file.name })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.url) {
      const message = response.status === 401 || response.status === 403
        ? data.message || data.error || 'Access denied: Valid administrator session required.'
        : data.message || data.error || `Server storage error (HTTP ${response.status})`;
      throw new Error(message);
    }
    if (data.warning) console.warn('[Storage Notice]', data.warning);
    return data.url;
  };

  const handleFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files).filter(f => f.type.startsWith('image/'));
    if (fileArray.length === 0) {
      setErrorMessage('Please select valid image files (JPG, PNG, WEBP, SVG).');
      setTimeout(() => setErrorMessage(''), 4000);
      return;
    }

    try {
      setIsProcessing(true);
      setProcessStatus('Compressing photos to 1600 × 1200…');
      const savedUrls: string[] = [];
      let uploadFailCount = 0;
      let lastErrorMessage = '';

      const adminToken = 
        localStorage.getItem('hoc_admin_token') || 
        localStorage.getItem('hoc_member_token') || 
        localStorage.getItem('hoc_token') || 
        '';

      for (let index = 0; index < fileArray.length; index++) {
        try {
          setProcessStatus(`Compressing and saving photo ${index + 1} of ${fileArray.length}…`);
          savedUrls.push(await uploadProductPhoto(fileArray[index], adminToken));
        } catch (e: any) {
          console.error('Image upload request failed:', e);
          lastErrorMessage = e?.message || 'Network error';
          uploadFailCount++;
        }
      }

      if (uploadFailCount > 0) {
        setErrorMessage(`Failed to save ${uploadFailCount} image(s) on server: ${lastErrorMessage}`);
        setTimeout(() => setErrorMessage(''), 8000);
      }

      if (savedUrls.length > 0) {
        const updatedList = [...allImages, ...savedUrls];
        const newCover = activeCover || updatedList[0] || '';
        onChange(updatedList, newCover);
      }
    } catch (err: any) {
      console.error('Failed to process image uploads:', err);
      setErrorMessage(err?.message || 'Error processing photos. Please try again.');
      setTimeout(() => setErrorMessage(''), 6000);
    } finally {
      setIsProcessing(false);
      setProcessStatus('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFiles(e.target.files);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleSetCover = (imgUrl: string) => {
    // Put cover image first in the list
    const filtered = allImages.filter(img => img !== imgUrl);
    const reordered = [imgUrl, ...filtered];
    onChange(reordered, imgUrl);
  };

  const handleDeleteImage = (indexToRemove: number) => {
    const targetImage = allImages[indexToRemove];
    const updated = allImages.filter((_, idx) => idx !== indexToRemove);
    let newCover = activeCover;
    if (targetImage === activeCover) {
      newCover = updated[0] || '';
    }
    onChange(updated, newCover);
  };

  const handleMoveImage = (index: number, direction: 'left' | 'right') => {
    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= allImages.length) return;

    const copy = [...allImages];
    const temp = copy[index];
    copy[index] = copy[targetIndex];
    copy[targetIndex] = temp;

    // If item 0 moved, update cover accordingly
    const newCover = copy[0] || '';
    onChange(copy, newCover);
  };

  const handleAddFromUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInputValue.trim()) return;
    setIsProcessing(true);
    setProcessStatus('Importing and compressing product photo…');
    setErrorMessage('');
    try {
      const response = await fetch(urlInputValue.trim());
      if (!response.ok) throw new Error(`Could not import image (HTTP ${response.status}).`);
      const blob = await response.blob();
      if (!blob.type.startsWith('image/')) throw new Error('The URL did not return an image.');
      const imageName = decodeURIComponent(new URL(urlInputValue.trim()).pathname.split('/').pop() || 'product-photo');
      const file = new File([blob], imageName, { type: blob.type });
      const adminToken = localStorage.getItem('hoc_admin_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_token') || '';
      const url = await uploadProductPhoto(file, adminToken);
      onChange([...allImages, url], activeCover || url);
      setUrlInputValue('');
      setShowUrlInput(false);
    } catch (error: any) {
      setErrorMessage(error?.message || 'Could not import and compress this image.');
    } finally {
      setIsProcessing(false);
      setProcessStatus('');
    }
  };

  return (
    <div className="space-y-4" id="product-image-uploader">
      <div className="flex items-center justify-between">
        <div>
          <label className="block font-bold text-slate-800 text-xs sm:text-sm">
            Product Photos
          </label>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Photos are centered to 4:3, resized to 1600 × 1200, and compressed before saving. The first image is the main cover photo.
          </p>
        </div>
        <span className="px-2.5 py-1 bg-amber-100 text-amber-900 rounded-lg text-xs font-bold shrink-0">
          {allImages.length} Photo{allImages.length !== 1 ? 's' : ''}
        </span>
      </div>

      {errorMessage && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Drag-and-Drop / Upload Area */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !isProcessing && fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all duration-200 flex flex-col items-center justify-center min-h-[150px] ${
          isDragging 
            ? 'border-amber-500 bg-amber-50/70 scale-[1.01]' 
            : 'border-amber-400/60 hover:border-amber-500 bg-amber-50/20 hover:bg-amber-50/50'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />

        {isProcessing ? (
          <div className="flex flex-col items-center gap-2 py-2">
            <Loader2 className="w-8 h-8 text-amber-600 animate-spin" />
            <div className="font-bold text-slate-800 text-xs">{processStatus}</div>
            <div className="text-[10px] text-slate-500">Optimizing and saving...</div>
          </div>
        ) : (
          <>
            <div className="w-12 h-12 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center mb-3 shadow-md shadow-amber-500/20">
              <Upload className="w-6 h-6" />
            </div>
            <div className="font-extrabold text-slate-900 text-sm sm:text-base">
              + Add Photos (Select photos from device)
            </div>
            <p className="text-xs text-slate-600 mt-1">
              4:3 · 1600 × 1200 · compressed WebP
            </p>
            <div className="mt-3.5 inline-flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs shadow-sm transition-transform active:scale-95">
              <Plus className="w-4 h-4" />
              <span>Browse / Select from Gallery</span>
            </div>
          </>
        )}
      </div>

      {/* Uploaded Photos Grid */}
      {allImages.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600 px-1">
            <span className="font-bold text-slate-800">Uploaded Photos ({allImages.length}):</span>
            <span className="text-[11px] text-slate-500">Use arrows to reorder • Click star to make cover photo</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {allImages.map((img, idx) => {
              const isCover = img === activeCover || (idx === 0 && !activeCover);

              return (
                <div
                  key={idx}
                  className={`group relative bg-white rounded-xl border p-2 flex flex-col justify-between transition-all ${
                    isCover 
                      ? 'border-amber-500 ring-2 ring-amber-500/20 shadow-sm' 
                      : 'border-slate-200 hover:border-slate-300 shadow-2xs'
                  }`}
                >
                  {/* Top Badges */}
                  <div className="flex items-center justify-between gap-1 mb-1.5 z-10">
                    {isCover ? (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-amber-500 text-slate-950 rounded text-[10px] font-extrabold tracking-wide">
                        <Star className="w-2.5 h-2.5 fill-slate-950" />
                        <span>MAIN</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSetCover(img)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-900 rounded text-[10px] font-medium transition-colors cursor-pointer"
                        title="Set as Main Cover Photo"
                      >
                        <Star className="w-2.5 h-2.5" />
                        <span>Set as Main</span>
                      </button>
                    )}

                    <span className="text-[10px] text-slate-400 font-mono">
                      #{idx + 1}
                    </span>
                  </div>

                  {/* Thumbnail */}
                  <div 
                    onClick={() => openDocumentViewer({
                      url: img,
                      images: allImages,
                      initialIndex: idx,
                      title: `Product Image #${idx + 1}`,
                      subtitle: idx === 0 && mainImage === img ? 'Main Cover Photo' : undefined,
                      documentType: 'PRODUCT'
                    })}
                    className="h-28 w-full bg-slate-50 rounded-lg flex items-center justify-center overflow-hidden mb-2 border border-slate-100 cursor-pointer group relative"
                    title="Click to view full image in gallery viewer"
                  >
                    <img
                      src={img}
                      alt={`Upload ${idx + 1}`}
                      className="w-full h-full object-contain p-1 group-hover:scale-105 transition-transform"
                    />
                  </div>

                  {/* Bottom Action Controls */}
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveImage(idx, 'left')}
                        className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        title="Move Earlier"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === allImages.length - 1}
                        onClick={() => handleMoveImage(idx, 'right')}
                        className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        title="Move Later"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteImage(idx)}
                      className="p-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 hover:text-rose-800 transition-colors cursor-pointer"
                      title="Remove Photo"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Secondary Helper: Toggle to Paste URL */}
      <div className="pt-2 border-t border-slate-100">
        {!showUrlInput ? (
          <button
            type="button"
            onClick={() => setShowUrlInput(true)}
            className="text-xs font-semibold text-slate-500 hover:text-amber-700 inline-flex items-center gap-1.5 transition-colors"
          >
            <LinkIcon className="w-3.5 h-3.5" />
            <span>Need to add image from web URL or SVG link? Click here</span>
          </button>
        ) : (
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Add Photo from Web URL:</span>
              <button
                type="button"
                onClick={() => setShowUrlInput(false)}
                className="text-[11px] text-slate-500 hover:text-slate-700"
              >
                Close
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="url"
                placeholder="https://example.com/photo.jpg"
                value={urlInputValue}
                onChange={(e) => setUrlInputValue(e.target.value)}
                className="flex-1 p-2 bg-white border border-slate-200 rounded-lg text-xs font-mono"
              />
              <button
                type="button"
                onClick={handleAddFromUrl}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold"
              >
                Add URL
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
