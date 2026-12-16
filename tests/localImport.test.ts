import { afterEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { strToU8, zipSync } from 'fflate';

const require = createRequire(import.meta.url);
const { scanLocalPaths, extractDocxText } = require('../electron/localImport.cjs') as {
  scanLocalPaths: (paths: string[]) => Promise<{
    files: Array<{
      name: string;
      relativePath: string;
      kind: string;
      content?: string;
      dataUrl?: string;
      truncated?: boolean;
    }>;
    skipped: Array<{ name: string; reason: string }>;
    skippedCount: number;
    limitReached: boolean;
  }>;
  extractDocxText: (buffer: Buffer) => string;
};

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

function makeDocxXml(text: string): Buffer {
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p><w:p><w:r><w:t>第二段</w:t></w:r></w:p></w:body></w:document>`;
  return Buffer.from(zipSync({ 'word/document.xml': strToU8(xml) }));
}

describe('desktop local file scanner', () => {
  it('walks a folder, extracts text/docx/images and skips sensitive or ignored files', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'yunmo-import-'));
    tempDirs.push(root);
    await fs.mkdir(path.join(root, 'notes', 'deep'), { recursive: true });
    await fs.mkdir(path.join(root, 'node_modules', 'pkg'), { recursive: true });
    await fs.writeFile(path.join(root, 'notes', 'a.md'), '# 标题\n\n这是本地笔记。', 'utf8');
    await fs.writeFile(path.join(root, 'notes', 'deep', 'b.txt'), '深层文本', 'utf8');
    await fs.writeFile(path.join(root, '.env'), 'SECRET=1', 'utf8');
    await fs.writeFile(path.join(root, 'notes', '.hidden.md'), 'hidden', 'utf8');
    await fs.writeFile(path.join(root, 'node_modules', 'pkg', 'index.js'), 'module.exports = 1;', 'utf8');
    await fs.writeFile(path.join(root, 'slides.pdf'), 'fake pdf', 'utf8');
    await fs.writeFile(path.join(root, 'notes', 'doc.docx'), makeDocxXml('来自 Word 的段落'));
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    await fs.writeFile(path.join(root, 'cover.png'), png);

    const result = await scanLocalPaths([root]);
    const paths = result.files.map((file) => file.relativePath).sort();
    expect(paths).toEqual(['cover.png', 'notes/a.md', 'notes/deep/b.txt', 'notes/doc.docx']);

    const markdown = result.files.find((file) => file.relativePath === 'notes/a.md');
    expect(markdown?.content).toContain('这是本地笔记');
    expect(markdown?.kind).toBe('text');

    const docx = result.files.find((file) => file.relativePath === 'notes/doc.docx');
    expect(docx?.kind).toBe('document');
    expect(docx?.content).toContain('来自 Word 的段落');
    expect(docx?.content).toContain('第二段');

    const image = result.files.find((file) => file.kind === 'image');
    expect(image?.dataUrl?.startsWith('data:image/png;base64,')).toBe(true);

    expect(result.skipped.some((item) => item.name.includes('.env'))).toBe(true);
    expect(result.skipped.some((item) => item.reason.includes('忽略目录'))).toBe(true);
    expect(result.skipped.some((item) => item.name === 'notes/.hidden.md')).toBe(true);
    expect(result.skipped.some((item) => item.name === 'slides.pdf')).toBe(true);
  });

  it('returns empty result for missing or relative paths', async () => {
    const result = await scanLocalPaths(['relative.md', '/definitely/not/exist.md']);
    expect(result.files).toEqual([]);
  });

  it('extracts docx text independently', () => {
    expect(extractDocxText(makeDocxXml('独立解析'))).toBe('独立解析\n第二段');
  });
});
