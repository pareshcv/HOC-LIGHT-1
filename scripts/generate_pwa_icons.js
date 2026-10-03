const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

async function buildIcons() {
  let sourceBuffer = null;
  const customPath = path.join(process.cwd(), 'data', 'pwa_custom_icon.png');
  const dbPath = path.join(process.cwd(), 'data', 'hoc_database.json');

  if (fs.existsSync(customPath)) {
    sourceBuffer = fs.readFileSync(customPath);
  } else if (fs.existsSync(dbPath)) {
    try {
      const db = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
      if (db?.settings?.hocLogoUrl?.startsWith('data:image/')) {
        const b64 = db.settings.hocLogoUrl.replace(/^data:image\/\w+;base64,/, '');
        sourceBuffer = Buffer.from(b64, 'base64');
      }
    } catch (e) {}
  }

  const targets = ['public', 'dist'];

  if (sourceBuffer) {
    const trimmed = await sharp(sourceBuffer).trim().toBuffer();

    // 1. 512x512 Master any icon
    const innerAnySize = 460;
    const innerAnyBuf = await sharp(trimmed)
      .resize(innerAnySize, innerAnySize, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .toBuffer();
    const innerAnyMeta = await sharp(innerAnyBuf).metadata();

    const icon512Buf = await sharp({
      create: { width: 512, height: 512, channels: 4, background: '#FFFFFF' }
    })
      .composite([{
        input: innerAnyBuf,
        top: Math.round((512 - innerAnyMeta.height) / 2),
        left: Math.round((512 - innerAnyMeta.width) / 2)
      }])
      .png({ quality: 100 })
      .toBuffer();

    // 2. 192x192 any icon
    const icon192Buf = await sharp(icon512Buf)
      .resize(192, 192, { fit: 'contain' })
      .png({ quality: 100 })
      .toBuffer();

    // 3. 512x512 maskable icon (within 360px safe zone)
    const innerMaskSize = 360;
    const innerMaskBuf = await sharp(trimmed)
      .resize(innerMaskSize, innerMaskSize, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .toBuffer();
    const innerMaskMeta = await sharp(innerMaskBuf).metadata();

    const iconMaskableBuf = await sharp({
      create: { width: 512, height: 512, channels: 4, background: '#FFFFFF' }
    })
      .composite([{
        input: innerMaskBuf,
        top: Math.round((512 - innerMaskMeta.height) / 2),
        left: Math.round((512 - innerMaskMeta.width) / 2)
      }])
      .png({ quality: 100 })
      .toBuffer();

    // 4. Apple Touch Icon 180x180
    const appleTouchBuf = await sharp(icon512Buf)
      .resize(180, 180, { fit: 'contain' })
      .png({ quality: 100 })
      .toBuffer();

    // 5. Favicons
    const fav32Buf = await sharp(icon512Buf).resize(32, 32, { fit: 'contain' }).png().toBuffer();
    const fav16Buf = await sharp(icon512Buf).resize(16, 16, { fit: 'contain' }).png().toBuffer();

    for (const base of targets) {
      if (!fs.existsSync(base)) continue;
      const iconsDir = path.join(base, 'icons');
      if (!fs.existsSync(iconsDir)) fs.mkdirSync(iconsDir, { recursive: true });

      fs.writeFileSync(path.join(iconsDir, 'icon-512.png'), icon512Buf);
      fs.writeFileSync(path.join(iconsDir, 'icon-192.png'), icon192Buf);
      fs.writeFileSync(path.join(iconsDir, 'icon-maskable.png'), iconMaskableBuf);
      fs.writeFileSync(path.join(iconsDir, 'apple-touch-icon.png'), appleTouchBuf);
      fs.writeFileSync(path.join(base, 'apple-touch-icon.png'), appleTouchBuf);
      fs.writeFileSync(path.join(base, 'favicon-32x32.png'), fav32Buf);
      fs.writeFileSync(path.join(base, 'favicon-16x16.png'), fav16Buf);
      fs.writeFileSync(path.join(base, 'favicon.ico'), fav32Buf);
      console.log('Built real HOC logo icons in:', base);
    }
  }
}

buildIcons().catch(err => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
