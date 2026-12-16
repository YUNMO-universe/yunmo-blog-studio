import { describe, expect, it } from 'vitest';
import { DEFAULT_STATIC_SETTINGS, buildNewStaticPageContent, parseHtmlPage, validateNewStaticPath } from '../src/lib/staticSite';
import { planStaticPush, staticPendingInfo, staticSummaryFromPlan } from '../src/lib/staticSync';
import type { RemoteTree, StaticPage } from '../src/types';

function tree(files: Record<string, string>): RemoteTree {
  return {
    sha: 'tree-sha',
    headSha: 'head-sha',
    truncated: false,
    entries: Object.entries(files).map(([path, sha]) => ({ path, sha, type: 'blob' as const })),
  };
}

function page(patch: Partial<StaticPage> = {}): StaticPage {
  return {
    id: patch.id ?? 'page-1',
    path: 'about.html',
    title: '关于',
    description: '关于页面',
    content: '<!doctype html><title>关于</title><h1>关于</h1>',
    updated: '2026-12-16T10:00',
    dirty: true,
    deleted: false,
    remoteSha: 'old',
    createdAt: '2026-12-16T10:00',
    localRev: 1,
    source: 'github',
    ...patch,
  };
}

describe('parseHtmlPage', () => {
  it('extracts title and description including the site title suffix', () => {
    const html = '<!doctype html><html><head><title>你好，云墨 — 云墨</title><meta name="description" content="欢迎来到云墨。"></head><body><main><h1>你好，云墨</h1></main></body></html>';
    expect(parseHtmlPage(html, 'notes/hello-yunmo.html')).toEqual({
      title: '你好，云墨',
      description: '欢迎来到云墨。',
    });
  });

  it('falls back to visible main text without script or style content', () => {
    const html = '<!doctype html><title>走丢了 — 云墨</title><script>const secret = "not page copy";</script><style>.x{display:none}</style><body><main><h1>404</h1><p>回到有光的地方。</p></main></body>';
    const parsed = parseHtmlPage(html, '404.html');
    expect(parsed.title).toBe('走丢了');
    expect(parsed.description).toContain('回到有光的地方');
    expect(parsed.description).not.toContain('secret');
    expect(parsed.description).not.toContain('display:none');
  });

  it('supports Open Graph metadata and a filename fallback', () => {
    const html = '<html><head><meta property="og:title" content="项目"><meta property="og:description" content="项目描述"></head><body></body></html>';
    const parsed = parseHtmlPage(html, 'works.html');
    expect(parsed).toEqual({ title: '项目', description: '项目描述' });
    expect(parseHtmlPage('', 'notes/fallback-name.html').title).toBe('fallback name');
  });
});

describe('planStaticPush', () => {
  it('updates an existing HTML file when the remote SHA matches', () => {
    const plan = planStaticPush([page()], tree({ 'about.html': 'old' }));
    expect(plan.conflicts).toEqual([]);
    expect(plan.entries[0]).toMatchObject({ path: 'about.html', content: expect.stringContaining('关于') });
    expect(plan.actions[0]).toMatchObject({ path: 'about.html', kind: 'update' });
    expect(plan.commitMessage).toContain('更新页面');
  });

  it('does not overwrite a remote page changed elsewhere', () => {
    const plan = planStaticPush([page()], tree({ 'about.html': 'someone-else' }));
    expect(plan.entries).toEqual([]);
    expect(plan.conflicts[0].conflict.kind).toBe('modified');
    expect(plan.conflicts[0].fetchRemoteSha).toBe('someone-else');
  });

  it('creates a new page and reports a conflict when the path is taken', () => {
    const fresh = page({ path: 'notes/new.html', remoteSha: undefined });
    const created = planStaticPush([fresh], tree({}));
    expect(created.actions[0].kind).toBe('create');
    expect(created.entries[0].content).toContain('<title>关于</title>');

    const blocked = planStaticPush([fresh], tree({ 'notes/new.html': 'existing' }));
    expect(blocked.actions).toEqual([]);
    expect(blocked.conflicts[0].conflict.kind).toBe('path-exists');
  });

  it('deletes a remote page only when it still matches the last synced SHA', () => {
    const tombstone = page({ deleted: true, dirty: true });
    const clean = planStaticPush([tombstone], tree({ 'about.html': 'old' }));
    expect(clean.actions[0].kind).toBe('delete');
    expect(clean.entries[0].sha).toBeNull();

    const changed = planStaticPush([tombstone], tree({ 'about.html': 'changed' }));
    expect(changed.actions).toEqual([]);
    expect(changed.conflicts[0].conflict.kind).toBe('delete-modified');
  });

  it('reports that a remotely deleted page disappeared', () => {
    const plan = planStaticPush([page()], tree({}));
    expect(plan.conflicts[0].conflict.kind).toBe('deleted');
    expect(plan.conflicts[0].fetchRemotePath).toBeUndefined();
  });

  it('summarizes multiple updates as one atomic commit', () => {
    const plan = planStaticPush([page(), page({ id: 'page-2', path: 'notes/a.html' })], tree({ 'about.html': 'old', 'notes/a.html': 'old' }));
    expect(plan.actions).toHaveLength(2);
    expect(plan.commitMessage).toContain('2 个个人站页面');
    expect(plan.entries).toHaveLength(2);
    expect(staticSummaryFromPlan(plan)).toMatchObject({ committed: 2, deleted: 0, conflicts: 0, nothingToDo: false });
  });

  it('describes pending static page changes', () => {
    expect(staticPendingInfo(page())?.label).toBe('待更新');
    expect(staticPendingInfo(page({ remoteSha: undefined }))?.label).toBe('新建页面');
    expect(staticPendingInfo(page({ deleted: true }))?.label).toBe('待删除');
    expect(staticPendingInfo(page({ dirty: false }))).toBeNull();
  });
});

