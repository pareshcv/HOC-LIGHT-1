// Generates clean, crisp visual SVGs for each lighting category and model
export const getProductVisualSvg = (model: string, name: string, category: string): string => {
  const isDriver = category.includes('Driver');
  const isStrip = category.includes('Strip');
  const isPower = category.includes('Power');
  const isTrack = category.includes('Track');
  const isCylinder = category.includes('Cylinder');
  const isLaser = category.includes('Laser');
  const isPanel = category.includes('Panel');

  let bodyColor = '#0f172a';
  let accentColor = '#38bdf8';
  let glowColor = '#bae6fd';

  if (isDriver) {
    return `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="100%" height="100%">
        <defs>
          <linearGradient id="pcb" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#065f46" />
            <stop offset="100%" stop-color="#047857" />
          </linearGradient>
          <filter id="glow"><feGaussianBlur stdDeviation="3" result="coloredBlur"/><feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <rect width="400" height="300" fill="#f8fafc"/>
        <rect x="70" y="45" width="260" height="210" rx="14" fill="url(#pcb)" stroke="#022c22" stroke-width="3"/>
        <rect x="90" y="70" width="70" height="70" rx="6" fill="#0ea5e9" stroke="#0369a1" stroke-width="2"/>
        <text x="125" y="110" font-family="sans-serif" font-size="11" fill="#0c4a6e" text-anchor="middle" font-weight="bold">TRANS</text>
        <rect x="180" y="70" width="40" height="85" rx="4" fill="#0284c7"/>
        <rect x="235" y="70" width="35" height="60" rx="17" fill="#1e293b"/>
        <rect x="280" y="70" width="35" height="60" rx="17" fill="#1e293b"/>
        <rect x="90" y="165" width="225" height="30" rx="4" fill="#0f172a"/>
        <circle cx="110" cy="180" r="5" fill="#22c55e" filter="url(#glow)"/>
        <circle cx="135" cy="180" r="5" fill="#38bdf8"/>
        <text x="200" y="240" font-family="sans-serif" font-size="12" fill="#ecfdf5" text-anchor="middle" font-weight="bold">${model} - DRIVER</text>
      </svg>
    `)}`;
  }

  if (isStrip) {
    return `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="100%" height="100%">
        <rect width="400" height="300" fill="#f8fafc"/>
        <circle cx="200" cy="150" r="105" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="6"/>
        <circle cx="200" cy="150" r="85" fill="#fff" stroke="#38bdf8" stroke-width="12" stroke-dasharray="8 6"/>
        <circle cx="200" cy="150" r="60" fill="#f8fafc" stroke="#38bdf8" stroke-width="10" stroke-dasharray="8 6"/>
        <circle cx="200" cy="150" r="35" fill="#e2e8f0" stroke="#94a3b8" stroke-width="3"/>
        <text x="200" y="154" font-family="sans-serif" font-size="11" fill="#0f172a" text-anchor="middle" font-weight="bold">LED STRIP</text>
      </svg>
    `)}`;
  }

  if (isPower) {
    return `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="100%" height="100%">
        <rect width="400" height="300" fill="#f8fafc"/>
        <rect x="100" y="40" width="200" height="220" rx="8" fill="#e2e8f0" stroke="#94a3b8" stroke-width="3"/>
        <line x1="120" y1="70" x2="280" y2="70" stroke="#64748b" stroke-width="4" stroke-dasharray="10 8"/>
        <line x1="120" y1="90" x2="280" y2="90" stroke="#64748b" stroke-width="4" stroke-dasharray="10 8"/>
        <line x1="120" y1="110" x2="280" y2="110" stroke="#64748b" stroke-width="4" stroke-dasharray="10 8"/>
        <line x1="120" y1="130" x2="280" y2="130" stroke="#64748b" stroke-width="4" stroke-dasharray="10 8"/>
        <rect x="110" y="195" width="180" height="50" rx="4" fill="#1e293b"/>
        <text x="200" y="225" font-family="sans-serif" font-size="12" fill="#38bdf8" text-anchor="middle" font-weight="bold">SMPS POWER SUPPLY</text>
      </svg>
    `)}`;
  }

  if (isLaser) {
    return `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="100%" height="100%">
        <rect width="400" height="300" fill="#f8fafc"/>
        <rect x="60" y="110" width="280" height="80" rx="6" fill="#1e293b" stroke="#0f172a" stroke-width="2"/>
        <circle cx="100" cy="150" r="16" fill="#0f172a" stroke="#0284c7" stroke-width="3"/>
        <circle cx="100" cy="150" r="7" fill="#7dd3fc"/>
        <circle cx="150" cy="150" r="16" fill="#0f172a" stroke="#0284c7" stroke-width="3"/>
        <circle cx="150" cy="150" r="7" fill="#7dd3fc"/>
        <circle cx="200" cy="150" r="16" fill="#0f172a" stroke="#0284c7" stroke-width="3"/>
        <circle cx="200" cy="150" r="7" fill="#7dd3fc"/>
        <circle cx="250" cy="150" r="16" fill="#0f172a" stroke="#0284c7" stroke-width="3"/>
        <circle cx="250" cy="150" r="7" fill="#7dd3fc"/>
        <circle cx="300" cy="150" r="16" fill="#0f172a" stroke="#0284c7" stroke-width="3"/>
        <circle cx="300" cy="150" r="7" fill="#7dd3fc"/>
      </svg>
    `)}`;
  }

  if (isCylinder || isTrack) {
    return `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="100%" height="100%">
        <rect width="400" height="300" fill="#f8fafc"/>
        <ellipse cx="200" cy="80" rx="60" ry="20" fill="#334155"/>
        <path d="M 140 80 L 140 210 A 60 20 0 0 0 260 210 L 260 80 Z" fill="#1e293b"/>
        <ellipse cx="200" cy="210" rx="55" ry="18" fill="#0f172a" stroke="#7dd3fc" stroke-width="4"/>
        <circle cx="200" cy="210" r="18" fill="#38bdf8"/>
      </svg>
    `)}`;
  }

  // Default Round COB / Panel downlight
  return `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="100%" height="100%">
      <defs>
        <radialGradient id="beamGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#eff6ff" />
          <stop offset="50%" stop-color="#bae6fd" stop-opacity="0.8" />
          <stop offset="100%" stop-color="#0369a1" stop-opacity="0.3" />
        </radialGradient>
      </defs>
      <rect width="400" height="300" fill="#f8fafc"/>
      <circle cx="200" cy="150" r="105" fill="#ffffff" stroke="#e2e8f0" stroke-width="6"/>
      <circle cx="200" cy="150" r="92" fill="#1e293b" stroke="#334155" stroke-width="4"/>
      <circle cx="200" cy="150" r="70" fill="#0f172a"/>
      <circle cx="200" cy="150" r="42" fill="url(#beamGrad)" stroke="#0ea5e9" stroke-width="2"/>
      <circle cx="200" cy="150" r="22" fill="#0ea5e9"/>
      <!-- clips -->
      <rect x="80" y="142" width="16" height="16" rx="3" fill="#2563eb"/>
      <rect x="304" y="142" width="16" height="16" rx="3" fill="#2563eb"/>
    </svg>
  `)}`;
};
