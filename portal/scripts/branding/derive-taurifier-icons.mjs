/**
 * Taurifier icon derivation from a raster master, using the branding
 * toolkit's own engines (src/engines.mjs: resizePngSquare with the
 * magick -> wasm -> gdi cascade, buildIcoBuffer, buildIcnsBuffer) —
 * the same builders generate.mjs uses. No hand-rolled resizing.
 *
 * The toolkit renders scenes from spec logoOps; it has no raster
 * input, so this driver handles only the prep the toolkit cannot do:
 * detect the tile in the raster (luminance bbox, 3% shadow shrink,
 * corner-radius estimate), mask the crop to the tile silhouette via
 * ImageMagick CLI, then hand every resize/assembly to the toolkit.
 *
 * Usage (from any cwd):
 *   node portal/scripts/branding/derive-taurifier-icons.mjs \
 *     --source <master.png|jpg> [--master-only]
 *
 * Outputs go to ./out beside the cwd — generation only; the repo kit
 * under .github/branding is never overwritten:
 *   out/taurifier-master-source.png, out/logo/taurifier-master-dark.png,
 *   out/logo/png/*, out/logo/*.ico, out/icons/fullbleed-master-1024.png,
 *   out/icons/{windows,macos,ios,android,linux,web}/...
 * Copy survivors into .github/branding by hand once approved.
 * Untouched: light variants, banners/socials, android adaptive
 * layers + round launchers, web maskable (glyph-scene assets).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { resizePngSquare, buildIcoBuffer, buildIcnsBuffer } from './src/engines.mjs';

const MASTER_ONLY = process.argv.includes('--master-only');
const srcIdx = process.argv.indexOf('--source');
const SOURCE = srcIdx >= 0 ? process.argv[srcIdx + 1] : null;
if (!SOURCE || SOURCE.startsWith('--')) {
  throw new Error('usage: node derive-taurifier-icons.mjs --source <master.png|jpg> [--master-only]');
}
const SRC_ABS = path.resolve(SOURCE);

const OUT_ROOT = path.join(process.cwd(), 'out');
const LOGO_DIR = path.join(OUT_ROOT, 'logo');
const PNG_DIR = path.join(LOGO_DIR, 'png');
const ICONS_DIR = path.join(OUT_ROOT, 'icons');
const MASTER_SOURCE = path.join(OUT_ROOT, 'taurifier-master-source.png');

const PNG_SIZES = [16, 24, 32, 48, 64, 128, 180, 192, 256, 512, 1024];
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];
const LINUX_SIZES = [16, 24, 32, 48, 64, 128, 256, 512];
const MACOS_ICONSET = [
  [16, 'icon_16x16.png'], [32, 'icon_16x16@2x.png'],
  [32, 'icon_32x32.png'], [64, 'icon_32x32@2x.png'],
  [128, 'icon_128x128.png'], [256, 'icon_128x128@2x.png'],
  [256, 'icon_256x256.png'], [512, 'icon_256x256@2x.png'],
  [512, 'icon_512x512.png'], [1024, 'icon_512x512@2x.png'],
];
const IOS_SLOTS = [
  ['Icon-App-20x20@1x.png', 20], ['Icon-App-20x20@2x.png', 40], ['Icon-App-20x20@3x.png', 60],
  ['Icon-App-29x29@1x.png', 29], ['Icon-App-29x29@2x.png', 58], ['Icon-App-29x29@3x.png', 87],
  ['Icon-App-40x40@1x.png', 40], ['Icon-App-40x40@2x.png', 80], ['Icon-App-40x40@3x.png', 120],
  ['Icon-App-60x60@2x.png', 120], ['Icon-App-60x60@3x.png', 180],
  ['Icon-App-1024x1024@1x.png', 1024],
];
const ANDROID_LEGACY = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

function mkdirp(p) { fs.mkdirSync(p, { recursive: true }); }
function copy(src, dst) { mkdirp(path.dirname(dst)); fs.copyFileSync(src, dst); }
function magick(args) { execFileSync('magick', args, { stdio: 'inherit' }); }

// --- Tile detection (luminance < 95 = tile; backdrop is light) ---
const dimOut = execFileSync('magick', ['identify', '-format', '%w %h', SRC_ABS], { encoding: 'utf8' });
const [sw, sh] = dimOut.trim().split(/\s+/).map(Number);
const rgba = execFileSync('magick', [SRC_ABS, '-depth', '8', 'rgba:-'], { maxBuffer: 64 * 1024 * 1024 });
const isTile = (x, y) => {
  const i = (y * sw + x) * 4;
  return 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2] < 95;
};
let minX = sw, maxX = 0, minY = sh, maxY = 0;
for (let y = 0; y < sh; y += 4) {
  for (let x = 0; x < sw; x += 4) {
    if (isTile(x, y)) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
}
const shrink = Math.max(4, Math.floor(Math.max(maxX - minX, maxY - minY) * 0.03));
minX += shrink; minY += shrink; maxX -= shrink; maxY -= shrink;
const side = Math.max(maxX - minX, maxY - minY);
const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
const cropX = Math.max(0, Math.min(sw - side, Math.floor(cx - side / 2)));
const cropY = Math.max(0, Math.min(sh - side, Math.floor(cy - side / 2)));
let tanX = cropX + side;
for (let x = cropX; x < cropX + side; x += 2) {
  if (isTile(x, cropY + 2)) { tanX = x; break; }
}
const radiusSrc = Math.max(side * 0.05, Math.min(side * 0.20, tanX - cropX));
const ei = (Math.floor(cropY + side * 0.045) * sw + Math.floor(cx)) * 4;
const edgeHex = [rgba[ei], rgba[ei + 1], rgba[ei + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
console.log(`source ${sw}x${sh} crop ${cropX},${cropY} side ${side} radius ${Math.round(radiusSrc)} edge #${edgeHex}`);

// --- Masters (magick CLI: crop + silhouette mask + composite) ---
for (const d of [PNG_DIR, path.join(ICONS_DIR, 'macos', 'icon.iconset'), path.join(ICONS_DIR, 'ios', 'AppIcon.appiconset'), path.join(ICONS_DIR, 'android', 'res'), OUT_ROOT]) mkdirp(d);
for (const density of Object.keys(ANDROID_LEGACY)) mkdirp(path.join(ICONS_DIR, 'android', 'res', `mipmap-${density}`));

const tile1024 = path.join(LOGO_DIR, 'taurifier-master-dark.png');
const full1024 = path.join(ICONS_DIR, 'fullbleed-master-1024.png');
const r1024 = Math.round((radiusSrc / side) * 1024);

function maskedCrop(size, radius, out) {
  magick([
    SRC_ABS,
    '-crop', `${side}x${side}+${cropX}+${cropY}`, '+repage',
    '-resize', `${size}x${size}`,
    '(', '-size', `${size}x${size}`, 'xc:black',
    '-fill', 'white', '-draw', `roundrectangle 0,0 ${size - 1},${size - 1} ${radius},${radius}`,
    '-alpha', 'off', ')',
    '-alpha', 'off', '-compose', 'CopyOpacity', '-composite',
    out,
  ]);
}
maskedCrop(1024, r1024, tile1024);
maskedCrop(2048, r1024 * 2, MASTER_SOURCE);
magick(['-size', '1024x1024', `xc:#${edgeHex}`, tile1024, '-composite', full1024]);
console.log('masters written (toolkit engines used below for all resizes)');

if (!MASTER_ONLY) {
  for (const s of PNG_SIZES) await resizePngSquare(tile1024, path.join(PNG_DIR, `taurifier-${s}x${s}-dark.png`), s);
  for (const [size, file] of MACOS_ICONSET) await resizePngSquare(full1024, path.join(ICONS_DIR, 'macos', 'icon.iconset', file), size);
  for (const [file, px] of IOS_SLOTS) await resizePngSquare(full1024, path.join(ICONS_DIR, 'ios', 'AppIcon.appiconset', file), px);
  const iosImages = IOS_SLOTS.map(([file]) => {
    const m = file.match(/^Icon-App-(\d+x\d+)@(\dx)\.png$/);
    return { filename: file, idiom: 'universal', platform: 'ios', size: m[1], scale: m[2] };
  });
  fs.writeFileSync(path.join(ICONS_DIR, 'ios', 'AppIcon.appiconset', 'Contents.json'), JSON.stringify({ images: iosImages, info: { author: 'xcode', version: 1 } }, null, 2) + '\n');
  for (const [density, px] of Object.entries(ANDROID_LEGACY)) await resizePngSquare(full1024, path.join(ICONS_DIR, 'android', 'res', `mipmap-${density}`, 'ic_launcher.png'), px);
  await resizePngSquare(full1024, path.join(ICONS_DIR, 'android', 'play-store-512x512.png'), 512);

  const darkPng = (size) => path.join(PNG_DIR, `taurifier-${size}x${size}-dark.png`);
  const ico = buildIcoBuffer(ICO_SIZES.map((size) => ({ size, data: fs.readFileSync(darkPng(size)) })));
  fs.writeFileSync(path.join(LOGO_DIR, 'taurifier-dark.ico'), ico);
  fs.writeFileSync(path.join(LOGO_DIR, 'favicon-dark.ico'), ico);
  fs.writeFileSync(path.join(LOGO_DIR, 'favicon.ico'), ico);
  copy(path.join(LOGO_DIR, 'favicon-dark.ico'), path.join(ICONS_DIR, 'windows', 'icon.ico'));
  copy(darkPng(256), path.join(ICONS_DIR, 'windows', 'icon.png'));
  const bySize = new Map(MACOS_ICONSET.map(([size, file]) => [size, file]));
  const icnsEntries = [16, 32, 64, 128, 256, 512, 1024].map((size) => ({ size, data: fs.readFileSync(path.join(ICONS_DIR, 'macos', 'icon.iconset', bySize.get(size))) }));
  fs.writeFileSync(path.join(ICONS_DIR, 'macos', 'icon.icns'), buildIcnsBuffer(icnsEntries));
  for (const size of LINUX_SIZES) {
    copy(darkPng(size), path.join(ICONS_DIR, 'linux', 'png', `${size}x${size}.png`));
    copy(darkPng(size), path.join(ICONS_DIR, 'linux', 'hicolor', `${size}x${size}`, 'apps', 'taurifier.png'));
  }
  copy(darkPng(16), path.join(ICONS_DIR, 'web', 'favicon-16x16.png'));
  copy(darkPng(32), path.join(ICONS_DIR, 'web', 'favicon-32x32.png'));
  copy(darkPng(180), path.join(ICONS_DIR, 'web', 'apple-touch-icon.png'));
  copy(darkPng(192), path.join(ICONS_DIR, 'web', 'android-chrome-192x192.png'));
  copy(darkPng(512), path.join(ICONS_DIR, 'web', 'android-chrome-512x512.png'));
  console.log('[ok] derived logo sizes, ICOs, windows/macos/ios/android/linux/web bundles (toolkit engines)');
}
console.log(`[ok] done — outputs in ${OUT_ROOT} (generation only; repo untouched)`);
