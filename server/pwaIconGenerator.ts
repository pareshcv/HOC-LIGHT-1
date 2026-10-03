import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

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
      <stop offset="0%" stop-color="#00A3FF" />
      <stop offset="35%" stop-color="#0066FF" />
      <stop offset="100%" stop-color="#001F8F" />
    </linearGradient>

    <!-- O gradient -->
    <linearGradient id="hoc_o_grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFA500" />
      <stop offset="25%" stop-color="#FF007F" />
      <stop offset="80%" stop-color="#E60067" />
      <stop offset="100%" stop-color="#C40055" />
    </linearGradient>

    <!-- C outer gradient -->
    <linearGradient id="hoc_c_grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#001F7A" />
      <stop offset="50%" stop-color="#0044CC" />
      <stop offset="100%" stop-color="#0077FF" />
    </linearGradient>

    <!-- Red Fins gradient -->
    <linearGradient id="hoc_red_grad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#CC0000" />
      <stop offset="50%" stop-color="#FF1111" />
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
    <!-- Letter H -->
    <g>
      <path
        d="M 22 25 L 75 25 L 75 92 L 115 92 L 115 25 L 168 25 L 168 185 L 115 185 L 115 132 L 75 132 L 75 185 L 22 185 Z"
        fill="url(#hoc_h_grad)"
        stroke="#001155"
        stroke-width="3.5"
        stroke-linejoin="round"
      />
    </g>

    <!-- Letter O (Vibrant Pink Donut) -->
    <g>
      <path
        d="M 215 25 C 160 25 118 68 118 118 C 118 168 160 210 215 210 C 270 210 312 168 312 118 C 312 68 270 25 215 25 Z M 215 72 C 242 72 263 93 263 118 C 263 143 242 164 215 164 C 188 164 167 143 167 118 C 167 93 188 72 215 72 Z"
        fill="url(#hoc_o_grad)"
        opacity="0.96"
      />
    </g>

    <!-- Letter C (Deep Blue with Glowing Yellow Arc) -->
    <g>
      <path
        d="M 378 40 C 345 25 315 25 285 38 C 248 56 226 95 230 135 C 235 178 272 210 315 212 C 352 214 382 195 402 172 L 366 142 C 354 158 338 168 318 166 C 294 164 274 145 272 122 C 270 98 284 78 308 72 C 326 67 344 72 355 82 Z"
        fill="url(#hoc_c_grad)"
        stroke="#001A66"
        stroke-width="3"
      />
      <path
        d="M 364 56 C 338 45 310 47 292 60 C 270 76 257 104 260 130 C 263 156 283 182 310 185 C 330 187 352 176 368 160"
        fill="none"
        stroke="#FFDF00"
        stroke-width="6"
        stroke-linecap="round"
        opacity="0.95"
      />
    </g>

    <!-- Red Heat Sink / Cooling Fins -->
    <g>
      <rect x="372" y="94" width="60" height="48" fill="url(#hoc_red_grad)" rx="2" />
      <rect x="390" y="88" width="5.5" height="60" fill="#FFFFFF" />
      <rect x="408" y="88" width="5.5" height="60" fill="#FFFFFF" />
      <rect x="424" y="98" width="16" height="8" fill="#B30000" rx="1" />
      <rect x="424" y="114" width="16" height="8" fill="#B30000" rx="1" />
      <rect x="424" y="130" width="16" height="8" fill="#B30000" rx="1" />
    </g>

    <!-- Registered Trademark (R) -->
    <g transform="translate(412, 18)">
      <circle cx="15" cy="15" r="13" stroke="#000000" stroke-width="2.5" fill="none" />
      <text x="15" y="20.5" text-anchor="middle" font-size="15" font-weight="bold" font-family="Arial, sans-serif" fill="#000000">R</text>
    </g>

    <!-- Overlay Text "light" -->
    <g filter="url(#hoc_text_shadow)" transform="translate(195, 120)">
      <text x="60" y="90" font-size="96" font-style="italic" font-weight="900" font-family="'Georgia', serif" fill="#000000" stroke="#FFFFFF" stroke-width="10" stroke-linejoin="round" text-anchor="middle">light</text>
      <text x="60" y="90" font-size="96" font-style="italic" font-weight="900" font-family="'Georgia', serif" fill="#111111" text-anchor="middle">light</text>
    </g>
  </g>
