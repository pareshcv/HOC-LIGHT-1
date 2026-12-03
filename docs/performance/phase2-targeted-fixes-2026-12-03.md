# Phase 2 Targeted Media and PI Share Fixes

## Dashboard photo upload and storage

- Images uploaded from operational dashboards are normalized to WebP in the shared upload compressor, including camera captures, gallery selections, profile/visit images, stage photos, and generated PI photo files.
- Image uploads retain the existing 400 KB cap. The stage-photo preset keeps its 3:4 crop and starts at 1920 × 2560; it retries at 1728 × 2304 and 1536 × 2048 only if needed to meet the cap. Other image uploads preserve their aspect ratio and use the configured 2560 px dimension ceiling.
- PDFs and non-image attachments pass through without image conversion.
- Admin Website Settings uploads continue to use their dedicated original-file path and remain excluded from dashboard compression, resizing, crop, and format conversion.

## Gallery export and sharing

- Stored WebP bytes remain unchanged.
- The universal document/gallery viewer converts image exports to a high-quality JPEG with a `.jpg` filename for device downloads and photo sharing.
- The JPEG export is not constrained by the upload-size cap; only stored uploads have the 400 KB limit.
- For PI photocopies, the image and payment caption are carried together in the native share payload. The caption includes payment mode, cash/bank amounts, split percentages where available, and total. PI share entry points use approved revision payment data where available.
- Browsers that do not support JPEG clipboard images fall back to a JPG download for ordinary photo copy. When PI payment details must stay attached to the file, the viewer requires a native share path that accepts both file and caption rather than silently splitting them.

## Stage-photo upload diagnosis

The intermittent Storekeeper gallery failure came from three matching hard limits in the shared flow:

1. The `photo-3:4` preset used fixed 1920 × 2560 dimensions, searched encoder quality down to 0.58, and previously made only one output-size attempt. Detailed or noisy frames could remain over 400 KB, while simpler photos passed.
2. The server and picker previously rejected lower 3:4 dimensions, preventing the documented 10–20% resolution fallback.
3. The approved fallback band now accepts 1920 × 2560, 1728 × 2304, and 1536 × 2048 while keeping the 3:4 ratio and 400 KB upload cap.

The fixed-frame flow covers Storekeeper material issue/packing, Production Manager stage photos, Factory dispatch parcel/bilty, and Sales visit captures. The inspected Sales call-log flow does not attach a photo.

Image detail, sensor noise, sharpness, and lighting affect encoded size. Resolution fallback is used only when quality reduction cannot fit the upload cap.
