'use strict';

const fsp = require('fs/promises');
const path = require('path');
const zlib = require('zlib');

/* --------------------------- local file import --------------------------- */
const LOCAL_TEXT_EXTENSIONS = new Set([
  '.md', '.markdown', '.mdx', '.txt', '.text', '.html', '.htm', '.json', '.csv', '.tsv',
  '.xml', '.yml', '.yaml', '.log', '.ini', '.toml', '.js', '.mjs', '.cjs', '.ts', '.tsx',
  '.jsx', '.css', '.scss', '.less', '.vue', '.svelte', '.py', '.java', '.kt', '.c', '.h',
  '.cpp', '.hpp', '.cs', '.go', '.rs', '.rb', '.php', '.sql', '.sh', '.bat', '.ps1',
]);
const LOCAL_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp']);
const LOCAL_DOC_EXTENSIONS = new Set(['.docx']);
const LOCAL_IMAGE_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
};
const LOCAL_SKIP_DIRS = new Set([
  '.git', '.svn', '.hg', 'node_modules', 'dist', 'build', 'out', 'target', 'vendor',
  '.next', '.nuxt', '.cache', '.idea', '.vscode', 'coverage', '__pycache__', '.venv', 'venv',
]);
const LOCAL_SENSITIVE_NAMES = /^(\.env(\..*)?|\.npmrc|\.pypirc|id_rsa|id_ed25519|credentials(\.json)?)$/i;
const LOCAL_SENSITIVE_EXTS = new Set(['.pem', '.key', '.p12', '.pfx', '.keystore', '.jks']);
const LOCAL_LIMITS = {
  maxFiles: 120,
  maxDepth: 6,
  maxTextBytes: 1024 * 1024,
  maxDocBytes: 15 * 1024 * 1024,
  maxImageBytes: 6 * 1024 * 1024,
  maxPreviewBytes: 1_500_000,
  maxTotalChars: 800_000,
  maxTotalReadBytes: 24 * 1024 * 1024,
  maxSkippedListed: 30,
};

function classifyLocalFile(name) {
  const ext = path.extname(name).toLowerCase();
  if (LOCAL_TEXT_EXTENSIONS.has(ext)) return { kind: 'text', ext };
  if (LOCAL_IMAGE_EXTENSIONS.has(ext)) return { kind: 'image', ext };
  if (LOCAL_DOC_EXTENSIONS.has(ext)) return { kind: 'document', ext };
  return null;
}

function decodeXmlEntities(value) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, code) => {
    if (code[0] === '#') {
      const point = code[1].toLowerCase() === 'x'
        ? Number.parseInt(code.slice(2), 16)
        : Number.parseInt(code.slice(1), 10);
      return Number.isFinite(point) ? String.fromCodePoint(point) : match;
    }
    return named[code.toLowerCase()] ?? match;
  });
}

