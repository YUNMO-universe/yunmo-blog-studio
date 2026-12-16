import { hasDesktopBridge } from './native';

export interface LocalSourceFile {
  id: string;
  name: string;
  relativePath: string;
  ext: string;
  kind: 'text' | 'document' | 'image';
  size: number;
  modifiedAt?: number;
  content?: string;
  truncated?: boolean;
  dataUrl?: string;
}

export interface LocalSkippedItem {
  name: string;
  reason: string;
}

export interface LocalScanResult {
  files: LocalSourceFile[];
  skipped: LocalSkippedItem[];
  skippedCount: number;
  limitReached: boolean;
  canceled?: boolean;
}

const TEXT_EXTENSIONS = new Set([
  '.md', '.markdown', '.mdx', '.txt', '.text', '.html', '.htm', '.json', '.csv', '.tsv',
  '.xml', '.yml', '.yaml', '.log', '.ini', '.toml', '.js', '.mjs', '.cjs', '.ts', '.tsx',
  '.jsx', '.css', '.scss', '.less', '.vue', '.svelte', '.py', '.java', '.kt', '.c', '.h',
  '.cpp', '.hpp', '.cs', '.go', '.rs', '.rb', '.php', '.sql', '.sh', '.bat', '.ps1',
]);
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp']);
const DOCUMENT_EXTENSIONS = new Set(['.docx']);
const SKIP_DIRS = new Set([
  '.git', '.svn', '.hg', 'node_modules', 'dist', 'build', 'out', 'target', 'vendor',
  '.next', '.nuxt', '.cache', '.idea', '.vscode', 'coverage', '__pycache__', '.venv', 'venv',
]);
const SENSITIVE_NAMES = /^(\.env(\..*)?|\.npmrc|\.pypirc|id_rsa|id_ed25519|credentials(\.json)?)$/i;
const SENSITIVE_EXTS = new Set(['.pem', '.key', '.p12', '.pfx', '.keystore', '.jks']);

const LIMITS = {
  maxFiles: 120,
  maxDepth: 6,
  maxTextBytes: 1024 * 1024,
  maxImageBytes: 6 * 1024 * 1024,
  maxPreviewBytes: 1_500_000,
  maxTotalChars: 800_000,
};

function classify(name: string): LocalSourceFile['kind'] | null {
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot).toLowerCase() : '';
  if (TEXT_EXTENSIONS.has(ext)) return 'text';
  if (IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (DOCUMENT_EXTENSIONS.has(ext)) return 'document';
  return null;
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot).toLowerCase() : '';
}

function shouldSkipName(name: string): string | null {
  if (SENSITIVE_NAMES.test(name) || SENSITIVE_EXTS.has(extensionOf(name))) return '疑似密钥或私密配置，已跳过';
  if (name.startsWith('.')) return '已跳过隐藏文件';
  return null;
}

function pathShouldSkip(relativePath: string): string | null {
  const parts = relativePath.split('/').filter(Boolean);
  if (!parts.length) return '路径无效';
  for (let index = 0; index < parts.length - 1; index += 1) {
    const part = parts[index];
    if (part.startsWith('.') || SKIP_DIRS.has(part.toLowerCase())) return '已跳过忽略目录';
  }
  if (parts.length > LIMITS.maxDepth + 1) return '目录层级过深，已跳过';
  return shouldSkipName(parts[parts.length - 1]);
}

function looksBinary(text: string): boolean {
  if (text.includes('\u0000')) return true;
  if (text.length < 80) return false;
  let replacement = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (text.charCodeAt(index) === 0xfffd) replacement += 1;
  }
  return replacement / text.length > 0.04;
}

interface BrowserFileEntry {
  file: File;
  relativePath: string;
}

async function scanBrowserFiles(entries: BrowserFileEntry[]): Promise<LocalScanResult> {
  const files: LocalSourceFile[] = [];
  const skipped: LocalSkippedItem[] = [];
  let skippedCount = 0;
  let limitReached = false;
  let totalChars = 0;

  const addSkipped = (name: string, reason: string) => {
    skippedCount += 1;
    if (skipped.length < 30) skipped.push({ name, reason });
  };

  for (const entry of entries) {
    if (files.length >= LIMITS.maxFiles) {
      limitReached = true;
      break;
    }
    const { file, relativePath } = entry;
    const skipReason = pathShouldSkip(relativePath);
    if (skipReason) {
      addSkipped(relativePath, skipReason);
      continue;
    }
    const kind = classify(file.name);
    if (!kind) {
      addSkipped(relativePath, '暂不支持的文件类型');
      continue;
    }
    const ext = extensionOf(file.name);
    const base = {
      id: `local-${files.length + 1}-${relativePath}`,
      name: file.name,
      relativePath,
      ext,
      size: file.size,
      modifiedAt: file.lastModified,
    };
    try {
      if (kind === 'text') {
        if (totalChars >= LIMITS.maxTotalChars) {
          addSkipped(relativePath, '文本总量已达上限，已跳过');
          continue;
        }
        const slice = file.slice(0, LIMITS.maxTextBytes);
        const text = (await slice.text()).replace(/^\uFEFF/, '');
        if (looksBinary(text)) {
          addSkipped(relativePath, '看起来是二进制文件或非 UTF-8 编码');
          continue;
        }
        const remaining = Math.max(0, LIMITS.maxTotalChars - totalChars);
        const content = text.length > remaining ? text.slice(0, remaining) : text;
        totalChars += content.length;
        files.push({
          ...base,
          kind: 'text',
          content,
          truncated: file.size > LIMITS.maxTextBytes || content.length < text.length,
        });
      } else if (kind === 'document') {
        addSkipped(relativePath, '浏览器预览模式暂不解析 DOCX，桌面端可直接读取');
      } else {
        if (file.size > LIMITS.maxImageBytes) {
          addSkipped(relativePath, '图片超过 6 MB，未加入预览');
          continue;
        }
        let dataUrl: string | undefined;
        if (file.size <= LIMITS.maxPreviewBytes) {
          dataUrl = await new Promise<string | undefined>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
            reader.onerror = () => resolve(undefined);
            reader.readAsDataURL(file);
          });
        }
        files.push({ ...base, kind: 'image', dataUrl });
      }
    } catch {
      addSkipped(relativePath, '读取失败');
    }
  }

  return { files, skipped, skippedCount, limitReached };
}

