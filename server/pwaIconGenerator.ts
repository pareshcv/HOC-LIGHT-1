import fs from 'fs';
import path from 'path';

// Official SVG vector graphic of HOC Light logo with crisp colors, white background and proper safe padding
export const OFFICIAL_HOC_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <!-- Background Gradient -->
    <linearGradient id="bg_grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" />
      <stop offset="100%" stop-color="#F8FAFC" />
    </linearGradient>

    <!-- H gradient -->
    <linearGradient id="hoc_h_grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#60A5FA" />
      <stop offset="35%" stop-color="#2563EB" />
      <stop offset="100%" stop-color="#1E3A8A" />
    </linearGradient>

    <!-- O gradient -->
    <linearGradient id="hoc_o_grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#A78BFA" />
      <stop offset="25%" stop-color="#A78BFA" />
      <stop offset="80%" stop-color="#7C3AED" />
      <stop offset="100%" stop-color="#5B21B6" />
    </linearGradient>

    <!-- C outer gradient -->
    <linearGradient id="hoc_c_grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#001F7A" />
      <stop offset="50%" stop-color="#1D4ED8" />
      <stop offset="100%" stop-color="#3B82F6" />
    </linearGradient>

    <!-- Red Fins gradient -->
    <linearGradient id="hoc_red_grad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#CC0000" />
      <stop offset="50%" stop-color="#EF4444" />
      <stop offset="100%" stop-color="#990000" />
    </linearGradient>

    <!-- Subtle drop shadow -->
    <filter id="icon_shadow" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#0F172A" flood-opacity="0.12" />
    </filter>

    <!-- Text glow filter -->
    <filter id="hoc_text_shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.5" />
    </filter>
  </defs>

  <!-- Clean Canvas Background -->
  <rect width="512" height="512" fill="url(#bg_grad)" rx="100" />
  <rect width="506" height="506" x="3" y="3" fill="none" stroke="#E2E8F0" stroke-width="6" rx="98" />

  <!-- Main HOC Brand Logo Group centered in 512x512 -->
  <g transform="translate(26, 126)" filter="url(#icon_shadow)">
    <!-- Letter H with 3-D look and cutouts -->
    <path d="M 10,20 L 52,20 L 52,100 L 118,100 L 118,20 L 160,20 L 160,220 L 118,220 L 118,142 L 52,142 L 52,220 L 10,220 Z" fill="url(#hoc_h_grad)" />

    <!-- Letter O Ring with vibrant pink-orange gradient -->
    <g transform="translate(230, 120)">
      <!-- Outer Ring -->
      <circle cx="0" cy="0" r="100" fill="url(#hoc_o_grad)" />
      <!-- Inner Cutout -->
      <circle cx="0" cy="0" r="58" fill="#FFFFFF" />
      <!-- Inward Shadow border inside O -->
      <circle cx="0" cy="0" r="58" fill="none" stroke="#000000" stroke-opacity="0.08" stroke-width="3" />
    </g>

    <!-- Letter C & Red Dynamic Fins Group -->
    <g transform="translate(365, 20)">
      <!-- Main Blue C Spine -->
      <path d="M 85,0 C 38,0 0,38 0,85 L 0,115 C 0,162 38,200 85,200 L 95,200 L 95,158 L 85,158 C 61,158 42,139 42,115 L 42,85 C 42,61 61,42 85,42 L 95,42 L 95,0 Z" fill="url(#hoc_c_grad)" />

      <!-- Iconic 4 Red Horizontal Stepped Fins inside the C cavity -->
      <path d="M 46,62 L 95,62 L 95,78 L 46,78 Z" fill="url(#hoc_red_grad)" />
      <path d="M 46,88 L 95,88 L 95,104 L 46,104 Z" fill="url(#hoc_red_grad)" />
      <path d="M 46,114 L 95,114 L 95,130 L 46,130 Z" fill="url(#hoc_red_grad)" />
      <path d="M 46,140 L 95,140 L 95,156 L 46,156 Z" fill="url(#hoc_red_grad)" />
    </g>
  </g>

  <!-- Tagline: LIGHTING SOLUTIONS -->
  <g transform="translate(256, 395)" text-anchor="middle">
    <text font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="900" letter-spacing="10" fill="#0A1128" filter="url(#hoc_text_shadow)">
      HOC LIGHT
    </text>
    <text y="30" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="700" letter-spacing="6" fill="#64748B">
      B2B TRADE PORTAL
    </text>
  </g>