/** Read a single entry from a ZIP container (enough for .docx, no extra dependency). */
function readZipEntry(buffer, entryName) {
  let eocd = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let offset = buffer.length - 22; offset >= minOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      eocd = offset;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = buffer.readUInt16LE(eocd + 10);
  const directoryOffset = buffer.readUInt32LE(eocd + 16);
  let cursor = directoryOffset;
  for (let index = 0; index < count && cursor + 46 <= buffer.length; index += 1) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.toString('utf8', cursor + 46, cursor + 46 + nameLength);
    if (name === entryName) {
      if (buffer.readUInt32LE(localOffset) !== 0x04034b50) return null;
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const data = buffer.subarray(dataStart, dataStart + compressedSize);
      if (method === 0) return data;
      if (method === 8) return zlib.inflateRawSync(data);
      return null;
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

function extractDocxText(buffer) {
  const xmlBuffer = readZipEntry(buffer, 'word/document.xml');
  if (!xmlBuffer) throw new Error('无法解析该 DOCX 文档');
  let text = xmlBuffer.toString('utf8');
  text = text
    .replace(/<w:tab\b[^>]*\/>/g, '\t')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeXmlEntities(text).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function readTextPreview(filePath, size, maxBytes) {
  const length = Math.min(size, maxBytes);
  const handle = await fsp.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(length);
    let offset = 0;
    while (offset < length) {
      const { bytesRead } = await handle.read(buffer, offset, length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    const text = buffer.subarray(0, offset).toString('utf8').replace(/^\uFEFF/, '');
    if (text.includes('\u0000')) return null;
    let replacement = 0;
    for (let index = 0; index < text.length; index += 1) {
      if (text.charCodeAt(index) === 0xfffd) replacement += 1;
    }
    if (text.length > 80 && replacement / text.length > 0.04) return null;
    return { text, truncated: size > maxBytes };
  } finally {
    await handle.close();
  }
}

async function scanLocalPaths(inputPaths) {
  if (!Array.isArray(inputPaths) || !inputPaths.length) {
    return { files: [], skipped: [], skippedCount: 0, limitReached: false };
  }
  const skipped = [];
  let skippedCount = 0;
  let limitReached = false;

  const addSkipped = (name, reason) => {
    skippedCount += 1;
    if (skipped.length < LOCAL_LIMITS.maxSkippedListed) skipped.push({ name, reason });
  };

  const roots = [];
  for (const candidate of inputPaths.slice(0, 200)) {
    if (typeof candidate !== 'string' || !candidate || !path.isAbsolute(candidate)) continue;
    let stats;
    try {
      stats = await fsp.stat(candidate);
    } catch {
      addSkipped(path.basename(candidate), '无法读取');
      continue;
    }
    if (stats.isDirectory()) roots.push({ abs: candidate, isFile: false });
    else if (stats.isFile()) roots.push({ abs: candidate, isFile: true, name: path.basename(candidate) });
  }

  const candidates = [];
  const walk = async (dirAbs, relDir, depth) => {
    if (limitReached) return;
    if (depth > LOCAL_LIMITS.maxDepth) {
      addSkipped(path.basename(dirAbs), '目录层级过深，已跳过');
      return;
    }
    let entries;
    try {
      entries = await fsp.readdir(dirAbs, { withFileTypes: true });
    } catch {
      addSkipped(path.basename(dirAbs), '无法读取目录');
      return;
    }
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      if (candidates.length >= LOCAL_LIMITS.maxFiles) {
        limitReached = true;
        return;
      }
      const abs = path.join(dirAbs, entry.name);
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) {
        addSkipped(rel, '已跳过符号链接');
        continue;
      }
      if (entry.isDirectory()) {
        if (entry.name.startsWith('.') || LOCAL_SKIP_DIRS.has(entry.name.toLowerCase())) {
          addSkipped(rel, '已跳过忽略目录');
          continue;
        }
        await walk(abs, rel, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      if (LOCAL_SENSITIVE_NAMES.test(entry.name) || LOCAL_SENSITIVE_EXTS.has(path.extname(entry.name).toLowerCase())) {
        addSkipped(rel, '疑似密钥或私密配置，已跳过');
        continue;
      }
      if (entry.name.startsWith('.')) {
        addSkipped(rel, '已跳过隐藏文件');
        continue;
      }
      const classification = classifyLocalFile(entry.name);
      if (!classification) {
        addSkipped(rel, '暂不支持的文件类型');
        continue;
      }
      candidates.push({ abs, rel, name: entry.name, ...classification });
    }
  };

  for (const root of roots) {
    if (limitReached) break;
    if (root.isFile) {
      if (LOCAL_SENSITIVE_NAMES.test(root.name) || LOCAL_SENSITIVE_EXTS.has(path.extname(root.name).toLowerCase())) {
        addSkipped(root.name, '疑似密钥或私密配置，已跳过');
        continue;
      }
      const classification = classifyLocalFile(root.name);
      if (!classification) {
        addSkipped(root.name, '暂不支持的文件类型');
        continue;
      }
      if (candidates.length >= LOCAL_LIMITS.maxFiles) {
        limitReached = true;
        break;
      }
      candidates.push({ abs: root.abs, rel: root.name, name: root.name, ...classification });
    } else {
      await walk(root.abs, '', 0);
    }
  }

  const files = [];
  let totalChars = 0;
  let totalReadBytes = 0;
  for (const candidate of candidates) {
    let stats;
    try {
      stats = await fsp.stat(candidate.abs);
    } catch {
      addSkipped(candidate.rel, '无法读取');
      continue;
    }
    const base = {
      id: `local-${files.length + 1}-${candidate.rel}`,
      name: candidate.name,
      relativePath: candidate.rel,
      ext: candidate.ext,
      size: stats.size,
      modifiedAt: stats.mtimeMs,
    };

    try {
      if (candidate.kind === 'text') {
        if (totalChars >= LOCAL_LIMITS.maxTotalChars) {
          addSkipped(candidate.rel, '文本总量已达上限，已跳过');
          continue;
        }
        if (totalReadBytes + Math.min(stats.size, LOCAL_LIMITS.maxTextBytes) > LOCAL_LIMITS.maxTotalReadBytes) {
          addSkipped(candidate.rel, '单次读取总量已达上限，已跳过');
          continue;
        }
        totalReadBytes += Math.min(stats.size, LOCAL_LIMITS.maxTextBytes);
        const preview = await readTextPreview(candidate.abs, stats.size, LOCAL_LIMITS.maxTextBytes);
        if (!preview) {
          addSkipped(candidate.rel, '看起来是二进制文件或非 UTF-8 编码');
          continue;
        }
        const remaining = Math.max(0, LOCAL_LIMITS.maxTotalChars - totalChars);
        const content = preview.text.length > remaining ? preview.text.slice(0, remaining) : preview.text;
        totalChars += content.length;
        files.push({
          ...base,
          kind: 'text',
          content,
          truncated: preview.truncated || content.length < preview.text.length,
        });
      } else if (candidate.kind === 'document') {
        if (stats.size > LOCAL_LIMITS.maxDocBytes) {
          addSkipped(candidate.rel, '文档超过 15 MB，已跳过');
          continue;
        }
        const buffer = await fsp.readFile(candidate.abs);
        if (totalReadBytes + buffer.length > LOCAL_LIMITS.maxTotalReadBytes) {
          addSkipped(candidate.rel, '单次读取总量已达上限，已跳过');
          continue;
        }
        totalReadBytes += buffer.length;
        const text = extractDocxText(buffer).slice(0, LOCAL_LIMITS.maxTextBytes);
        const remaining = Math.max(0, LOCAL_LIMITS.maxTotalChars - totalChars);
        const content = text.length > remaining ? text.slice(0, remaining) : text;
        totalChars += content.length;
        files.push({ ...base, kind: 'document', content, truncated: text.length > content.length });
      } else if (candidate.kind === 'image') {
        if (stats.size > LOCAL_LIMITS.maxImageBytes) {
          addSkipped(candidate.rel, '图片超过 6 MB，未加入预览');
          continue;
        }
        const mime = LOCAL_IMAGE_MIME[candidate.ext] || 'image/*';
        let dataUrl;
        if (stats.size <= LOCAL_LIMITS.maxPreviewBytes) {
          const buffer = await fsp.readFile(candidate.abs);
          dataUrl = `data:${mime};base64,${buffer.toString('base64')}`;
        }
        files.push({ ...base, kind: 'image', dataUrl });
      }
    } catch {
      addSkipped(candidate.rel, '读取失败');
    }
  }

  return { files, skipped, skippedCount, limitReached };
}

module.exports = {
  LOCAL_LIMITS,
  classifyLocalFile,
  extractDocxText,
  readZipEntry,
  scanLocalPaths,
};
