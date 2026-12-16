import fs from 'node:fs';
import fsp from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function fetchElectronWindows(version) {
  const name = `electron-v${version}-win32-x64.zip`;
  const target = path.join(root, '.artifacts', 'downloads', name);
  const checksums = JSON.parse(await fsp.readFile(path.join(root, 'node_modules', 'electron', 'checksums.json'), 'utf8'));
  const expected = checksums[name];
  if (!expected) throw new Error(`No checksum for ${name}`);

  const exists = async () => {
    try {
      const data = await fsp.readFile(target);
      return crypto.createHash('sha256').update(data).digest('hex') === expected;
    } catch {
      return false;
    }
  };
  if (await exists()) return target;

  await fsp.mkdir(path.dirname(target), { recursive: true });
  const urls = [
    `https://npmmirror.com/mirrors/electron/${version}/${name}`,
    `https://github.com/electron/electron/releases/download/v${version}/${name}`,
  ];

  let lastError;
  for (const url of urls) {
    try {
      console.log(`Downloading Electron ${version} from ${url}`);
      await parallelDownload(url, target, 12);
      const digest = await hashFile(target);
      if (digest !== expected) throw new Error(`checksum mismatch (${digest})`);
      console.log(`Electron downloaded and verified: ${name}`);
      return target;
    } catch (error) {
      lastError = error;
      console.error(`Download failed from ${url}: ${error.message}`);
      await fsp.rm(target, { force: true });
    }
  }
  throw lastError ?? new Error('Unable to download Electron');
}

async function hashFile(file) {
  const hash = crypto.createHash('sha256');
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest('hex');
}

async function parallelDownload(url, target, connections) {
  const head = await fetch(url, { method: 'HEAD', redirect: 'follow' });
  const length = Number(head.headers.get('content-length'));
  const ranges = head.headers.get('accept-ranges') || '';
  if (!head.ok || !Number.isFinite(length) || length <= 0 || !ranges.includes('bytes')) {
    const response = await fetch(url, { redirect: 'follow' });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(target));
    return;
  }

  const partDir = `${target}.parts`;
  await fsp.rm(partDir, { recursive: true, force: true });
  await fsp.mkdir(partDir, { recursive: true });
  const chunkSize = Math.ceil(length / connections);
  let completed = 0;
  const started = Date.now();
  const timer = setInterval(() => {
    const seconds = Math.max(1, (Date.now() - started) / 1000);
    console.log(`  ${(completed / 1048576).toFixed(1)} MB / ${(length / 1048576).toFixed(1)} MB (${(completed / 1024 / seconds).toFixed(0)} KB/s)`);
  }, 5000);

  async function part(index) {
    const start = index * chunkSize;
    const end = Math.min(length - 1, start + chunkSize - 1);
    const expected = end - start + 1;
    const file = path.join(partDir, `part-${index}.bin`);
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      try {
        await fsp.rm(file, { force: true });
        const response = await fetch(url, { headers: { Range: `bytes=${start}-${end}` }, redirect: 'follow' });
        if (!response.ok || response.status !== 206 || !response.body) throw new Error(`HTTP ${response.status}`);
        await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(file));
        const size = (await fsp.stat(file)).size;
        if (size !== expected) throw new Error(`short part ${size}/${expected}`);
        completed += size;
        return;
      } catch (error) {
        if (attempt === 5) throw error;
        await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: connections }, (_, index) => part(index)));
  } finally {
    clearInterval(timer);
  }

  const output = await fsp.open(target, 'w');
  try {
    for (let index = 0; index < connections; index += 1) {
      await output.writeFile(await fsp.readFile(path.join(partDir, `part-${index}.bin`)));
    }
  } finally {
    await output.close();
  }
  await fsp.rm(partDir, { recursive: true, force: true });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const version = process.argv[2] || JSON.parse(await fsp.readFile(path.join(root, 'node_modules', 'electron', 'package.json'), 'utf8')).version;
  await fetchElectronWindows(version);
}
