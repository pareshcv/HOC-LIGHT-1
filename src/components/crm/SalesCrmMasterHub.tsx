
/** Read all pages for the existing CRM registers without truncating their data. */
async function fetchCrmRegister(url: string, headers: HeadersInit): Promise<Response> {
  const key = url.split('/').pop() || '';
  const records: unknown[] = [];
  const seen = new Set<string>();
  let cursor = '';
  do {
    const params = new URLSearchParams({ limit: '100', slim: 'false' });
    if (cursor) params.set('cursor', cursor);
    const response = await fetch(url + '?' + params.toString(), { headers });
    if (!response.ok) return response;
    const page = await response.json();
    if (!Array.isArray(page[key])) throw new Error('Invalid CRM register response.');
    records.push(...page[key]);
    if (!page.hasMore) break;
    cursor = String(page.nextCursor || '');
    if (!cursor || seen.has(cursor)) throw new Error('Invalid CRM continuation cursor.');
    seen.add(cursor);
  } while (true);
  return new Response(JSON.stringify({ [key]: records }), {
    status: 200, headers: { 'Content-Type': 'application/json' }
  });
}
import { MonthSelect } from '../dashboard/MonthSelect';
import { PhotoCaptureDialog, PhotoZoomButtons, photoFrameArea, portraitPhotoFrame } from '../common/PhotoCaptureDialog';
import { encodePhotoJpeg, frameStagePhoto } from '../../utils/stagePhoto';
import { indianDateKey, isClosedFollowup, matchesFollowupView } from '../../utils/followupUtils';
import React, { useState, useEffect, useRef } from 'react';
import { useDashboardSnapshotState } from '../../utils/dashboardSnapshotState';
import { 
  Phone, 
  MapPin, 
  Users, 
  TrendingUp, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  Plus, 
  Pencil, 
  Trash2, 
  Search, 
  ExternalLink, 
  RefreshCw, 
  Store, 
  ArrowRight,
  Check,
  X,
  MessageSquare,
  Building,
  Target,
  Camera
} from 'lucide-react';
import { Customer } from '../../types';
import { IndiaStateCityFields } from '../common/IndiaStateCityFields';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { currentReportTheme, formatReportMonth, reportMonthOptions } from '../../utils/reportMonth';

function VisitPhotoPreview({ original, thumbnail, party }: { original: string; thumbnail?: string; party: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-2">
      <button type="button" onClick={() => setOpen(value => !value)} className="flex items-center gap-2 text-xs font-semibold">
        {thumbnail && !open && <img src={thumbnail} loading="lazy" decoding="async" alt="" className="h-16 w-16 rounded-lg object-cover" />}
        {open ? 'Close original visit photo' : 'View original visit photo'}
      </button>
      {open && <img src={original} decoding="async" alt={`Shop visit photo for ${party}`} className="max-h-[480px] w-full rounded-xl object-contain" />}
    </div>
  );
}

const CALL_OUTCOME_OPTIONS = [
  'Interested',
  'Not Interested',
  'Callback Requested',
  'Not Answered',
  'Busy',
  'Call Rejected',
  'Wrong Number',
  'Other'
] as const;

const normalizeCallOutcome = (outcome?: string) => {
  const legacyOutcomes: Record<string, string> = {
    'Connected - Interested': 'Interested',
    'Connected - Callback Requested': 'Callback Requested',
    'Connected - Not Interested': 'Not Interested',
    'Ringing / No Answer': 'Not Answered'
  };
  const normalized = legacyOutcomes[outcome || ''] || outcome || 'Interested';
  return (CALL_OUTCOME_OPTIONS as readonly string[]).includes(normalized) ? normalized : 'Other';
};

const activityPartyKey = (row: any) => { const mobile = String(row.mobileNumber || '').replace(/\D/g, '').slice(-10); if (mobile.length >= 7) return `mobile:${mobile}`; const name=String(row.shopName||'').trim().toLowerCase().replace(/\s+/g,' '); if(name)return `name:${name}`; if(row.customerId)return `customer:${String(row.customerId)}`; if(row.id)return `record:${String(row.id)}`; return 'party:unknown'; };

const isConnectedCallOutcome = (outcome?: string) =>
  ['Interested', 'Not Interested', 'Callback Requested'].includes(normalizeCallOutcome(outcome));

const splitInterestRows = (value?: string) => {
  const rows = String(value || '').split(/\n|,/).map(item => item.trim()).filter(Boolean);
  return rows.length ? rows : [''];
};
const createCallForm = () => ({
  customerId: '', shopName: '', mobileNumber: '', city: '', state: '', purpose: 'New Inquiry',
  outcome: 'Interested', notes: '', productInterestRows: [''], nextFollowUpDate: ''
});
const createVisitForm = () => ({
  customerId: '', shopName: '', contactPerson: '', mobileNumber: '', city: '', state: '', area: '', nearbyLocation: '',
  purpose: 'Shop Visit', response: 'Positive', interestStatus: 'Interested', orderStatus: 'Not Placed',
  nextVisitRequired: 'No', conversationQuality: 'Good', notes: '', photoUrl: '',
  productInterestRows: [''], followUpDate: '',
  gpsLocation: null as null | { latitude: number; longitude: number; accuracy: number; altitude: number | null; altitudeAccuracy: number | null; capturedAt: string; mapUrl: string }
});

const lookupVisitNearbyLocation = async (latitude: number, longitude: number): Promise<string> => {
  const cacheKey = `hoc-crm-nearby:${latitude.toFixed(4)}:${longitude.toFixed(4)}`;
  const lastRequestKey = 'hoc-crm-nearby:last-request';
  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached !== null) return cached;
    const lastRequestAt = Number(sessionStorage.getItem(lastRequestKey) || 0);
    const delay = Math.max(0, 1100 - (Date.now() - lastRequestAt));
    if (delay) await new Promise(resolve => window.setTimeout(resolve, delay));
    sessionStorage.setItem(lastRequestKey, String(Date.now()));

    const params = new URLSearchParams({ format: 'jsonv2', lat: String(latitude), lon: String(longitude), zoom: '18', addressdetails: '1', 'accept-language': 'en' });
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
      if (!response.ok) return '';
      const result = await response.json();
      const address = result?.address || {};
      const name = [result?.name, address.shop, address.commercial, address.building, address.amenity, address.neighbourhood, address.suburb, address.road]
        .map(value => String(value || '').trim()).find(Boolean) || '';
      const nearbyName = name.slice(0, 80);
      sessionStorage.setItem(cacheKey, nearbyName);
      return nearbyName;
    } finally {
      window.clearTimeout(timeout);
    }
  } catch {
    return '';
  }
};

const captureVisitMapPreview = async (latitude: number, longitude: number): Promise<string> => {
  const [maplibregl, { default: workerUrl }] = await Promise.all([
    import('maplibre-gl'),
    import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url')
  ]);
  maplibregl.setWorkerUrl(workerUrl);
  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;left:-10000px;top:0;width:960px;height:640px;opacity:0.01;pointer-events:none;';
  document.body.appendChild(container);
  const map = new maplibregl.Map({
    container,
    style: 'https://tiles.openfreemap.org/styles/fiord',
    center: [longitude, latitude],
    // Match the close neighborhood detail in the provided reference.
    zoom: 16,
    interactive: false,
    attributionControl: false,
    canvasContextAttributes: { preserveDrawingBuffer: true },
    pixelRatio: 2
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('The free map preview took too long to load. Please retry.')), 20000);
      map.once('load', () => {
        void (async () => {
          const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="58" viewBox="0 0 44 58"><path d="M22 1C10.4 1 1 10.4 1 22c0 15.8 21 35 21 35s21-19.2 21-35C43 10.4 33.6 1 22 1Z" fill="#2563eb" stroke="#fff" stroke-width="2.5"/><circle cx="22" cy="22" r="6" fill="#fff"/></svg>';
          const icon = new Image();
          const iconReady = new Promise<void>((resolveIcon, rejectIcon) => {
            icon.onload = () => resolveIcon();
            icon.onerror = () => rejectIcon(new Error('Could not prepare the GPS pin for the map preview.'));
          });
          icon.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
          await iconReady;
          const iconCanvas = document.createElement('canvas');
          iconCanvas.width = 44;
          iconCanvas.height = 58;
          const iconContext = iconCanvas.getContext('2d');
          if (!iconContext) throw new Error('Could not prepare the GPS pin for the map preview.');
          iconContext.drawImage(icon, 0, 0, 44, 58);
          map.addImage('visit-location-pin-image', iconContext.getImageData(0, 0, 44, 58));
          map.addSource('visit-location', {
            type: 'geojson',
            data: { type: 'Feature', geometry: { type: 'Point', coordinates: [longitude, latitude] }, properties: {} }
          });
          map.addLayer({
            id: 'visit-location-dot',
            type: 'circle',
            source: 'visit-location',
            paint: { 'circle-radius': 11, 'circle-color': '#2563eb', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 4 }
          });
          map.addLayer({
            id: 'visit-location-pin',
            type: 'symbol',
            source: 'visit-location',
            layout: {
              'icon-image': 'visit-location-pin-image',
              'icon-anchor': 'bottom',
              'icon-size': 1,
              'icon-allow-overlap': true,
              'icon-ignore-placement': true
            }
          });
          map.once('idle', () => {
            window.clearTimeout(timeout);
            const renderedPin = map.queryRenderedFeatures(undefined, { layers: ['visit-location-dot'] }).length > 0;
            if (!renderedPin) {
              reject(new Error('The captured GPS location could not be shown on the map. Please retry the visit photo.'));
              return;
            }
            resolve();
          });
        })().catch(error => {
          window.clearTimeout(timeout);
          reject(error);
        });
      });
    });
    return map.getCanvas().toDataURL('image/jpeg', 0.92);
  } finally {
    map.remove();
    container.remove();
  }
};

export interface SalesCrmMasterHubProps {
  currentUser: any;
  isSalesHead?: boolean;
}

