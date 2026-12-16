import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { spawnSync } from 'node:child_process';

const root = path.resolve('.');
const icon = path.join(root, 'assets/icon.svg');
const foreground = path.join(root, 'assets/icon-foreground.svg');

async function png(source, size, target) {
  await fs.mkdir(path.dirname(target), { recursive: true });
  await sharp(source, { density: 384 }).resize(size, size).png().toFile(target);
}

const assetSizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
for (const size of assetSizes) {
  await png(icon, size, path.join(root, `assets/png/icon-${size}.png`));
}
await fs.copyFile(path.join(root, 'assets/png/icon-1024.png'), path.join(root, 'assets/icon.png'));

const androidLegacy = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [density, size] of Object.entries(androidLegacy)) {
  await png(icon, size, path.join(root, `android/res/mipmap-${density}/ic_launcher.png`));
}
const androidForeground = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
for (const [density, size] of Object.entries(androidForeground)) {
  await png(foreground, size, path.join(root, `android/res/drawable-${density}/ic_launcher_foreground.png`));
}
await png(icon, 432, path.join(root, 'android/res/drawable-xxxhdpi/splash_logo.png'));

const ico = spawnSync('python3', ['scripts/make-ico.py'], { cwd: root, stdio: 'inherit' });
if (ico.status !== 0) throw new Error('icon.ico generation failed');
console.log('icons generated');