function stripFolderRoot(relativePath: string): string {
  const parts = relativePath.split('/').filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? relativePath;
  return parts.slice(1).join('/');
}

function pickWithBrowserInput(mode: 'files' | 'folder'): Promise<BrowserFileEntry[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    if (mode === 'folder') {
      input.setAttribute('webkitdirectory', '');
      (input as HTMLInputElement & { webkitdirectory: boolean }).webkitdirectory = true;
    }
    let settled = false;
    const finish = (list: BrowserFileEntry[]) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(list);
    };
    input.addEventListener('change', () => {
      const selected = Array.from(input.files ?? []);
      finish(
        selected.map((file) => {
          const raw = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
          return {
            file,
            relativePath: mode === 'folder' ? stripFolderRoot(raw) : file.name,
          };
        }),
      );
    });
    input.addEventListener('cancel', () => finish([]));
    document.body.appendChild(input);
    input.click();
  });
}

async function collectDroppedEntries(dataTransfer: DataTransfer): Promise<BrowserFileEntry[]> {
  const items = Array.from(dataTransfer.items ?? []).filter((item) => item.kind === 'file');
  if (!items.length) {
    return Array.from(dataTransfer.files ?? []).map((file) => ({ file, relativePath: file.name }));
  }
  const result: BrowserFileEntry[] = [];
  let limitReached = false;

  const readEntries = (reader: FileSystemDirectoryReader) =>
    new Promise<FileSystemEntry[]>((resolve) => {
      reader.readEntries(
        (entries) => resolve(entries),
        () => resolve([]),
      );
    });

  const walk = async (entry: FileSystemEntry, prefix: string, depth: number) => {
    if (limitReached || result.length >= LIMITS.maxFiles) {
      limitReached = true;
      return;
    }
    if (depth > LIMITS.maxDepth) return;
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isFile) {
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name.toLowerCase())) return;
      const file = await new Promise<File | null>((resolve) => {
        (entry as FileSystemFileEntry).file(
          (value) => resolve(value),
          () => resolve(null),
        );
      });
      if (file) result.push({ file, relativePath });
      return;
    }
    if (entry.isDirectory) {
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name.toLowerCase())) return;
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      for (;;) {
        const batch = await readEntries(reader);
        if (!batch.length) break;
        for (const child of batch) {
          await walk(child, depth === 0 ? '' : relativePath, depth + 1);
          if (limitReached) return;
        }
      }
    }
  };

  for (const item of items) {
    const entry = item.webkitGetAsEntry?.();
    if (entry) {
      await walk(entry, '', 0);
    } else {
      const file = item.getAsFile();
      if (file) result.push({ file, relativePath: file.name });
    }
  }
  return result;
}

export async function scanDroppedDataTransfer(dataTransfer: DataTransfer): Promise<LocalScanResult> {
  if (hasDesktopBridge()) {
    const dropped = Array.from(dataTransfer.files ?? []);
    const paths = dropped
      .map((file) => window.yunmoDesktop!.getPathForFile(file))
      .filter((filePath): filePath is string => Boolean(filePath));
    if (paths.length) {
      const result = await window.yunmoDesktop!.readLocalPaths(paths);
      return {
        files: result.files,
        skipped: result.skipped ?? [],
        skippedCount: result.skippedCount ?? result.skipped?.length ?? 0,
        limitReached: Boolean(result.limitReached),
      };
    }
  }
  const entries = await collectDroppedEntries(dataTransfer);
  if (!entries.length) {
    return { files: [], skipped: [], skippedCount: 0, limitReached: false };
  }
  return scanBrowserFiles(entries);
}

export async function pickLocalSources(mode: 'files' | 'folder'): Promise<LocalScanResult> {
  try {
    if (hasDesktopBridge()) {
      const result = await window.yunmoDesktop!.pickLocalFiles(mode);
      return {
        files: result.files,
        skipped: result.skipped ?? [],
        skippedCount: result.skippedCount ?? result.skipped?.length ?? 0,
        limitReached: Boolean(result.limitReached),
        canceled: Boolean(result.canceled),
      };
    }
    const entries = await pickWithBrowserInput(mode);
    if (!entries.length) {
      return { files: [], skipped: [], skippedCount: 0, limitReached: false, canceled: true };
    }
    return await scanBrowserFiles(entries);
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : '读取本地文件失败，请重试。');
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function fileKindLabel(file: Pick<LocalSourceFile, 'kind' | 'ext'>): string {
  if (file.kind === 'image') return '图片';
  if (file.kind === 'document') return 'DOCX';
  return (file.ext.replace(/^\./, '') || '文本').toUpperCase();
}

export function totalSourceChars(files: LocalSourceFile[], selectedIds: Set<string>): number {
  let total = 0;
  for (const file of files) {
    if (!selectedIds.has(file.id)) continue;
    total += file.content?.length ?? 0;
  }
  return total;
}