export const SalesCrmMasterHub: React.FC<SalesCrmMasterHubProps> = ({ currentUser, isSalesHead = false }) => {
  const [activeSubTab, setActiveSubTab] = useState<'calls' | 'visits' | 'followups' | 'analytics' | 'customer360'>('calls');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Data states
  const [calls, setCalls] = useDashboardSnapshotState<any[]>('sales-crm:calls', []);
  const [visits, setVisits] = useDashboardSnapshotState<any[]>('sales-crm:visits', []);
  const [followups, setFollowups] = useDashboardSnapshotState<any[]>('sales-crm:followups', []);
  const [followupView, setFollowupView] = useState<'all' | 'overdue' | 'today' | 'upcoming'>('all');
  const localToday = indianDateKey();
  const filteredFollowups = followups.filter(f => matchesFollowupView(f, followupView, localToday));
  const [customer360, setCustomer360] = useDashboardSnapshotState<any[]>('sales-crm:customer-360', []);
  const [crmContacts, setCrmContacts] = useDashboardSnapshotState<any[]>('sales-crm:virtual-contacts', []);
  const [rescheduleDates, setRescheduleDates] = useState<Record<string, string>>({});
  const [targetDrafts, setTargetDrafts] = useState<Record<string, string>>({});
  const [analyticsMonth, setAnalyticsMonth] = useState(indianDateKey().slice(0, 7));
  const [availableCrmMonths, setAvailableCrmMonths] = useState<string[]>([]);
  const [analytics, setAnalytics] = useDashboardSnapshotState<any>('sales-crm:analytics', null);
  const [reportRepId, setReportRepId] = useState('all');
  const [reportBusy, setReportBusy] = useState(false);
  const [selectedCallOutcome, setSelectedCallOutcome] = useState<string | null>(null);
  const [timelineSelection, setTimelineSelection] = useState<{ kind: 'call' | 'visit'; row: any } | null>(null);

  // Modals & form state
  const [showCallModal, setShowCallModal] = useState(false);
  const [editingCallId, setEditingCallId] = useState<string | null>(null);
  const [editingVisitId, setEditingVisitId] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [visitCameraOpen, setVisitCameraOpen] = useState(false);
  const [visitZoom, setVisitZoom] = useState(1);
  const cameraSession = useRef(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState('');
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [showVisitModal, setShowVisitModal] = useState(false);
  const [showFollowupModal, setShowFollowupModal] = useState(false);

  // Form inputs
  const [callForm, setCallForm] = useState(createCallForm);
  const [visitForm, setVisitForm] = useState(createVisitForm);
  const [followupForm, setFollowupForm] = useState({ customerId: '', title: '', shopName: '', dueDate: indianDateKey(), type: 'call', description: '' });

  const loadCrmData = async () => {
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const headers = { Authorization: `Bearer ${token}` };

      const [cRes, vRes, fRes, aRes, monthsRes] = await Promise.all([
        fetchCrmRegister('/api/crm/calls', headers),
        fetchCrmRegister('/api/crm/visits', headers),
        fetchCrmRegister('/api/crm/followups', headers),
        fetch(`/api/crm/analytics?month=${analyticsMonth}`, { headers }),
        fetch(`/api/crm/month-options?${new URLSearchParams({ scope: 'crm', repId: reportRepId }).toString()}`, { headers })
      ]);

      const [cData, vData, fData, aData, monthsData] = await Promise.all([cRes.json(), vRes.json(), fRes.json(), aRes.json(), monthsRes.json()]);
      if (cRes.ok) setCalls(cData.calls || []);
      if (vRes.ok) setVisits(vData.visits || []);
      if (fRes.ok) setFollowups(fData.followups || []);
      if (aRes.ok) setAnalytics(aData);
      if (monthsRes.ok) setAvailableCrmMonths(reportMonthOptions(monthsData.months || []));
      const [customerRes, contactsRes] = await Promise.all([
        fetch('/api/crm/customer-360', { headers }),
        fetchCrmRegister('/api/crm/contacts', headers)
      ]);
      if (customerRes.ok) setCustomer360((await customerRes.json()).customers || []);
      if (contactsRes.ok) setCrmContacts((await contactsRes.json()).contacts || []);
      const failed = [cRes, vRes, fRes, aRes].find(response => !response.ok);
      if (failed) throw new Error(`CRM data request failed (${failed.status}).`);

    } catch (err: any) {
      setError(err?.message || 'Failed to load CRM data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCrmData();
  }, [analyticsMonth, reportRepId]);

  useEffect(() => {
    const months = reportMonthOptions(availableCrmMonths);
    if (months.length && !months.includes(analyticsMonth)) setAnalyticsMonth(months[0]);
  }, [availableCrmMonths, analyticsMonth]);

  const handleCreateCall = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch(editingCallId ? `/api/crm/calls/${encodeURIComponent(editingCallId)}` : '/api/crm/calls', { method: editingCallId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...callForm, productInterest: callForm.productInterestRows.filter(value => value.trim()).join('\n') }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Failed to save call.');
      setSuccessMsg(editingCallId ? 'Call updated successfully.' : 'Call logged successfully.');
      setShowCallModal(false); setEditingCallId(null);
      setCallForm(createCallForm()); void loadCrmData();
    } catch (err: any) { setError(err?.message || 'Failed to save call.'); }
  };

  const handleCreateVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (photoProcessing) { setError('Please wait while the captured photo and map preview are being prepared.'); return; }
    if (!editingVisitId && (!visitForm.photoUrl || !visitForm.gpsLocation)) { setError('Capture a live shop photo with location before saving this visit.'); return; }
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch(editingVisitId ? `/api/crm/visits/${encodeURIComponent(editingVisitId)}` : '/api/crm/visits', { method: editingVisitId ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...visitForm, productInterest: visitForm.productInterestRows.filter(value => value.trim()).join('\n') }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Failed to save shop visit.');
      setSuccessMsg(editingVisitId ? 'Shop visit updated successfully.' : 'Shop visit logged successfully.');
      closeVisitCamera(); setShowVisitModal(false); setEditingVisitId(null);
      setVisitForm(createVisitForm()); setCapturedPreviewUrl(''); setPhotoProcessing(false); void loadCrmData();
    } catch (err: any) { setError(err?.message || 'Failed to save shop visit.'); }
  };

  const stopVisitCamera = () => { cameraStreamRef.current?.getTracks().forEach(track => track.stop()); cameraStreamRef.current = null; setCameraReady(false); };
  useEffect(() => () => {
    cameraSession.current++;
    cameraStreamRef.current?.getTracks().forEach(track => track.stop());
  }, []);

  const closeVisitCamera = () => {
    cameraSession.current++;
    stopVisitCamera();
    setVisitCameraOpen(false);
    setCapturedPreviewUrl('');
  };

  const startVisitCamera = async () => {
    setError(''); setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia || !navigator.geolocation) { setCameraError('Live camera and location are supported only in a secure browser context (HTTPS).'); return; }
    const session = ++cameraSession.current;
    setVisitCameraOpen(true);
    setVisitZoom(1);
    setCapturedPreviewUrl('');
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }));
      if (session !== cameraSession.current) return;
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'user' }, width: { ideal: 2160 }, height: { ideal: 1620 } }, audio: false });
      if (session !== cameraSession.current || !cameraVideoRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      cameraStreamRef.current?.getTracks().forEach(track => track.stop()); cameraStreamRef.current = stream;
      if (cameraVideoRef.current) { cameraVideoRef.current.srcObject = stream; await cameraVideoRef.current.play(); }
      if (session !== cameraSession.current) return;
      const { latitude, longitude, accuracy, altitude, altitudeAccuracy } = position.coords; const capturedAt = new Date().toISOString();
      setVisitForm(prev => ({ ...prev, gpsLocation: { latitude, longitude, accuracy, altitude, altitudeAccuracy, capturedAt, mapUrl: `https://maps.google.com/?q=${latitude},${longitude}` } })); setCameraReady(true);
    } catch (err: any) { if (session !== cameraSession.current) return; setCameraError(err?.code === 1 ? 'Allow camera and location access to capture a shop visit.' : err?.message || 'Could not access the camera or current location.'); stopVisitCamera(); }
  };

  const captureVisitPhoto = async () => {
    const video = cameraVideoRef.current; const gps = visitForm.gpsLocation;
    if (!video || !gps || video.videoWidth === 0) { setCameraError('Wait for the live camera and location to be ready.'); return; }

    const capturedGps = { ...gps, capturedAt: new Date().toISOString() };
    let canvas: HTMLCanvasElement;
    try {
      canvas = frameStagePhoto(video, visitZoom);
    } catch {
      setCameraError('Could not prepare the captured photo.');
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) { setCameraError('Could not prepare the captured photo.'); return; }
    ctx.filter = 'none';
    setCapturedPreviewUrl(canvas.toDataURL('image/jpeg', 0.8));
    setPhotoProcessing(true);
    setCameraError('');
    setVisitForm(prev => ({ ...prev, gpsLocation: capturedGps, photoUrl: '' }));
    stopVisitCamera();

    try {
      const nearbyLocation = await lookupVisitNearbyLocation(capturedGps.latitude, capturedGps.longitude);
      setVisitForm(prev => ({ ...prev, nearbyLocation }));
      const mapPreviewUrl = await captureVisitMapPreview(capturedGps.latitude, capturedGps.longitude);
      const mapImage = new Image();
      const mapLoaded = await new Promise<boolean>(resolve => {
        mapImage.onload = () => resolve(true);
        mapImage.onerror = () => resolve(false);
        mapImage.src = mapPreviewUrl;
      });
      if (!mapLoaded) throw new Error('The map snapshot image could not be decoded. Please retry.');

      const stampHeight = Math.max(112, Math.round(canvas.height * 0.22));
      const mapHeight = stampHeight;
      const mapWidth = Math.min(Math.round(mapHeight * 1.5), Math.round(canvas.width * 0.44));
      const maxTextWidth = Math.max(96, canvas.width - mapWidth - 24);
      const fontSize = Math.max(14, Math.min(34, Math.round(canvas.width * 0.03), Math.round(stampHeight * 0.095)));
      const lineHeight = Math.max(16, Math.round(fontSize * 1.35));
      ctx.font = `600 ${fontSize}px sans-serif`;
      const capturedDate = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(capturedGps.capturedAt));
      const capturedTime = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).format(new Date(capturedGps.capturedAt));
      const altitudeText = gps.altitude == null ? 'ALT unavailable' : `ALT ${gps.altitude.toFixed(1)}m${gps.altitudeAccuracy == null ? '' : ` ±${gps.altitudeAccuracy.toFixed(1)}m`}`;
      const details = [
        `SHOP · ${visitForm.shopName.trim() || 'Shop name not entered'}`,
        `${capturedDate} · ${capturedTime} IST`,
        ...(nearbyLocation ? [`Nearby · ${nearbyLocation}`] : []),
        `LAT ${capturedGps.latitude.toFixed(6)} · LON ${capturedGps.longitude.toFixed(6)}`,
        `${altitudeText} · GPS ACC ±${Math.round(capturedGps.accuracy)}m`
      ];
      const stampLines = details.flatMap(detail => {
        const words = detail.split(/\s+/); const wrapped: string[] = []; let line = '';
        for (const word of words) {
          const next = line ? `${line} ${word}` : word;
          if (line && ctx.measureText(next).width > maxTextWidth) { wrapped.push(line); line = word; } else line = next;
        }
        if (line) wrapped.push(line);
        return wrapped;
      });
      ctx.fillStyle = 'rgba(5, 18, 38, 0.88)';
      ctx.fillRect(0, canvas.height - stampHeight, canvas.width, stampHeight);
      const title = 'HOC LIGHT · SALES VISIT';
      const titleFontSize = Math.max(fontSize + 2, Math.min(40, Math.round(stampHeight * 0.13)));
      const stampTop = canvas.height - stampHeight;
      ctx.font = `700 ${titleFontSize}px sans-serif`;
      ctx.fillStyle = '#f4c451';
      ctx.fillText(title, 14, stampTop + titleFontSize + 8, maxTextWidth);
      ctx.font = `600 ${fontSize}px sans-serif`;
      ctx.fillStyle = '#fff';
      const maxLines = Math.max(1, Math.floor((stampHeight - titleFontSize - 18) / lineHeight));
      stampLines.slice(0, maxLines).forEach((line, index) => ctx.fillText(line, 14, stampTop + titleFontSize + 16 + lineHeight * (index + 1), maxTextWidth));
      const mapX = canvas.width - mapWidth;
      const mapY = stampTop;
      ctx.drawImage(mapImage, mapX, mapY, mapWidth, mapHeight);
      const attributionHeight = Math.max(13, Math.round(mapHeight * 0.09));
      ctx.fillStyle = 'rgba(5, 18, 38, 0.82)';
      ctx.fillRect(mapX, mapY + mapHeight - attributionHeight, mapWidth, attributionHeight);
      ctx.fillStyle = '#fff';
      ctx.font = `500 ${Math.max(5, Math.round(mapHeight * 0.035))}px sans-serif`;
      ctx.fillText(`OpenFreeMap © OpenMapTiles · © OpenStreetMap${nearbyLocation ? ' · © OSM contributors' : ''}`, mapX + 4, mapY + mapHeight - 4, mapWidth - 8);
      const photoUrl = await encodePhotoJpeg(canvas);
      setVisitForm(prev => ({ ...prev, gpsLocation: capturedGps, photoUrl }));
      closeVisitCamera();
      setPhotoProcessing(false);
      setCameraError('');
    } catch (err: any) {
      setPhotoProcessing(false);
      setCameraError(err?.message || 'The photo was captured, but the map snapshot could not be attached. Please retake and retry.');
    }
  };

  const deleteActivity = async (kind: 'calls' | 'visits', id: string) => {
    if (!window.confirm(`Delete this ${kind === 'calls' ? 'call' : 'shop visit'} record?`)) return;
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const response = await fetch(`/api/crm/${kind}/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Unable to delete activity.');
      setSuccessMsg('Activity deleted.'); void loadCrmData();
    } catch (err: any) { setError(err?.message || 'Unable to delete activity.'); }
  };

  const handleCreateFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch('/api/crm/followups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(followupForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create follow-up.');
      setSuccessMsg('Follow-up scheduled successfully.');
      setShowFollowupModal(false);
      setFollowupForm({ customerId: '', title: '', shopName: '', dueDate: indianDateKey(), type: 'call', description: '' });
      void loadCrmData();
    } catch (err: any) {
      setError(err?.message || 'Failed to create follow-up.');
    }
  };

  const handleCompleteFollowup = async (id: string) => {
    try {
      const token = localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_customer_token') || '';
      const res = await fetch(`/api/crm/followups/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: 'Completed' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to complete follow-up.');
      void loadCrmData();
    } catch (err: any) {
      setError(err?.message || 'Failed to complete follow-up.');
    }
  };

  const handleReschedule = async (id: string) => {
    const rescheduleDate = rescheduleDates[id];
    if (!rescheduleDate) { setError('Choose a new follow-up date.'); return; }
    try {
      const token = localStorage.getItem('hoc_member_token') || '';
      const response = await fetch(`/api/crm/followups/${id}/status`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ status: 'Rescheduled', rescheduleDate }) });
      if (!response.ok) throw new Error((await response.json()).error || 'Reschedule failed.');
      void loadCrmData();
    } catch (error: any) { setError(error.message); }
  };

  const handleUpdateTarget = async (id: string, current: any) => {
    try {
      const targets = ['calls', 'visits', 'inquiries', 'orders', 'revenue'].reduce((result: any, key) => {
        const raw = targetDrafts[`${id}:${key}`] ?? current?.[key] ?? 0;
        result[key] = Number(raw);
        if (!Number.isFinite(result[key]) || result[key] < 0) throw new Error(`Enter a valid ${key} target.`);
        return result;
      }, {});
      const token = localStorage.getItem('hoc_member_token') || '';
      const response = await fetch('/api/crm/targets', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ repId: id, month: analyticsMonth, targets }) });
      if (!response.ok) throw new Error((await response.json()).error || 'Target update failed.');
      setSuccessMsg('Monthly target saved.'); void loadCrmData();
    } catch (error: any) { setError(error.message); }
  };

  const downloadReport = async (kind: 'pdf' | 'xlsx') => {
    setReportBusy(true); setError('');
    try {
      const token = localStorage.getItem('hoc_member_token') || '';
      const repId = reportRepId === 'all' && currentUser?.role === 'SALES_REPRESENTATIVE' ? String(currentUser?.userId || currentUser?.id || '') : reportRepId;
      const query = new URLSearchParams({ month: analyticsMonth, repId });
      const theme = currentReportTheme();
      if (kind === 'pdf') Object.entries(theme).forEach(([key,value])=>query.set(key,value));
      const response = await fetch(`/api/crm/reports/${kind === 'pdf' ? `pdf?type=detailed&${query}` : `data?${query}`}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.error || `Report download failed (${response.status}).`); }
      const filename = `HOC_Sales_Report_${analyticsMonth}_${repId === 'all' ? 'team' : repId}`;
      if (kind === 'pdf') {
        const blob = await response.blob(); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `${filename}.pdf`; link.click(); URL.revokeObjectURL(link.href);
      } else {
        const data = await response.json();
        const fields = (rows: any[]) => rows.map((row: any) => [row.timestamp || row.createdAt || row.date || '', row.shopName || row.customerName || row.partyName || '', row.mobileNumber || row.customerMobile || row.mobile || '', row.title || row.productName || row.purpose || row.status || '', row.outcome || row.response || row.stage || row.orderStatus || '', row.totalAmount || row.grandTotal || row.amount || '', row.partyType || '', [row.notes || row.description || '',row.photoUrl ? `Visit photo: ${String(row.photoUrl).startsWith('data:')?'attached':row.photoUrl}` : '',row.gpsLocation?.mapUrl || ''].filter(Boolean).join(' · ')]);
        const overview = (analytics?.targets || []).filter((rep: any) => reportRepId === 'all' || rep.id === reportRepId).flatMap((rep: any) => ['calls','visits','inquiries','orders','revenue'].map((key: string) => [rep.name,key,rep.targets?.[key] || 0,rep.achieved?.[key] || 0,rep.pending?.[key] || 0,rep.targets?.[key] ? Math.min(100,Math.round((rep.achieved?.[key] || 0) * 100 / rep.targets[key])) : 0]));
        const chartTargets = (analytics?.targets || []).filter((rep: any) => reportRepId === 'all' || rep.id === reportRepId).reduce((totals: any, rep: any) => { for (const key of ['calls','visits','inquiries','orders','revenue']) { totals[key].target += Number(rep.targets?.[key] || 0); totals[key].achieved += Number(rep.achieved?.[key] || 0); } return totals; }, { calls:{target:0,achieved:0},visits:{target:0,achieved:0},inquiries:{target:0,achieved:0},orders:{target:0,achieved:0},revenue:{target:0,achieved:0} });
        const { buildXlsxWorkbook } = await import('../../utils/xlsxExport');
        const workbook = buildXlsxWorkbook([
          { name: 'Overview', rows: [['Representative','Metric','Target','Achieved','Remaining','Completion %'], ...overview] },
          { name: 'Chart Data', rows: [['Chart','Metric','Target','Achieved'], ['Calls & Visits','Calls',chartTargets.calls.target,chartTargets.calls.achieved], ['Calls & Visits','Visits',chartTargets.visits.target,chartTargets.visits.achieved], ['Inquiries & Orders','Inquiries',chartTargets.inquiries.target,chartTargets.inquiries.achieved], ['Inquiries & Orders','Orders',chartTargets.orders.target,chartTargets.orders.achieved], ['Revenue','Revenue',chartTargets.revenue.target,chartTargets.revenue.achieved]] },
          { name: 'Party Summary', rows: [['Party type','Shop / Party','Contact','Mobile','Created'], ...[...(data.partySummary?.newParties || []).map((x: any)=>['New',x.shopName||x.fullName||'',x.contactPerson||x.fullName||'',x.mobile||'',x.createdAt||'']), ...(data.partySummary?.existingParties || []).map((x: any)=>['Existing',x.shopName||x.fullName||'',x.contactPerson||x.fullName||'',x.mobile||'',x.createdAt||''])] ] },
          ...(['calls','visits','followups','inquiries','completedOrders','pendingInquiries','pendingOrders'] as const).map(key => ({ name: ({completedOrders:'Completed Orders',pendingInquiries:'Pending Inquiries',pendingOrders:'Pending Orders'} as any)[key] || key[0].toUpperCase()+key.slice(1), rows: [['Date / Time','Party','Contact','Activity / Item','Outcome / Status','Amount','Party Type','Notes'], ...fields(data[key] || [])] }))
        ], `HOC Sales Performance · ${formatReportMonth(analyticsMonth)}`, theme);
        const link = document.createElement('a'); link.href = URL.createObjectURL(workbook); link.download = `${filename}.xlsx`; link.click(); URL.revokeObjectURL(link.href);
      }
    } catch (err: any) { setError(err?.message || 'Could not create report.'); }
    finally { setReportBusy(false); }
  };


  return (
    <div className="space-y-6 overflow-x-clip">
      {timelineSelection && (() => {
        const selectedKey = activityPartyKey(timelineSelection.row);
        const history = [
          ...calls.filter(row => activityPartyKey(row) === selectedKey).map(row => ({ ...row, timelineKind: 'Call' })),
          ...visits.filter(row => activityPartyKey(row) === selectedKey).map(row => ({ ...row, timelineKind: 'Shop Visit' })),
          ...followups.filter(row => activityPartyKey(row) === selectedKey).map(row => ({ ...row, timelineKind: row.type === 'instruction' ? 'Instruction' : 'Follow-up' }))
        ].sort((a, b) => new Date(b.timestamp || b.createdAt || b.completedAt || b.dueDate || 0).getTime() - new Date(a.timestamp || a.createdAt || a.completedAt || a.dueDate || 0).getTime());
        const party = history.find(row => row.shopName || row.mobileNumber || row.contactPerson) || timelineSelection.row;
        const display = (value: any) => value === undefined || value === null || value === '' ? '' : String(value);
        const partyName = party.shopName || party.customerName || party.partyName || 'Party timeline';
        const partyPhone = party.mobileNumber || party.phone || party.mobile || '';
        const partyDetails = [
          ['Party', partyName], ['Contact person', party.contactPerson || party.contactName],
          ['Mobile', partyPhone], ['Customer ID', party.customerId],
          ['Area / City', [party.area, party.city].filter(Boolean).join(', ')],
          ['State', party.state], ['Email', party.email]
        ].filter(([, value]) => Boolean(value));
        return <section role="dialog" aria-modal="true" aria-label={`${partyName} timeline`} className="fixed inset-0 z-[120] flex h-dvh flex-col bg-slate-50 text-slate-900">
          <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 shadow-sm">
            <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wide text-blue-700">{timelineSelection.kind === 'call' ? 'Calling Register' : 'Visit Register'} · Full Timeline</p><h1 className="truncate text-lg font-black">{partyName}</h1></div>
            <button type="button" onClick={() => setTimelineSelection(null)} aria-label="Close party timeline" className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold hover:bg-slate-100">Close</button>
          </header>
          <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="mx-auto max-w-5xl space-y-5">
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-base font-black">Party details</h2>
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{partyDetails.map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 p-3"><dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-semibold">{display(value)}</dd></div>)}</dl>
              </section>
              <section>
                <div className="mb-3 flex items-end justify-between"><div><h2 className="text-base font-black">Complete activity history</h2><p className="text-xs text-slate-500">Calls, visits, scheduled follow-ups and instructions, newest first</p></div><span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">{history.length} entries</span></div>
                {history.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">No related activity was found for this party.</div> : <div className="space-y-3">{history.map((item, index) => {
                  const rawDate = item.timestamp || item.createdAt || item.completedAt || item.dueDate;
                  const parsedDate = rawDate ? new Date(rawDate) : null;
                  const dateLabel = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : display(rawDate) || 'Date unavailable';
                  const repName = item.userName || item.salesRepName || item.representativeName || item.createdByName || item.assignedSalesRepName || currentUser?.name || currentUser?.fullName || currentUser?.userName || 'Sales Representative';
                  const notes = item.notes || item.description || item.instructions || item.instruction || item.message || '';
                  const sharedDetails = item.productInterest || item.activity || item.summary || item.sharedText || '';
                  const followDate = item.followUpDate || item.nextFollowUpDate || item.dueDate || item.nextVisitDate;
                  const internalKeys = new Set(['id', 'customerId', 'userId', 'assignedSalesRepId', 'repId', 'timestamp', 'createdAt', 'updatedAt', 'completedAt', 'photoUrl', 'photoThumbnailDataUrl', 'gpsLocation', 'history', 'timelineKind', '_id', '__v']);
                  const extraDetails = Object.entries(item).filter(([key, value]) => !internalKeys.has(key) && (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') && String(value).trim() !== '');
                  return <article key={`${item.timelineKind}-${item.id || index}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3"><div><span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-800">{item.timelineKind}</span><h3 className="mt-2 text-sm font-black">{item.purpose || item.title || item.timelineKind}{item.outcome || item.response ? ` · ${item.outcome || item.response}` : ''}</h3></div><time className="text-xs font-semibold text-slate-600">{dateLabel}</time></div>
                    <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.8fr)]">
                      <div className="space-y-3">
                        <div className="rounded-xl bg-slate-50 p-3"><div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Sales representative</div><div className="mt-1 text-sm font-semibold">{repName}</div>{item.userId && <div className="mt-0.5 text-xs text-slate-500">ID: {item.userId}</div>}</div>
                        {followDate && <div className="rounded-xl bg-amber-50 p-3"><div className="text-[11px] font-bold uppercase tracking-wide text-amber-800">Follow-up / next date</div><div className="mt-1 text-sm font-semibold text-amber-950">{display(followDate)}</div></div>}
                        {sharedDetails && <div className="rounded-xl border border-slate-200 p-3"><div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Product / shared details</div><p className="mt-1 whitespace-pre-wrap break-words text-sm">{display(sharedDetails)}</p></div>}
                        {notes && <div className="rounded-xl border border-slate-200 p-3"><div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{item.timelineKind === 'Instruction' ? 'Instruction' : 'Notes / conversation'}</div><p className="mt-1 whitespace-pre-wrap break-words text-sm">{display(notes)}</p></div>}
                        {item.history?.length > 0 && <div className="rounded-xl border border-slate-200 p-3"><h4 className="mb-2 text-xs font-bold">Follow-up changes</h4>{item.history.map((entry: any, historyIndex: number) => <p key={historyIndex} className="border-t border-slate-100 py-2 text-xs">{entry.previousDueDate} → {entry.dueDate} · {entry.status} · {entry.actorName || entry.actorId} · {entry.timestamp}</p>)}</div>}
                        {extraDetails.length > 0 && <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-xs font-bold">Other saved details ({extraDetails.length})</summary><dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">{extraDetails.map(([key, value]) => <div key={key} className="rounded-lg bg-slate-50 p-2"><dt className="text-[11px] font-bold capitalize text-slate-500">{key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ')}</dt><dd className="mt-0.5 break-words text-xs">{display(value)}</dd></div>)}</dl></details>}
                        <dl className="grid grid-cols-2 gap-2 text-xs">{[['Type', item.type], ['Status', item.status || item.orderStatus], ['Duration', item.duration || item.callDuration], ['Contact', item.contactPerson], ['Mobile', item.mobileNumber]].filter(([, value]) => Boolean(value)).map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-2"><dt className="font-bold text-slate-500">{label}</dt><dd className="mt-0.5 break-words">{display(value)}</dd></div>)}</dl>
                      </div>
                      {item.timelineKind === 'Shop Visit' && (item.photoUrl || item.gpsLocation) ? <div className="space-y-3">
                        {item.photoUrl && <VisitPhotoPreview original={item.photoUrl} thumbnail={item.photoThumbnailDataUrl} party={partyName} />}
                        {item.gpsLocation && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs"><span>GPS: {item.gpsLocation.latitude}, {item.gpsLocation.longitude}{item.gpsLocation.accuracy ? ` · ±${Math.round(item.gpsLocation.accuracy)} m` : ''}</span><a href={item.gpsLocation.mapUrl || `https://maps.google.com/?q=${item.gpsLocation.latitude},${item.gpsLocation.longitude}`} target="_blank" rel="noreferrer" className="font-bold text-blue-700 underline">Open Google Maps location</a></div>}
                      </div> : null}
                    </div>
                  </article>;
                })}</div>}
              </section>
            </div>
          </main>
        </section>;
      })()}
      {/* CRM title and compact actions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3"><h2 className="text-lg font-black tracking-tight text-slate-900">Sales Activity CRM Master</h2><p className="text-xs text-slate-500">Manage calls, shop visits and follow-up actions</p></div>
        <div className="grid grid-cols-3 gap-2">
          <button onClick={() => { setEditingCallId(null); setCallForm(createCallForm()); setShowCallModal(true); }} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-2 py-2.5 text-xs font-bold text-white"><Phone className="h-4 w-4" /> Log Call</button>
          <button onClick={() => { setEditingVisitId(null); setVisitForm(createVisitForm()); setCameraError(''); setShowVisitModal(true); }} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-2 py-2.5 text-xs font-bold text-white"><MapPin className="h-4 w-4" /> Shop Visit</button>
          <button onClick={() => { setFollowupForm({ customerId: '', title: '', shopName: '', dueDate: indianDateKey(), type: 'call', description: '' }); setShowFollowupModal(true); }} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-2 py-2.5 text-xs font-bold text-white"><Calendar className="h-4 w-4" /> Follow-up</button>
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800">{error}</div>}
      {successMsg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">{successMsg}</div>}

      {followups.some(f => matchesFollowupView(f, 'overdue', localToday) || matchesFollowupView(f, 'today', localToday)) && <button type="button" onClick={() => { setActiveSubTab('followups'); setFollowupView('overdue'); }} className="w-full rounded-xl border border-amber-300 bg-amber-50 p-3 text-left text-sm font-semibold text-amber-900">
        Follow-up alert: {followups.filter(f => matchesFollowupView(f, 'overdue', localToday)).length} overdue · {followups.filter(f => matchesFollowupView(f, 'today', localToday)).length} due today
      </button>}
      {/* Primary CRM sections */}
      <div role="tablist" aria-label="Sales activity sections" className="grid grid-cols-4 gap-1.5 border-b border-slate-200 pb-3">
        {[
          { id: 'calls', label: 'Calls', icon: Phone },
          { id: 'visits', label: 'Visits', icon: MapPin },
          { id: 'analytics', label: 'Analytics', icon: Target },
          { id: 'customer360', label: 'Customer 360', icon: Store }
        ].map(tab => <button key={tab.id} type="button" role="tab" aria-selected={activeSubTab === tab.id} aria-pressed={activeSubTab === tab.id} data-selected={activeSubTab === tab.id} onClick={() => setActiveSubTab(tab.id as any)} className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[10px] font-bold transition sm:flex-row sm:gap-2 sm:px-3 sm:text-xs ${activeSubTab === tab.id ? 'bg-slate-900 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
          <tab.icon className="h-4 w-4 shrink-0" /><span className="truncate">{tab.label}</span>
        </button>)}
      </div>

      {activeSubTab === 'customer360' && <div className="space-y-3">{customer360.length === 0 ? <p className="p-4 text-slate-500">No customers in your assigned scope.</p> : customer360.map(entry => <details key={entry.customer.id} className="rounded-xl border border-slate-200 bg-white p-4">
        <summary className="cursor-pointer font-bold">{entry.customer.shopName || entry.customer.fullName} · {entry.customer.mobile}</summary>
        <p className="mt-2 text-xs text-slate-500">Activity is linked using Customer ID. Unlinked historical activity remains in its register.</p>
        {['orders', 'enquiries', 'calls', 'visits', 'opportunities', 'followups'].map(kind => <div key={kind} className="mt-3"><h4 className="text-sm font-bold capitalize">{kind} ({entry[kind].length})</h4>{entry[kind].map((row: any) => <div key={row.id} className="border-b border-slate-100 py-1 text-xs">{row.title || row.purpose || row.stage || row.orderStatus || row.status || kind} · {row.timestamp || row.createdAt || row.date} {kind === 'orders' && <a className="text-blue-700 underline" href={`#order-detail/${encodeURIComponent(row.masterOrderId || row.id)}`}>#{row.masterOrderId || row.id}</a>}</div>)}</div>)}
      </details>)}<section className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="text-sm font-black text-slate-900">Saved CRM Contacts ({crmContacts.length})</h3>{crmContacts.length === 0 ? <p className="mt-2 text-xs text-slate-500">New contacts entered in calls and visits will appear here for reuse.</p> : <div className="mt-2 divide-y divide-slate-100">{crmContacts.map(contact => <div key={contact.id} className="py-2 text-xs"><div className="font-bold text-slate-900">{contact.shopName}</div><div className="text-slate-600">{[contact.contactPerson, contact.mobileNumber, contact.area, contact.city, contact.state].filter(Boolean).join(' · ') || 'No extra contact details'}</div><div className="mt-1 text-slate-500">Calls {calls.filter(row => row.customerId === contact.id).length} · Visits {visits.filter(row => row.customerId === contact.id).length}</div></div>)}</div>}</section></div>}

      {/* Sub-tab 1: Calling Register */}
      {activeSubTab === 'calls' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-sm font-black text-slate-900">Calling Register</h3>
            <button type="button" onClick={() => { setCallForm(createCallForm()); setEditingCallId(null); setShowCallModal(true); }} className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-sky-700 px-3 py-1.5 text-xs font-bold text-white"><Plus className="h-3.5 w-3.5" /> Log Call</button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[1550px] table-fixed border-collapse text-left text-xs">
              <colgroup>
                <col className="w-[220px]" />
                <col className="w-[145px]" />
                <col className="w-[145px]" />
                <col className="w-[150px]" />
                <col className="w-[150px]" />
                <col className="w-[180px]" />
                <col className="w-[180px]" />
                <col className="w-[130px]" />
                <col className="w-[240px]" />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-slate-700">
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Shop / Customer</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Mobile Number</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">City / State</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Purpose</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Outcome</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Product Interest</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Logged By</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Date &amp; Time</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calls.length === 0 ? <tr><td colSpan={9} className="px-4 py-6 text-center text-slate-400">No call records found.</td></tr> : calls.filter((c, index, rows) => rows.findIndex(row => activityPartyKey(row) === activityPartyKey(c)) === index).map(c => <tr key={c.id} className="h-14 hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-3 font-bold text-slate-900"><span className="block max-w-[205px] truncate" title={c.shopName}>{c.shopName}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600">{c.mobileNumber || '—'}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600">{[c.city, c.state].filter(Boolean).join(', ') || '—'}</td>
                  <td className="whitespace-nowrap px-3 py-3 font-semibold text-blue-700"><span className="block max-w-[135px] truncate" title={c.purpose}>{c.purpose}</span></td>
                  <td className="whitespace-nowrap px-3 py-3"><span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">{normalizeCallOutcome(c.outcome)}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600"><span className="block max-w-[165px] truncate" title={c.productInterest || '—'}>{c.productInterest || '—'}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600"><span className="block max-w-[115px] truncate" title={c.userName}>{c.userName || '—'}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-500">{new Date(c.timestamp).toLocaleString('en-IN')}</td>
                  <td className="whitespace-nowrap px-1 py-3"><div className="flex items-center gap-1">
                    <button type="button" onClick={() => { setEditingCallId(c.id); setCallForm({ ...createCallForm(), customerId: c.customerId || '', shopName: c.shopName || '', mobileNumber: c.mobileNumber || '', city: c.city || '', state: c.state || '', purpose: c.purpose || '', outcome: normalizeCallOutcome(c.outcome), notes: c.notes || '', productInterestRows: splitInterestRows(c.productInterest), nextFollowUpDate: c.nextFollowUpDate || '' }); setShowCallModal(true); }} aria-label="Edit call" className="rounded-lg p-1.5 text-blue-700 hover:bg-blue-50"><Pencil className="h-4 w-4" /></button>
                    <details className="relative">
                      <summary className="cursor-pointer list-none rounded-lg border border-slate-300 px-1 py-1.5 text-xs font-bold text-slate-700">+ Add</summary>
                      <div className="absolute right-0 z-20 mt-1 grid min-w-36 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                        <button type="button" onClick={() => { setCallForm({...createCallForm(),customerId:c.customerId||'',shopName:c.shopName||'',mobileNumber:c.mobileNumber||''});setEditingCallId(null);setShowCallModal(true); }} className="rounded px-3 py-2 text-left hover:bg-slate-100">Log call</button>
                        <button type="button" onClick={() => { setVisitForm({...createVisitForm(),customerId:c.customerId||'',shopName:c.shopName||'',contactPerson:c.contactPerson||'',mobileNumber:c.mobileNumber||''});setEditingVisitId(null);setShowVisitModal(true); }} className="rounded px-3 py-2 text-left hover:bg-slate-100">Log visit</button>
                        <button type="button" onClick={() => { setFollowupForm({customerId:c.customerId||'',shopName:c.shopName||'',title:'Follow-up',dueDate:indianDateKey(),type:'call',description:''});setShowFollowupModal(true); }} className="rounded px-3 py-2 text-left hover:bg-slate-100">Schedule follow-up</button>
                        <button type="button" onClick={() => { setFollowupForm({customerId:c.customerId||'',shopName:c.shopName||'',title:'Instruction',dueDate:indianDateKey(),type:'instruction',description:''});setShowFollowupModal(true); }} className="rounded px-3 py-2 text-left hover:bg-slate-100">Add instruction</button>
                      </div>
                    </details>
                    <button type="button" onClick={() => setTimelineSelection({ kind: 'call', row: c })} className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50">Timeline ({calls.filter(row=>activityPartyKey(row)===activityPartyKey(c)).length + visits.filter(row=>activityPartyKey(row)===activityPartyKey(c)).length + followups.filter(row=>activityPartyKey(row)===activityPartyKey(c)).length})</button>
                    <button type="button" onClick={() => void deleteActivity('calls', c.id)} aria-label="Delete call" className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                  </div></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Shop Visit Register */}
      {activeSubTab === 'visits' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-sm font-black text-slate-900">Shop Visit Register</h3>
            <button onClick={() => setShowVisitModal(true)} className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white"><Plus className="h-3.5 w-3.5" /> Log Visit</button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[1680px] table-fixed border-collapse text-left text-xs">
              <colgroup>
                <col className="w-[175px]" />
                <col className="w-[135px]" />
                <col className="w-[135px]" />
                <col className="w-[180px]" />
                <col className="w-[140px]" />
                <col className="w-[150px]" />
                <col className="w-[220px]" />
                <col className="w-[130px]" />
                <col className="w-[180px]" />
                <col className="w-[210px]" />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-slate-700">
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Shop Name</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Contact Person</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Mobile Number</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Area / City / State</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Purpose</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Response</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Notes / Instructions</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Sales Rep</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Date &amp; Time</th>
                  <th className="whitespace-nowrap px-3 py-3 font-bold">Photo / Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visits.length === 0 ? <tr><td colSpan={10} className="px-4 py-6 text-center text-slate-400">No shop visits recorded.</td></tr> : visits.filter((v, index, rows) => rows.findIndex(row => activityPartyKey(row) === activityPartyKey(v)) === index).map(v => <tr key={v.id} className="h-14 hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-3 font-bold text-slate-900"><span className="block max-w-[175px] truncate" title={v.shopName}>{v.shopName}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600"><span className="block max-w-[135px] truncate" title={v.contactPerson || '—'}>{v.contactPerson || '—'}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600">{v.mobileNumber || '—'}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600"><span className="block max-w-[155px] truncate" title={[v.area, v.city, v.state].filter(Boolean).join(', ')}>{[v.area, v.city, v.state].filter(Boolean).join(', ') || '—'}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 font-semibold text-violet-700"><span className="block max-w-[125px] truncate" title={v.purpose}>{v.purpose}</span></td>
                  <td className="whitespace-nowrap px-3 py-3"><div className="flex max-w-[145px] flex-col items-start gap-1"><span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">{v.response || '—'}</span>{v.interestStatus && <span className="text-[10px] text-slate-600">{v.interestStatus} · {v.orderStatus || 'Order unknown'}</span>}{v.nextVisitRequired === 'Yes' && <span className="text-[10px] font-bold text-amber-700">Next visit needed</span>}</div></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600"><span className="block max-w-[205px] truncate" title={[v.productInterest && `Products: ${v.productInterest}`, v.notes].filter(Boolean).join(' · ') || '—'}>{[v.productInterest, v.notes].filter(Boolean).join(' · ') || '—'}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600"><span className="block max-w-[115px] truncate" title={v.userName || '—'}>{v.userName || '—'}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-500">{new Date(v.timestamp).toLocaleString('en-IN')}</td>
                  <td className="whitespace-nowrap px-1 py-3"><div className="flex items-center gap-1">
                    <button type="button" onClick={() => setTimelineSelection({ kind: 'visit', row: v })} className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50">Timeline ({calls.filter(row=>activityPartyKey(row)===activityPartyKey(v)).length + visits.filter(row=>activityPartyKey(row)===activityPartyKey(v)).length + followups.filter(row=>activityPartyKey(row)===activityPartyKey(v)).length})</button>
                    <button type="button" onClick={() => void deleteActivity('visits', v.id)} aria-label="Delete shop visit" className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                    
                    <button type="button" onClick={() => { setEditingVisitId(v.id); setVisitForm({ ...createVisitForm(), customerId: v.customerId || '', shopName: v.shopName || '', contactPerson: v.contactPerson || '', mobileNumber: v.mobileNumber || '', city: v.city || '', state: v.state || '', area: v.area || '', purpose: v.purpose || '', response: v.response || 'Positive', interestStatus: v.interestStatus || 'Interested', orderStatus: v.orderStatus || (v.response === 'Order Placed' ? 'Placed' : 'Not Placed'), nextVisitRequired: v.nextVisitRequired || 'No', conversationQuality: v.conversationQuality || 'Good', notes: v.notes || '', photoUrl: v.photoUrl || '', productInterestRows: splitInterestRows(v.productInterest), followUpDate: v.followUpDate || '', gpsLocation: v.gpsLocation || null }); setCameraError(''); setShowVisitModal(true); }} aria-label="Edit shop visit" className="rounded-lg p-1.5 text-blue-700 hover:bg-blue-50"><Pencil className="h-4 w-4" /></button>
                    <details className="relative">
                      <summary className="cursor-pointer list-none rounded-lg border border-slate-300 px-1 py-1.5 text-xs font-bold text-slate-700">+ Add</summary>
                      <div className="absolute right-0 z-20 mt-1 grid min-w-36 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                        <button type="button" onClick={() => { setCallForm({...createCallForm(),customerId:v.customerId||'',shopName:v.shopName||'',mobileNumber:v.mobileNumber||''});setEditingCallId(null);setShowCallModal(true); }} className="rounded px-3 py-2 text-left hover:bg-slate-100">Log call</button>
                        <button type="button" onClick={() => { setVisitForm({...createVisitForm(),customerId:v.customerId||'',shopName:v.shopName||'',contactPerson:v.contactPerson||'',mobileNumber:v.mobileNumber||''});setEditingVisitId(null);setShowVisitModal(true); }} className="rounded px-3 py-2 text-left hover:bg-slate-100">Log visit</button>
                        <button type="button" onClick={() => { setFollowupForm({customerId:v.customerId||'',shopName:v.shopName||'',title:'Follow-up',dueDate:indianDateKey(),type:'visit',description:''});setShowFollowupModal(true); }} className="rounded px-3 py-2 text-left hover:bg-slate-100">Schedule follow-up</button>
                        <button type="button" onClick={() => { setFollowupForm({customerId:v.customerId||'',shopName:v.shopName||'',title:'Instruction',dueDate:indianDateKey(),type:'instruction',description:''});setShowFollowupModal(true); }} className="rounded px-3 py-2 text-left hover:bg-slate-100">Add instruction</button>
                      </div>
                    </details>
                  </div></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 5: Follow-up Center */}
      {activeSubTab === 'followups' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900">Follow-up Center</h3>
            <button onClick={() => setShowFollowupModal(true)} className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white"><Calendar className="h-3.5 w-3.5" /> Schedule Follow-up</button>
          </div>
          <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filter follow-ups by due date">
            {(['all', 'overdue', 'today', 'upcoming'] as const).map(view => <button key={view} type="button" onClick={() => setFollowupView(view)} aria-pressed={followupView === view} className={`rounded-lg px-3 py-1.5 text-xs font-bold border ${followupView === view ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'}`}>{view.charAt(0).toUpperCase() + view.slice(1)} ({followups.filter(f => matchesFollowupView(f, view, localToday)).length})</button>)}
          </div>
          <div className="space-y-3">
            {filteredFollowups.length === 0 ? <div className="p-6 text-center text-slate-400">No follow-ups in this category.</div> : filteredFollowups.map(f => <div key={f.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="col-span-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2">
                <div className="col-start-1 row-start-1 flex min-w-0 flex-wrap items-center gap-2">
                  <span className="truncate font-bold text-slate-900">{f.shopName}</span>
                  <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">{f.type}</span>
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${isClosedFollowup(f.status) ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{f.status}</span>
                </div>
                <div className="col-span-2 row-start-2 mt-1 truncate text-xs text-slate-600">{f.title}{f.description ? ` — ${f.description}` : ''}</div>
                <div className="col-start-2 row-start-1 text-right text-[11px] font-semibold text-slate-500">Due {f.dueDate}</div>
              </div>
              {!isClosedFollowup(f.status) && <div className="col-span-2 flex flex-wrap items-center gap-2"><input type="date" aria-label={`Reschedule ${f.shopName}`} value={rescheduleDates[f.id] || ''} onChange={e => setRescheduleDates(prev => ({ ...prev, [f.id]: e.target.value }))} className="rounded border border-slate-300 p-2 text-xs" /><button type="button" onClick={() => void handleReschedule(f.id)} className="rounded bg-blue-100 px-3 py-2 text-xs font-bold text-blue-900">Reschedule</button></div>}
              {f.history?.length > 0 && <details className="text-xs text-slate-500"><summary>Change history ({f.history.length})</summary>{f.history.map((entry: any, index: number) => <div key={index}>{entry.previousDueDate} → {entry.dueDate} · {entry.status} · {entry.actorName || entry.actorId} · {entry.timestamp}</div>)}</details>}
              {!isClosedFollowup(f.status) && <button onClick={() => void handleCompleteFollowup(f.id)} className="col-span-2 inline-flex w-fit items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500">
                <Check className="h-4 w-4" /> Complete
              </button>}
            </div>)}
          </div>
        </div>
      )}

      {/* Sub-tab 7: Analytics & Targets */}
      {activeSubTab === 'analytics' && (
        <div className="space-y-4">
          <section data-theme-surface-level="2" className="space-y-4 rounded-2xl border border-[var(--theme-surface-border-2)] bg-[var(--theme-surface-2)] p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div><h3 className="text-base font-black text-[var(--theme-surface-heading-2)]">Monthly Sales Performance</h3><p className="text-xs text-[var(--theme-surface-muted-2)]">Targets and achievements for {analyticsMonth} · order achievement counts completed orders only.</p></div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--theme-surface-body-2)]">
                  <span>Month (IST)</span>
                  <MonthSelect
                    value={analyticsMonth}
                    options={reportMonthOptions(availableCrmMonths).map(month => ({ value: month, label: formatReportMonth(month) }))}
                    onChange={month => { setAnalyticsMonth(month); setSelectedCallOutcome(null); }}
                    label="Report month"
                  />
                </div>
                {currentUser?.role !== 'SALES_REPRESENTATIVE' && <label className="text-xs font-bold text-[var(--theme-surface-body-2)]">Representative<select aria-label="Report representative" value={reportRepId} onChange={e => setReportRepId(e.target.value)} className="ml-2 max-w-56 rounded-lg border border-[var(--theme-input-border)] bg-[var(--theme-input)] px-2 py-2 text-[var(--theme-input-text)]"><option value="all">All assigned representatives</option>{analytics?.targets?.map((rep: any)=><option key={rep.id} value={rep.id}>{rep.name}</option>)}</select></label>}
                {(isSalesHead || ['MAIN_ADMIN','ADMIN'].includes(currentUser?.role)) && <><button type="button" disabled={reportBusy} onClick={()=>void downloadReport('pdf')} className="rounded-lg bg-[var(--theme-button)] px-3 py-2 text-xs font-bold text-[var(--theme-button-text)] disabled:opacity-60">{reportBusy?'Preparing…':'Download PDF'}</button><button type="button" disabled={reportBusy} onClick={()=>void downloadReport('xlsx')} className="rounded-lg bg-[var(--theme-button-success)] px-3 py-2 text-xs font-bold text-[var(--theme-button-success-text)] disabled:opacity-60">Download Excel</button></>}
              </div>
            </div>
            {currentUser?.role === 'SALES_REPRESENTATIVE' && <div className="rounded-lg border border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-3)] px-3 py-2 text-xs text-[var(--theme-surface-muted-3)]">Your monthly progress is private to your account. Report exports are available to Sales Head and Admin.</div>}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {(analytics?.targets || []).filter((rep: any)=>reportRepId==='all'||rep.id===reportRepId).map((rep: any)=><article key={rep.id} data-theme-surface-level="3" className="space-y-3 rounded-xl border border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-3)] p-3">
                <div className="flex items-center justify-between gap-2"><div><h4 className="text-sm font-black text-[var(--theme-surface-heading-3)]">{rep.name}</h4><span className="text-[10px] text-[var(--theme-surface-muted-3)]">{formatReportMonth(analyticsMonth)}</span></div>{(isSalesHead || ['MAIN_ADMIN','ADMIN'].includes(currentUser?.role)) && <button type="button" onClick={()=>void handleUpdateTarget(rep.id,rep.targets)} className="rounded-lg bg-[var(--theme-button-secondary)] px-2.5 py-1.5 text-[10px] font-bold text-[var(--theme-button-secondary-text)]">Save targets</button>}</div>
                <div className="space-y-2">{([['calls','Calling'],['visits','Shop Visit'],['inquiries','Inquiry'],['orders','Completed Order'],['revenue','Monthly Revenue']] as const).filter(([key])=>Number(rep.targets?.[key]||0)>0).map(([key,label])=>{const target=Number(rep.targets?.[key]||0);const achieved=Number(rep.achieved?.[key]||0);const pct=target>0?Math.round(achieved*100/target):achieved>0?100:0;return <div key={key}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-[11px]"><span className="font-semibold text-[var(--theme-surface-body-3)]">{label}</span><span className="font-bold tabular-nums text-[var(--theme-surface-heading-3)]">{key==='revenue'?`₹${achieved.toLocaleString('en-IN')} / ₹${target.toLocaleString('en-IN')}`:`${achieved.toLocaleString('en-IN')} / ${target.toLocaleString('en-IN')}`} <span className="text-[var(--theme-surface-muted-3)]">· {pct}%</span></span></div>
                  {(isSalesHead || ['MAIN_ADMIN','ADMIN'].includes(currentUser?.role))?<input aria-label={`${rep.name} ${label} monthly target`} type="number" min="0" value={targetDrafts[`${rep.id}:${key}`]??target} onChange={e=>setTargetDrafts(prev=>({...prev,[`${rep.id}:${key}`]:e.target.value}))} className="mb-1 w-full rounded border border-[var(--theme-input-border)] bg-[var(--theme-input)] px-2 py-1 text-xs text-[var(--theme-input-text)]"/>:null}
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--theme-surface-4)]"><div className="h-full rounded-full bg-[var(--theme-link)] transition-all" style={{width:`${Math.max(0,Math.min(100,pct))}%`}}/></div>
                </div>})}</div>
              </article>)}
            </div>
            {(() => { const selectedTargets=(analytics?.targets||[]).filter((r:any)=>reportRepId==='all'||r.id===reportRepId); const showCalls=selectedTargets.some((r:any)=>Number(r.targets?.calls||0)>0); const showVisits=selectedTargets.some((r:any)=>Number(r.targets?.visits||0)>0); if(!showCalls&&!showVisits)return null; return <div data-theme-surface-level="3" className="flex h-80 min-w-0 flex-col rounded-xl border border-[var(--theme-surface-border-3)] bg-[var(--theme-surface-3)] p-3">
              <h4 className="mb-2 shrink-0 text-xs font-black text-[var(--theme-surface-heading-3)]">Target vs Achievement by Representative</h4>
              <div className="min-h-0 flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={selectedTargets.map((r:any)=>({name:r.name,callsTarget:Number(r.targets?.calls||0)>0?Number(r.targets.calls):undefined,callsAchieved:Number(r.targets?.calls||0)>0?Number(r.achieved?.calls||0):undefined,visitsTarget:Number(r.targets?.visits||0)>0?Number(r.targets.visits):undefined,visitsAchieved:Number(r.targets?.visits||0)>0?Number(r.achieved?.visits||0):undefined}))} margin={{top:12,right:12,left:8,bottom:8}} barCategoryGap="24%">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-surface-border-3)"/>
                    <XAxis dataKey="name" interval={0} height={42} tick={{fontSize:10,fill:'var(--theme-surface-muted-3)'}}/>
                    <YAxis allowDecimals={false} domain={[0,'dataMax']} tick={{fontSize:10,fill:'var(--theme-surface-muted-3)'}} width={32}/>
                    <Tooltip cursor={false} contentStyle={{background:'var(--theme-surface-2)',borderColor:'var(--theme-surface-border-2)',color:'var(--theme-surface-text-2)',zIndex:20}}/>
                    <Legend verticalAlign="bottom" height={30} wrapperStyle={{fontSize:10,color:'var(--theme-surface-text-3)'}}/>
                    {showCalls&&<><Bar dataKey="callsTarget" name="Call target" fill="var(--theme-link)" maxBarSize={24}/><Bar dataKey="callsAchieved" name="Calls" fill="var(--theme-button-success)" maxBarSize={24}/></>}
                    {showVisits&&<><Bar dataKey="visitsTarget" name="Visit target" fill="var(--theme-accent)" maxBarSize={24}/><Bar dataKey="visitsAchieved" name="Visits" fill="var(--theme-button-info)" maxBarSize={24}/></>}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>; })()}
          </section>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
              <div className="text-xs font-semibold text-slate-500">Total Calls</div>
              <div className="mt-2 text-2xl font-black text-blue-700">{analytics?.totalCalls ?? calls.length}</div>
            </div>
            <button type="button" aria-pressed={selectedCallOutcome === 'CONNECTED'} onClick={() => setSelectedCallOutcome(prev => prev === 'CONNECTED' ? null : 'CONNECTED')} className={`rounded-2xl border p-4 text-left shadow-sm transition sm:p-5 ${selectedCallOutcome === 'CONNECTED' ? 'border-emerald-700 bg-emerald-50 ring-2 ring-emerald-600' : 'border-slate-200 bg-white hover:border-emerald-400'}`}>
              <div className="text-xs font-semibold text-slate-500">Connected Calls</div>
              <div className="mt-2 text-2xl font-black text-emerald-700">{analytics?.connectedCalls ?? calls.filter(call => isConnectedCallOutcome(call.outcome)).length}</div>
            </button>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
              <div className="text-xs font-semibold text-slate-500">Shop Visits</div>
              <div className="mt-2 text-2xl font-black text-violet-700">{analytics?.totalVisits ?? visits.length}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
              <div className="text-xs font-semibold text-slate-500">Productive Visits</div>
              <div className="mt-2 text-2xl font-black text-indigo-700">{analytics?.productiveVisits ?? 0}</div>
            </div>
          </div>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="text-sm font-black text-slate-900">Call Outcomes</h3>
              {selectedCallOutcome && <button type="button" onClick={() => setSelectedCallOutcome(null)} className="text-xs font-bold text-blue-700 underline">Clear selection</button>}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CALL_OUTCOME_OPTIONS.map((outcome, index) => {
                const count = calls.filter(call => normalizeCallOutcome(call.outcome) === outcome).length;
                const selected = selectedCallOutcome === outcome;
                const colors = ['text-emerald-700', 'text-rose-700', 'text-blue-700', 'text-slate-700', 'text-amber-700', 'text-orange-700', 'text-violet-700', 'text-slate-700'];
                return <button key={outcome} type="button" aria-pressed={selected} onClick={() => setSelectedCallOutcome(prev => prev === outcome ? null : outcome)} className={`rounded-xl border p-3 text-left transition ${selected ? 'border-blue-700 bg-blue-50 ring-2 ring-blue-600' : 'border-slate-200 bg-slate-50 hover:bg-slate-100'}`}>
                  <span className="block text-[11px] font-semibold text-slate-600">{outcome}</span>
                  <span className={`mt-1 block text-xl font-black ${colors[index]}`}>{count}</span>
                </button>;
              })}
            </div>
            {selectedCallOutcome && <div className="mt-4 border-t border-slate-200 pt-4">
              <h4 className="mb-2 text-sm font-bold text-slate-900">{selectedCallOutcome === 'CONNECTED' ? 'Connected Calls' : selectedCallOutcome} · {selectedCallOutcome === 'CONNECTED' ? calls.filter(call => isConnectedCallOutcome(call.outcome)).length : calls.filter(call => normalizeCallOutcome(call.outcome) === selectedCallOutcome).length}</h4>
              <div className="space-y-2">
                {calls.filter(call => selectedCallOutcome === 'CONNECTED' ? isConnectedCallOutcome(call.outcome) : normalizeCallOutcome(call.outcome) === selectedCallOutcome).length === 0
                  ? <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">No calls match this outcome.</p>
                  : calls.filter(call => selectedCallOutcome === 'CONNECTED' ? isConnectedCallOutcome(call.outcome) : normalizeCallOutcome(call.outcome) === selectedCallOutcome).map(call => <article key={call.id} className="grid grid-cols-1 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-slate-900">{call.shopName || 'Unnamed shop'} <span className="ml-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">{normalizeCallOutcome(call.outcome)}</span></div>
                      <div className="mt-1 text-xs text-slate-600">{[call.mobileNumber, [call.city, call.state].filter(Boolean).join(', '), call.purpose, call.productInterest].filter(Boolean).join(' · ') || 'No additional call details'}</div>
                      {call.notes && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">{call.notes}</p>}
                    </div>
                    <time className="text-xs text-slate-500 sm:text-right">{call.timestamp ? new Date(call.timestamp).toLocaleString('en-IN') : 'Date not recorded'}</time>
                  </article>)}
              </div>
            </div>}
          </section>
        </div>
      )}

      {/* Modals for Log Call, Shop Visit, Prospect, Opportunity, Followup */}
      {showCallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-black text-slate-900">{editingCallId ? 'Edit Call' : 'Log New Call'}</h3>
            <form onSubmit={handleCreateCall} className="mt-4 space-y-4">
              <label className="block text-xs font-bold">Next follow-up date (optional)<input type="date" value={callForm.nextFollowUpDate} onChange={e => setCallForm({ ...callForm, nextFollowUpDate: e.target.value })} className="mt-1 w-full rounded border border-slate-300 p-2" /></label>
              <label className="block text-xs font-bold">Link Customer (optional)<select value={callForm.customerId} onChange={e => { const id = e.target.value; const customer = customer360.find(entry => entry.customer.id === id)?.customer; const contact = crmContacts.find(entry => entry.id === id); const linked = customer || contact; setCallForm({ ...callForm, customerId: id, ...(linked ? { shopName: linked.shopName || linked.fullName || '', mobileNumber: linked.mobileNumber || linked.mobile || '', city: linked.city || '', state: linked.state || '' } : {}) }); }} className="mt-1 w-full rounded border border-slate-300 p-2"><option value="">New / unlinked contact</option><optgroup label="Existing customers">{customer360.map(entry => <option key={entry.customer.id} value={entry.customer.id}>{entry.customer.shopName || entry.customer.fullName}</option>)}</optgroup><optgroup label="Saved CRM contacts">{crmContacts.map(contact => <option key={contact.id} value={contact.id}>{contact.shopName}{contact.mobileNumber ? ` · ${contact.mobileNumber}` : ''}</option>)}</optgroup></select></label>
              <div><label className="text-xs font-bold text-slate-700">Shop / Customer Name *</label><input required value={callForm.shopName} onChange={e => setCallForm({ ...callForm, shopName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="Enter shop or customer name" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Mobile Number</label><input type="tel" inputMode="numeric" autoComplete="tel" value={callForm.mobileNumber} onChange={e => setCallForm({ ...callForm, mobileNumber: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="Mobile number" /></div>
                <div><label className="text-xs font-bold text-slate-700">Purpose *</label><select required value={callForm.purpose} onChange={e => setCallForm({ ...callForm, purpose: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>New Inquiry</option><option>Follow-up</option><option>Payment Reminder</option><option>Order Related</option><option>Inquiry Related</option><option>Complaint</option><option>General</option></select></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <IndiaStateCityFields state={callForm.state} city={callForm.city} onStateChange={state => setCallForm({ ...callForm, state, city: '' })} onCityChange={city => setCallForm({ ...callForm, city })} stateInputClassName="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" cityInputClassName="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" labelClassName="text-xs font-bold text-slate-700" stateRequired={false} cityRequired={false} />
              </div>
              <div><label className="text-xs font-bold text-slate-700">Outcome</label><select value={callForm.outcome} onChange={e => setCallForm({ ...callForm, outcome: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">{CALL_OUTCOME_OPTIONS.map(outcome => <option key={outcome} value={outcome}>{outcome}</option>)}</select></div>
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700">Product Interest</div>
                {callForm.productInterestRows.map((product, index) => <div key={index} className="flex items-start gap-2"><textarea rows={2} value={product} onChange={e => setCallForm({ ...callForm, productInterestRows: callForm.productInterestRows.map((row, rowIndex) => rowIndex === index ? e.target.value : row) })} className="min-h-14 w-full resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder={index === 0 ? 'Add product(s) the customer is interested in' : 'Additional product interest'} aria-label={`Product interest ${index + 1}`} />{callForm.productInterestRows.length > 1 && <button type="button" onClick={() => setCallForm({ ...callForm, productInterestRows: callForm.productInterestRows.filter((_, rowIndex) => rowIndex !== index) })} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600" aria-label={`Remove product interest ${index + 1}`}>Remove</button>}</div>)}
                <button type="button" onClick={() => setCallForm({ ...callForm, productInterestRows: [...callForm.productInterestRows, ''] })} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800">+ Add product</button>
              </div>
              <div><label className="text-xs font-bold text-slate-700">Notes</label><textarea rows={3} value={callForm.notes} onChange={e => setCallForm({ ...callForm, notes: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCallModal(false)} data-theme-button="danger" className="rounded-xl border border-rose-700 bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700">Cancel</button>
                <button type="submit" className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white">{editingCallId ? 'Save Changes' : 'Save Call'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showVisitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-black text-slate-900">Log Shop Visit</h3>
            <form onSubmit={handleCreateVisit} className="mt-4 space-y-4">
              <label className="block text-xs font-bold">Next follow-up date (optional)<input type="date" value={visitForm.followUpDate} onChange={e => setVisitForm({ ...visitForm, followUpDate: e.target.value })} className="mt-1 w-full rounded border border-slate-300 p-2" /></label>
              <label className="block text-xs font-bold">Link Customer (optional)<select value={visitForm.customerId} onChange={e => { const id = e.target.value; const customer = customer360.find(entry => entry.customer.id === id)?.customer; const contact = crmContacts.find(entry => entry.id === id); const linked = customer || contact; setVisitForm({ ...visitForm, customerId: id, ...(linked ? { shopName: linked.shopName || linked.fullName || '', mobileNumber: linked.mobileNumber || linked.mobile || '', contactPerson: linked.contactPerson || '', city: linked.city || '', state: linked.state || '', area: linked.area || '' } : {}) }); }} className="mt-1 w-full rounded border border-slate-300 p-2"><option value="">New / unlinked contact</option><optgroup label="Existing customers">{customer360.map(entry => <option key={entry.customer.id} value={entry.customer.id}>{entry.customer.shopName || entry.customer.fullName}</option>)}</optgroup><optgroup label="Saved CRM contacts">{crmContacts.map(contact => <option key={contact.id} value={contact.id}>{contact.shopName}{contact.mobileNumber ? ` · ${contact.mobileNumber}` : ''}</option>)}</optgroup></select></label>
              <div><label className="text-xs font-bold text-slate-700">Shop Name *</label><input required value={visitForm.shopName} onChange={e => setVisitForm({ ...visitForm, shopName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="Enter shop name" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Contact Person</label><input value={visitForm.contactPerson} onChange={e => setVisitForm({ ...visitForm, contactPerson: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-bold text-slate-700">Mobile Number</label><input type="tel" inputMode="numeric" autoComplete="tel" value={visitForm.mobileNumber} onChange={e => setVisitForm({ ...visitForm, mobileNumber: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="Mobile number" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <IndiaStateCityFields state={visitForm.state} city={visitForm.city} onStateChange={state => setVisitForm({ ...visitForm, state, city: '' })} onCityChange={city => setVisitForm({ ...visitForm, city })} stateInputClassName="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" cityInputClassName="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" labelClassName="text-xs font-bold text-slate-700" stateRequired={false} cityRequired={false} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Area / Location *</label><input required value={visitForm.area} onChange={e => setVisitForm({ ...visitForm, area: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />{visitForm.nearbyLocation && <p className="mt-1 text-[11px] text-slate-600">Nearby: {visitForm.nearbyLocation} <span className="text-slate-400">(OpenStreetMap)</span></p>}</div>
                <div><label className="text-xs font-bold text-slate-700">Purpose</label><select value={visitForm.purpose} onChange={e => setVisitForm({ ...visitForm, purpose: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>Shop Visit</option><option>New Inquiry</option><option>Follow-up</option><option>Payment Reminder</option><option>Order Related</option><option>General</option></select></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Response</label><select value={visitForm.response} onChange={e => setVisitForm({ ...visitForm, response: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>Positive</option><option>Neutral</option><option>Negative</option><option>Order Placed</option><option>Sample Given</option></select></div>
                <div><label className="text-xs font-bold text-slate-700">Interest</label><select value={visitForm.interestStatus} onChange={e => setVisitForm({ ...visitForm, interestStatus: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>Interested</option><option>Not Interested</option></select></div>
                <div><label className="text-xs font-bold text-slate-700">Order Status</label><select value={visitForm.orderStatus} onChange={e => setVisitForm({ ...visitForm, orderStatus: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>Not Placed</option><option>Placed</option></select></div>
                <div><label className="text-xs font-bold text-slate-700">Next Visit</label><select value={visitForm.nextVisitRequired} onChange={e => setVisitForm({ ...visitForm, nextVisitRequired: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>No</option><option>Yes</option></select></div>
                <div className="col-span-2"><label className="text-xs font-bold text-slate-700">Conversation Quality</label><select value={visitForm.conversationQuality} onChange={e => setVisitForm({ ...visitForm, conversationQuality: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"><option>Good</option><option>Average</option><option>Difficult</option></select></div>
              </div>
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700">Product Interest</div>
                {visitForm.productInterestRows.map((product, index) => <div key={index} className="flex items-start gap-2"><textarea rows={2} value={product} onChange={e => setVisitForm({ ...visitForm, productInterestRows: visitForm.productInterestRows.map((row, rowIndex) => rowIndex === index ? e.target.value : row) })} className="min-h-14 w-full resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder={index === 0 ? 'Add products discussed or requested' : 'Additional product interest'} aria-label={`Product interest ${index + 1}`} />{visitForm.productInterestRows.length > 1 && <button type="button" onClick={() => setVisitForm({ ...visitForm, productInterestRows: visitForm.productInterestRows.filter((_, rowIndex) => rowIndex !== index) })} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600" aria-label={`Remove product interest ${index + 1}`}>Remove</button>}</div>)}
                <button type="button" onClick={() => setVisitForm({ ...visitForm, productInterestRows: [...visitForm.productInterestRows, ''] })} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800">+ Add product</button>
              </div>
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-bold text-slate-700">Live shop photo with GPS stamp *</div>
                <p className="text-[11px] text-slate-500">Use the live camera. Gallery uploads are not available. Current location, capture time, optional nearby place name, and a static map preview are embedded in one JPEG.</p>
                {visitCameraOpen && <PhotoCaptureDialog title="Visit selfie" onCancel={closeVisitCamera} busy={photoProcessing}>
                  <div className={photoFrameArea}>
                    <div className={portraitPhotoFrame}>
                      {capturedPreviewUrl
                        ? <img src={capturedPreviewUrl} alt="Captured visit selfie" className="h-full w-full object-contain" />
                        : <video ref={cameraVideoRef} autoPlay playsInline muted className="h-full w-full object-cover"
                            style={{ transform: 'scale(' + visitZoom + ')' }} />}
                    </div>
                  </div>
                  <footer className="shrink-0 text-center">
                    {photoProcessing ? <p role="status">Adding the location stamp and map…</p> : !capturedPreviewUrl && !cameraError ? <>
                      {!cameraReady && <p role="status" className="text-xs">Waiting for camera and location…</p>}
                      <div className="flex items-center justify-center gap-3">
                        <button type="button" disabled={!cameraReady} onClick={captureVisitPhoto}
                          className="rounded-lg bg-amber-500 px-4 py-2 font-bold text-slate-950 disabled:opacity-50">Capture</button>
                        <PhotoZoomButtons zoom={visitZoom} setZoom={setVisitZoom} />
                      </div>
                    </> : null}
                    {cameraError && <p role="alert" className="text-sm text-red-300">{cameraError}</p>}
                  </footer>
                </PhotoCaptureDialog>}
                {visitForm.photoUrl && <img src={visitForm.photoUrl} alt="Visit selfie with location stamp"
                  className="max-h-48 w-full rounded-lg object-contain" />}
                {!visitForm.photoUrl && <button type="button" onClick={() => void startVisitCamera()}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950"><Camera className="h-4 w-4" /> Attach Selfie</button>}
                {(visitForm.gpsLocation || visitForm.photoUrl || capturedPreviewUrl) && <div className="flex items-center justify-between gap-3 pt-1">
                  {visitForm.gpsLocation ? <a className="inline-flex text-xs font-semibold text-blue-700 underline" href={visitForm.gpsLocation.mapUrl} target="_blank" rel="noreferrer">Open Google Maps</a> : <span />}
                  {(visitForm.photoUrl || capturedPreviewUrl) && <button type="button" onClick={() => { setVisitForm(prev => ({ ...prev, photoUrl: '', gpsLocation: null, nearbyLocation: '' })); setCapturedPreviewUrl(''); setPhotoProcessing(false); setCameraError(''); }} className="ml-auto rounded-lg border border-violet-300 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-800 shadow-sm">Retake live photo</button>}
                </div>}
                {!visitCameraOpen && cameraError && <p role="alert" className="text-xs font-semibold text-rose-700">{cameraError}</p>}
              </div>
              <div><label className="text-xs font-bold text-slate-700">Notes / Discussion</label><textarea rows={3} value={visitForm.notes} onChange={e => setVisitForm({ ...visitForm, notes: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => { closeVisitCamera(); setShowVisitModal(false); setEditingVisitId(null); }} data-theme-button="danger" className="rounded-xl border border-rose-700 bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700">Cancel</button>
                <button type="submit" disabled={photoProcessing} className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white disabled:cursor-wait disabled:opacity-60">{photoProcessing ? 'Optimizing photo…' : editingVisitId ? 'Save Changes' : 'Save Visit'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showFollowupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-black text-slate-900">Schedule Follow-up</h3>
            <form onSubmit={handleCreateFollowup} className="mt-4 space-y-4">
              <label className="block text-xs font-bold">Link Customer (optional)<select value={followupForm.customerId} onChange={e => { const id = e.target.value; const customer = customer360.find(entry => entry.customer.id === id)?.customer; const contact = crmContacts.find(entry => entry.id === id); const linked = customer || contact; setFollowupForm({ ...followupForm, customerId: id, ...(linked ? { shopName: linked.shopName || linked.fullName || '' } : {}) }); }} className="mt-1 w-full rounded border border-slate-300 p-2"><option value="">Unlinked activity</option><optgroup label="Existing customers">{customer360.map(entry => <option key={entry.customer.id} value={entry.customer.id}>{entry.customer.shopName || entry.customer.fullName}</option>)}</optgroup><optgroup label="Saved CRM contacts">{crmContacts.map(contact => <option key={contact.id} value={contact.id}>{contact.shopName}{contact.mobileNumber ? ` · ${contact.mobileNumber}` : ''}</option>)}</optgroup></select></label>
              <div><label className="text-xs font-bold text-slate-700">Shop Name *</label><input required value={followupForm.shopName} onChange={e => setFollowupForm({ ...followupForm, shopName: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-bold text-slate-700">Title / Purpose *</label><input required value={followupForm.title} onChange={e => setFollowupForm({ ...followupForm, title: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
                <div><label className="text-xs font-bold text-slate-700">Due Date *</label><input type="date" required value={followupForm.dueDate} onChange={e => setFollowupForm({ ...followupForm, dueDate: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              </div>
              <div><label className="text-xs font-bold text-slate-700">Description</label><textarea rows={3} value={followupForm.description} onChange={e => setFollowupForm({ ...followupForm, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" /></div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowFollowupModal(false)} data-theme-button="danger" className="rounded-xl border border-rose-700 bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700">Cancel</button>
                <button type="submit" className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white">Schedule</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