</svg>
`;

export interface GeneratedIconsResult {
  icon192Path: string;
  icon512Path: string;
  maskablePath: string;
  appleTouchPath: string;
  faviconPath: string;
  isCustom: boolean;
}

export interface GeneratorOptions {
  sourceBuffer?: Buffer;
  sourceSvg?: string;
  bgColor?: string;
  forceRegenerate?: boolean;
  resetToDefault?: boolean;
}

const getDbDir = () => {
  if (process.env.HOC_DATA_DIR) return path.resolve(process.env.HOC_DATA_DIR);
  if (process.env.DATA_DIR) return path.resolve(process.env.DATA_DIR);
  return path.join(process.cwd(), 'data');
};

const CUSTOM_ICON_SOURCE_PATH = path.join(getDbDir(), 'custom_icon_source.png');

export function hasCustomIconSource(): boolean {
  return fs.existsSync(CUSTOM_ICON_SOURCE_PATH);
}

export function deleteCustomIconSource(): void {
  if (fs.existsSync(CUSTOM_ICON_SOURCE_PATH)) {
    try {
      fs.unlinkSync(CUSTOM_ICON_SOURCE_PATH);
    } catch (e) {
      console.warn('Failed deleting custom icon source:', e);
    }
  }
}

export function getCustomIconSource(): Buffer | null {
  if (fs.existsSync(CUSTOM_ICON_SOURCE_PATH)) {
    try {
      return fs.readFileSync(CUSTOM_ICON_SOURCE_PATH);
    } catch (e) {
      console.warn('Failed reading custom icon source:', e);
    }
  }
  return null;
}

export function saveCustomIconSource(buffer: Buffer): void {
  const dataDir = path.dirname(CUSTOM_ICON_SOURCE_PATH);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.writeFileSync(CUSTOM_ICON_SOURCE_PATH, buffer);
}

export async function generatePwaIcons(options: GeneratorOptions = {}): Promise<GeneratedIconsResult> {
  const primaryPublic = path.join(process.cwd(), 'public');
  const iconsSubDir = path.join(primaryPublic, 'icons');
  if (!fs.existsSync(iconsSubDir)) {
    fs.mkdirSync(iconsSubDir, { recursive: true });
  }

  // If custom buffer is provided, save it
  if (options.sourceBuffer) {
    saveCustomIconSource(options.sourceBuffer);
  } else if (options.resetToDefault) {
    deleteCustomIconSource();
  }

  // Save SVG version if needed
  const svgPath = path.join(primaryPublic, 'favicon.svg');
  if (!fs.existsSync(svgPath)) {
    try {
      fs.writeFileSync(svgPath, options.sourceSvg || OFFICIAL_HOC_SVG, 'utf-8');
    } catch {
      // Ignore write error
    }
  }

  const isCustom = hasCustomIconSource();

  return {
    icon192Path: path.join(primaryPublic, 'icons', 'icon-192.png'),
    icon512Path: path.join(primaryPublic, 'icons', 'icon-512.png'),
    maskablePath: path.join(primaryPublic, 'icons', 'icon-maskable.png'),
    appleTouchPath: path.join(primaryPublic, 'apple-touch-icon.png'),
    faviconPath: path.join(primaryPublic, 'favicon-32x32.png'),
    isCustom
  };
}

export const generateAllPWAIcons = generatePwaIcons;

export function syncManifestFiles(manifestData: Record<string, any>): void {
  const jsonStr = JSON.stringify(manifestData, null, 2);
  const publicDir = path.join(process.cwd(), 'public');
  const distDir = path.join(process.cwd(), 'dist');

  try {
    fs.writeFileSync(path.join(publicDir, 'manifest.json'), jsonStr, 'utf-8');
  } catch (e) {
    console.error('Failed to sync public/manifest.json:', e);
  }

  if (fs.existsSync(distDir)) {
    try {
      fs.writeFileSync(path.join(distDir, 'manifest.json'), jsonStr, 'utf-8');
    } catch (e) {
      console.error('Failed to sync dist/manifest.json:', e);
    }
  }
}
