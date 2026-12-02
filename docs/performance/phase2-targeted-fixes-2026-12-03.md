# Phase 2 Targeted Fixes: Website Media Integrity and Request Timing

## Scope

This change addresses the confirmed website-settings media handling defect and adds request-level evidence for investigating slow API responses. It does not claim that a single root cause explains all reported loading delays; the request logs showed intermittent 503 responses and long latency tails across multiple API areas.

## Website Settings media

- Added `readOriginalMediaAsDataUrl` for Website Settings image and startup media uploads. It reads the selected file as a Data URL and does not decode it into a canvas, resize, crop, flatten transparency, or recompress it.
- Applied the utility to site logos, address symbols, PWA icons, and startup preview images/video.
- Removed the square aspect-ratio restriction from Website Settings address-symbol uploads and changed the preview to preserve the original aspect ratio.
- Added image MIME/extension handling for AVIF, BMP, SVG, and other image MIME types in persistent file storage.
- PWA custom icons use the original uploaded object for manifest icon entries and no longer claim fixed pixel dimensions for that source. The older generated-icon request format remains supported for compatibility.
- Existing input upload size ceilings remain in place. The dashboard image-compression utility and dashboard upload paths are unchanged.

## Logo rendering

- Replaced fixed IDs in the HOC Light and Lacto inline SVG logos with React instance-unique IDs, so rendering multiple copies on a page does not cause gradient and filter references to collide.

## Diagnostics

- Added an `X-Request-ID` header and structured API timing logs for responses taking at least one second or returning a 5xx status.
- Startup database wait time is recorded when the request waits for hydration.
- MySQL snapshot write logs now correlate queue wait and database persistence duration with the request ID, without logging business payloads or credentials.

These diagnostics measure total API response time and snapshot-write timing. They do not yet provide per-read-query SQL timing, so further query-level instrumentation may be needed if the logs show the delay is inside a read query.

## Safety and verification

- No schema or DDL changes, live database writes, environment changes, or production setting changes are included.
- Existing upload limits, storage persistence checks, PWA legacy endpoint support, UI save flow, and dashboard compression behavior are retained.
- Automated CI and Hostinger preview are expected to run on the pull request. No local test/build run is claimed here.
