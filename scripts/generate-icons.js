import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const publicDir = path.resolve('public');
const iconsDir = path.join(publicDir, 'icons');

async function generate() {
  const svg512 = fs.readFileSync(path.join(iconsDir, 'icon-512.svg'));
  const svg192 = fs.readFileSync(path.join(iconsDir, 'icon-192.svg'));
  const svgMaskable = fs.readFileSync(path.join(iconsDir, 'icon-maskable.svg'));

  console.log('Generating PNG icons...');

  // 1. icon-512.png
  await sharp(svg512)
    .resize(512, 512)
    .png()
    .toFile(path.join(iconsDir, 'icon-512.png'));

  // 2. icon-192.png
  await sharp(svg192)
    .resize(192, 192)
    .png()
    .toFile(path.join(iconsDir, 'icon-192.png'));

  // 3. icon-maskable.png
  await sharp(svgMaskable)
    .resize(512, 512)
    .png()
    .toFile(path.join(iconsDir, 'icon-maskable.png'));

  // 4. apple-touch-icon.png (180x180) in both root and icons/
  await sharp(svg512)
    .resize(180, 180)
    .png()
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));

  await sharp(svg512)
    .resize(180, 180)
    .png()
    .toFile(path.join(iconsDir, 'apple-touch-icon.png'));

  // 5. favicon-32x32.png and favicon-16x16.png
  await sharp(svg192)
    .resize(32, 32)
    .png()
    .toFile(path.join(publicDir, 'favicon-32x32.png'));

  await sharp(svg192)
    .resize(16, 16)
    .png()
    .toFile(path.join(publicDir, 'favicon-16x16.png'));

  console.log('All PNG icons successfully generated!');
}

generate().catch(err => {
  console.error('Failed to generate PNG icons:', err);
  process.exit(1);
});