</svg>
`;

const DATA_DIR = path.join(process.cwd(), 'data');
const CUSTOM_ICON_SOURCE_FILE = path.join(DATA_DIR, 'pwa_custom_icon.png');

export function hasCustomIconSource(): boolean {
  return fs.existsSync(CUSTOM_ICON_SOURCE_FILE);
}

export function saveCustomIconSource(buffer: Buffer): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(CUSTOM_ICON_SOURCE_FILE, buffer);
}

export function deleteCustomIconSource(): void {
  if (fs.existsSync(CUSTOM_ICON_SOURCE_FILE)) {
    try {
      fs.unlinkSync(CUSTOM_ICON_SOURCE_FILE);
    } catch (e) {
      console.warn('Failed to delete custom icon source:', e);
    }
  }
}

export interface GenerateIconOptions {
  sourceBuffer?: Buffer;
  sourceSvg?: string;
  bgColor?: string;
  resetToDefault?: boolean;
}

export async function generatePwaIcons(options: GenerateIconOptions = {}): Promise<{
  icon192Path: string;
  icon512Path: string;
  maskablePath: string;
  appleTouchPath: string;
  faviconPath: string;
  isCustom: boolean;
}> {
  let isCustom = false;
  let inputBuffer: Buffer;

  if (options.resetToDefault) {
    deleteCustomIconSource();
    inputBuffer = Buffer.from(options.sourceSvg || OFFICIAL_HOC_SVG);
    isCustom = false;
  } else if (options.sourceBuffer && options.sourceBuffer.length > 0) {
    saveCustomIconSource(options.sourceBuffer);
    inputBuffer = options.sourceBuffer;
    isCustom = true;
  } else if (hasCustomIconSource()) {
    inputBuffer = fs.readFileSync(CUSTOM_ICON_SOURCE_FILE);
    isCustom = true;
  } else {
    // Check if database has uploaded hocLogoUrl
    let dbBuffer: Buffer | null = null;
    try {
      const dbPath = path.join(process.cwd(), 'data', 'hoc_database.json');
      if (fs.existsSync(dbPath)) {
        const dbData = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
        const hocLogo = dbData?.settings?.hocLogoUrl;
        if (hocLogo) {
          if (hocLogo.startsWith('data:image/')) {
            const b64 = hocLogo.replace(/^data:image\/\w+;base64,/, '');
            dbBuffer = Buffer.from(b64, 'base64');
            saveCustomIconSource(dbBuffer);
          } else if (hocLogo.startsWith('/uploads/')) {
            const localFile = path.join(process.cwd(), 'data', hocLogo);
            if (fs.existsSync(localFile)) {
              dbBuffer = fs.readFileSync(localFile);
              saveCustomIconSource(dbBuffer);
            }
          }
        }
      }
    } catch (e) {
      console.warn('Failed reading hocLogoUrl from db:', e);
    }

    if (dbBuffer) {
      inputBuffer = dbBuffer;
      isCustom = true;
    } else if (options.sourceSvg) {
      inputBuffer = Buffer.from(options.sourceSvg);
      isCustom = false;
    } else {
      inputBuffer = Buffer.from(OFFICIAL_HOC_SVG);
      isCustom = false;
    }
  }

  const bgColor = options.bgColor || '#FFFFFF';

  // Define target directories: always public/, and also dist/ if it exists (for production runs)
  const targetDirs = [path.join(process.cwd(), 'public')];
  const distDir = path.join(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    targetDirs.push(distDir);
  }

  // Pre-generate image buffers in memory once using sharp for blazing speed and consistency
  // 1. 512x512 Master App Icon
  const buffer512 = await sharp(inputBuffer)
    .resize(512, 512, {
      fit: 'contain',
      background: bgColor
    })
    .png({ quality: 95 })
    .toBuffer();

  // 2. 192x192 Standard Mobile Icon
  const buffer192 = await sharp(inputBuffer)
    .resize(192, 192, {
      fit: 'contain',
      background: bgColor
    })
    .png({ quality: 95 })
    .toBuffer();

  // 3. 512x512 Maskable Icon with 20% safe zone padding for Android adaptive icons
  const innerSize = Math.round(512 * 0.72); // 368px
  const innerBuffer = await sharp(inputBuffer)
    .resize(innerSize, innerSize, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    })
    .png()
    .toBuffer();

  const bufferMaskable = await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: bgColor
    }
  })
    .composite([
      {
        input: innerBuffer,
        top: Math.round((512 - innerSize) / 2),
        left: Math.round((512 - innerSize) / 2)
      }
    ])
    .png({ quality: 95 })
    .toBuffer();

  // 4. Apple Touch Icon 180x180
  const bufferAppleTouch = await sharp(inputBuffer)
    .resize(180, 180, {
      fit: 'contain',
      background: bgColor
    })
    .png({ quality: 95 })
    .toBuffer();

  // 5. Favicon 32x32 and 16x16
  const bufferFavicon32 = await sharp(inputBuffer)
    .resize(32, 32, {
      fit: 'contain',
      background: bgColor
    })
    .png()
    .toBuffer();

  const bufferFavicon16 = await sharp(inputBuffer)
    .resize(16, 16, {
      fit: 'contain',
      background: bgColor
    })
    .png()
    .toBuffer();

  // Write all icons to all target directories (both public and dist)
  for (const dir of targetDirs) {
    const iconsSubDir = path.join(dir, 'icons');
    if (!fs.existsSync(iconsSubDir)) {
      fs.mkdirSync(iconsSubDir, { recursive: true });
    }

    fs.writeFileSync(path.join(iconsSubDir, 'icon-512.png'), buffer512);
    fs.writeFileSync(path.join(iconsSubDir, 'icon-192.png'), buffer192);
    fs.writeFileSync(path.join(iconsSubDir, 'icon-maskable.png'), bufferMaskable);
    fs.writeFileSync(path.join(iconsSubDir, 'apple-touch-icon.png'), bufferAppleTouch);
    fs.writeFileSync(path.join(dir, 'apple-touch-icon.png'), bufferAppleTouch);
    fs.writeFileSync(path.join(dir, 'favicon-32x32.png'), bufferFavicon32);
    fs.writeFileSync(path.join(dir, 'favicon-16x16.png'), bufferFavicon16);
  }

  const primaryPublic = path.join(process.cwd(), 'public');
  return {
    icon192Path: path.join(primaryPublic, 'icons', 'icon-192.png'),
    icon512Path: path.join(primaryPublic, 'icons', 'icon-512.png'),
    maskablePath: path.join(primaryPublic, 'icons', 'icon-maskable.png'),
    appleTouchPath: path.join(primaryPublic, 'apple-touch-icon.png'),
    faviconPath: path.join(primaryPublic, 'favicon-32x32.png'),
    isCustom
  };
}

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
