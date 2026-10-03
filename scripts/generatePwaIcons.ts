import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

// Build the HOC Light brand logo SVG markup
function getHocLogoSvg(width: number, height: number, isMaskable = false): string {
  // Original HOC logo viewBox is 0 0 460 260
  // In a square canvas of (width, height), we center and scale it
  // If maskable, safe zone is inner 80% circle, so we scale it down slightly more
  const scale = isMaskable 
    ? (width * 0.72) / 460
    : (width * 0.86) / 460;
  
  const logoW = 460 * scale;
  const logoH = 260 * scale;
  const offsetX = (width - logoW) / 2;
  const offsetY = (height - logoH) / 2;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <!-- Background Gradient: Crisp white with subtle soft border for maximum icon clarity on any mobile theme -->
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

    <!-- Subtle icon drop shadow -->
    <filter id="icon_shadow" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#0F172A" flood-opacity="0.12" />
    </filter>
  </defs>

  <!-- Background Base -->
  <rect width="${width}" height="${height}" fill="url(#bg_grad)" />
  ${!isMaskable ? `<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="${Math.round(width * 0.18)}" fill="none" stroke="#E2E8F0" stroke-width="1.5" />` : ''}

  <!-- Brand Logo Container -->
  <g transform="translate(${offsetX.toFixed(2)}, ${offsetY.toFixed(2)}) scale(${scale.toFixed(4)})" filter="url(#icon_shadow)">
    <!-- LETTER H -->
    <g>
      <path
        d="M 22 25 L 75 25 L 75 92 L 115 92 L 115 25 L 168 25 L 168 185 L 115 185 L 115 132 L 75 132 L 75 185 L 22 185 Z"
        fill="url(#hoc_h_grad)"
        stroke="#001155"
        stroke-width="3.5"
        stroke-linejoin="round"
      />
    </g>

    <!-- LETTER O -->
    <g>
      <path
        d="M 215 25 C 160 25 118 68 118 118 C 118 168 160 210 215 210 C 270 210 312 168 312 118 C 312 68 270 25 215 25 Z M 215 72 C 242 72 263 93 263 118 C 263 143 242 164 215 164 C 188 164 167 143 167 118 C 167 93 188 72 215 72 Z"
        fill="url(#hoc_o_grad)"
        opacity="0.96"
      />
    </g>

    <!-- LETTER C -->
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
      <path
        d="M 364 56 C 338 45 310 47 292 60 C 270 76 257 104 260 130 C 263 156 283 182 310 185 C 330 187 352 176 368 160"
        fill="none"
        stroke="#00E5FF"
        stroke-width="2"
        stroke-linecap="round"
        opacity="0.8"
      />
    </g>

    <!-- RED FINS -->
    <g>
      <rect x="372" y="94" width="60" height="48" fill="url(#hoc_red_grad)" rx="2" />
      <rect x="390" y="88" width="5.5" height="60" fill="#FFFFFF" />
      <rect x="408" y="88" width="5.5" height="60" fill="#FFFFFF" />
      <rect x="424" y="98" width="16" height="8" fill="#B30000" rx="1" />
      <rect x="424" y="114" width="16" height="8" fill="#B30000" rx="1" />
      <rect x="424" y="130" width="16" height="8" fill="#B30000" rx="1" />
    </g>

    <!-- REGISTERED TRADEMARK -->
    <g transform="translate(412, 18)">
      <circle cx="15" cy="15" r="13" stroke="#000000" stroke-width="2.5" fill="none" />
      <text
        x="15"
        y="20.5"
        text-anchor="middle"
        font-size="15"
        font-weight="bold"
        font-family="Arial, sans-serif"
        fill="#000000"
      >
        R
      </text>
    </g>

    <!-- OVERLAY TEXT light -->
    <g transform="translate(195, 120)">
      <text
        x="60"
        y="90"
        font-size="96"
        font-style="italic"
        font-weight="900"
        font-family="'Georgia', 'Times New Roman', serif"
        fill="#000000"
        stroke="#FFFFFF"
        stroke-width="12"
        stroke-linejoin="round"
        text-anchor="middle"
        letter-spacing="-1px"
      >
        light
      </text>
      <text
        x="60"
        y="90"
        font-size="96"
        font-style="italic"
        font-weight="900"
        font-family="'Georgia', 'Times New Roman', serif"
        fill="#111111"
        text-anchor="middle"
        letter-spacing="-1px"
      >
        light
      </text>
    </g>
  </g>
</svg>`;
}

async function generateAllIcons() {
  const publicDir = path.join(process.cwd(), 'public');
  const iconsDir = path.join(publicDir, 'icons');

  if (!fs.existsSync(iconsDir)) {
    fs.mkdirSync(iconsDir, { recursive: true });
  }

  // 1. Generate SVG strings
  const svg512Standard = getHocLogoSvg(512, 512, false);
  const svg512Maskable = getHocLogoSvg(512, 512, true);
  const svg192Standard = getHocLogoSvg(192, 192, false);

  // Write SVGs for reference
  fs.writeFileSync(path.join(iconsDir, 'icon-512.svg'), svg512Standard);
  fs.writeFileSync(path.join(iconsDir, 'icon-maskable.svg'), svg512Maskable);
  fs.writeFileSync(path.join(iconsDir, 'icon-192.svg'), svg192Standard);

  console.log('Generating PNG icons via Sharp with official HOC Light logo...');

  // 2. Generate 512x512 standard PNG
  await sharp(Buffer.from(svg512Standard))
    .resize(512, 512)
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(iconsDir, 'icon-512.png'));

  // 3. Generate 512x512 maskable PNG (with 20% safe zone padding)
  await sharp(Buffer.from(svg512Maskable))
    .resize(512, 512)
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(iconsDir, 'icon-maskable.png'));

  // 4. Generate 192x192 standard PNG
  await sharp(Buffer.from(svg192Standard))
    .resize(192, 192)
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(iconsDir, 'icon-192.png'));

  // 5. Generate Apple Touch Icon 180x180 PNG
  const appleTouchSvg = getHocLogoSvg(180, 180, false);
  await sharp(Buffer.from(appleTouchSvg))
    .resize(180, 180)
    .png({ quality: 100 })
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));
  // Also copy to /public/icons/apple-touch-icon.png
  fs.copyFileSync(
    path.join(publicDir, 'apple-touch-icon.png'),
    path.join(iconsDir, 'apple-touch-icon.png')
  );

  // 6. Generate Favicon 32x32 & 16x16
  const favSvg32 = getHocLogoSvg(32, 32, false);
  await sharp(Buffer.from(favSvg32))
    .resize(32, 32)
    .png({ quality: 100 })
    .toFile(path.join(publicDir, 'favicon-32x32.png'));

  const favSvg16 = getHocLogoSvg(16, 16, false);
  await sharp(Buffer.from(favSvg16))
    .resize(16, 16)
    .png({ quality: 100 })
    .toFile(path.join(publicDir, 'favicon-16x16.png'));

  console.log('All HOC Light PWA icons successfully generated!');
}

generateAllIcons().catch((err) => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
