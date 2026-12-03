undefined
## Stage-photo upload diagnosis

The intermittent Storekeeper gallery failure came from three matching hard limits in the shared flow:

1. `compressImageForUpload` used the fixed `photo-3:4` preset at exactly 1920 × 2560. It searched JPEG quality only down to 0.58 and allowed exactly one output-size attempt. It never used the documented 10–20% resolution fallback, so detailed/noisy frames could stay above 400 KB and trigger the compression error while simpler photos passed.
2. The server accepted stage photos only at exactly 1920 × 2560, even if a smaller 3:4 JPEG/WebP under 400 KB would have been suitable.
3. The picker rejected any server response whose dimensions differed from exactly 1920 × 2560.

The fix keeps 1920 × 2560 as the first, highest-resolution attempt. If quality reduction alone cannot reach 400 KB, the shared compressor retries at 1728 × 2304 and then 1536 × 2048, stopping as soon as an encoding fits. The server and picker now accept only 3:4 frames in that 20% linear-resolution band and still enforce the 400 KB cap. Because the compression utility is shared, this covers Storekeeper material issue/packing, Production Manager stage photos, Factory dispatch parcel/bilty photos, and Sales visit capture. Sales call logs in the inspected flow do not attach a photo.

The size variation across gallery photos is expected: image detail, sensor noise, sharpness, and lighting affect JPEG entropy. The defect was that the fixed-resolution path had no allowed resolution fallback after its minimum quality still exceeded the cap.