describe('new static page locations', () => {
  const root = page({
    id: 'root',
    path: 'about.html',
    content: '<html><head><title>关于 — 云墨</title><meta name="description" content="关于"><link rel="stylesheet" href="assets/css/style.css"></head><body><header class="site-header"><nav><a aria-current="page" href="about.html">关于</a></nav></header><main><p>旧内容</p></main></body></html>',
  });
  const note = page({
    id: 'note',
    path: 'notes/hello-yunmo.html',
    content: '<html><head><title>你好 — 云墨</title><meta name="description" content="你好"><link rel="stylesheet" href="../assets/css/style.css"></head><body><header><nav><a href="../notes.html">手记</a></nav></header><main><p>旧手记</p></main></body></html>',
  });
  const settings = { ...DEFAULT_STATIC_SETTINGS };

  it('validates the chosen path and refuses duplicates', () => {
    expect(validateNewStaticPath('notes/new-note.html', [root, note])).toBeNull();
    expect(validateNewStaticPath('notes/hello-yunmo.html', [root, note])).toMatch(/已经存在/);
    expect(validateNewStaticPath('notes/../about.html', [root, note])).toMatch(/路径/);
    expect(validateNewStaticPath('notes/no-extension', [root, note])).toMatch(/html/);
  });

  it('creates a root page with the existing shell and a replaceable main', () => {
    const html = buildNewStaticPageContent({
      pages: [root, note],
      settings,
      path: 'journal/new-page.html',
      title: '新页面',
      description: '页面摘要',
      now: '2026-12-16T10:00',
    });
    expect(html).toContain('<base href="../">');
    expect(html).toContain('<title>新页面 — 云墨</title>');
    expect(html).not.toContain('aria-current');
    expect(html).not.toContain('旧内容');
    expect(html).toContain('页面摘要');
  });

  it('creates a note under the notes directory with the note shell', () => {
    const html = buildNewStaticPageContent({
      pages: [root, note],
      settings,
      path: 'notes/new-note.html',
      title: '新笔记',
      description: '手记摘要',
      now: '2026-12-16T10:00',
    });
    expect(html).toContain('<base href="./">');
    expect(html).toContain('article-page');
    expect(html).toContain('回到手记');
    expect(html).not.toContain('旧手记');
  });
});

describe('buildNewStaticPageContent with generated body', () => {
  const basePage = page({
    id: 'about',
    path: 'about.html',
    title: '关于',
    description: '关于页面',
    content: '<!doctype html><html><head><title>关于 — 云墨</title></head><body><header><nav>导航</nav></header><main id="old"><p>旧内容</p></main><footer>页脚</footer></body></html>',
  });

  it('keeps the existing header/footer and injects AI HTML into the page shell', () => {
    const html = buildNewStaticPageContent({
      pages: [basePage],
      settings: DEFAULT_STATIC_SETTINGS,
      path: 'journal/ai-note.html',
      title: 'AI 整理的一页',
      description: '页面摘要',
      now: '2026-12-16T10:00',
      bodyHtml: '<h2>小节</h2><p>生成正文</p>',
    });
    expect(html).toContain('<nav>导航</nav>');
    expect(html).toContain('<footer>页脚</footer>');
    expect(html).toContain('<h2>小节</h2><p>生成正文</p>');
    expect(html).toContain('<title>AI 整理的一页 — 云墨</title>');
    expect(html).toContain('<base href="../">');
    expect(html).not.toContain('旧内容');
  });

  it('wraps generated body in the note article structure', () => {
    const noteTemplate = page({
      id: 'note',
      path: 'notes/hello-yunmo.html',
      title: '你好',
      description: '手记',
      content: '<!doctype html><html><head><title>你好 — 云墨</title></head><body><header>站点头</header><main><p>旧手记</p></main></body></html>',
    });
    const html = buildNewStaticPageContent({
      pages: [noteTemplate],
      settings: DEFAULT_STATIC_SETTINGS,
      path: 'notes/generated.html',
      title: '生成的手记',
      description: '手记摘要',
      now: '2026-12-16T10:00',
      bodyHtml: '<p>手记正文</p>',
    });
    expect(html).toContain('article-body');
    expect(html).toContain('<p>手记正文</p>');
    expect(html).toContain('回到手记');
    expect(html).toContain('<base href="./">');
  });
});
