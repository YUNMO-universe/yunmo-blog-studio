import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const base = process.env.E2E_BASE || 'http://127.0.0.1:4173/';
const outDir = path.join(process.cwd(), 'docs', 'screenshots');
await fs.mkdir(outDir, { recursive: true });

const nowIso = '2026-12-16T09:42:00+08:00';
const demoPosts = [
  {
    id: 'demo-1',
    slug: 'local-first-blog-studio',
    title: '把博客搬进一座本地优先的工作台',
    description: '为什么我想要一个能把写作、整理和发布放在一起，却不把内容锁在云端的工作台。',
    categories: ['工具'],
    tags: ['博客', '工作台', 'Hexo'],
    status: 'published',
    date: '2026-12-14T20:30',
    updated: '2026-12-16T09:42',
    content: `> 博客不是一座需要反复装修的房子，而是一张可以随时续写的纸。

## 为什么要换一套工作台

过去，我总是在浏览器标签页、Markdown 编辑器和 GitHub 页面之间来回切换。写一篇文章，要先想起它放在哪个目录，再去确认文件名、标签和发布时间。

所以我想要一个更安静的地方：

- 打开就能写，而不是先配置一堆东西
- 草稿和已发布的内容放在同一条时间线上
- 同步是一次明确的选择，而不是后台悄悄发生的事
- 内容的唯一来源始终是 GitHub 上的 \`source\` 分支

## 本地优先意味着什么

本地优先不是「离线可用」的同义词。对我来说，它意味着：**在你决定同步之前，内容只属于你**。

这台设备上的每一次编辑器修改都会自动写入本地数据库。图片会被压缩成 WebP，再通过一次提交上传到写作分支。同步时，管理台会把所有待提交的改动合并成**一个原子提交**，然后读取远端的最新文章。

\`\`\`ts
const idea = '先写下来，再慢慢改';
const decision = '同步由你发起';
console.log({ idea, decision });
\`\`\`

## 一次同步做了什么

1. 读取当前分支的目录树，确认远端文件是否被其他人修改
2. 把新建、编辑、移动和删除合并成一棵 Git Tree
3. 创建提交并更新分支，然后拉取远端变化

如果同一篇文章在两边都有修改，它不会覆盖任何一边，而是把冲突留在「同步中心」，等我决定保留哪个版本。这种设计多了一步确认，却让我愿意继续把博客交给它管理。

## 接下来的计划

把写作提示、发布时间规划和图片管理做得更顺手，但保持一个原则：**工具应该退到文字后面**。`,
  },
  {
    id: 'demo-2',
    slug: 'markdown-writing-habits',
    title: 'Markdown 写作的十个小习惯',
    description: '一些让 Markdown 更易读、更容易维护的小习惯，以及它们为什么有效。',
    categories: ['写作'],
    tags: ['写作', 'Markdown'],
    status: 'published',
    date: '2026-12-03T09:15',
    updated: '2026-12-15T22:10',
    content: `## 从标题开始

每一篇文章只保留一个一级主题。二级标题负责分段，三级标题只用于真正需要拆开的细节。

## 让段落短一点

一段只讲一件事。中文写作里，一个段落超过五行，阅读的节奏就会开始变慢。

## 给代码和引用留出上下文

代码块之前用一句话说明它要解决什么问题，之后用一句话说明结果。引用则应该补充论点，而不是代替论点。

## 最后，读一遍再发布

发布前把文章从头读一遍，删掉那些「为了显得完整」而写下的句子。`,
  },
  {
    id: 'demo-3',
    slug: 'conflict-handling-on-sync',
    title: '从一次同步故障里学到的冲突处理',
    description: '当两个设备同时修改同一篇文章，一个管理工具应该怎么处理。',
    categories: ['工程'],
    tags: ['Git', '同步'],
    status: 'published',
    date: '2026-11-22T14:20',
    updated: '2026-12-15T18:35',
    content: `上周我在 Windows 和手机上来回修改同一篇草稿，最后得到了一个意料之外的合并结果。那次经历让我重新思考「同步」这两个字。

## 冲突不是错误

冲突只是两个版本都发生了变化。真正危险的是**在用户不知道的情况下覆盖其中一个版本**。

## 一个朴素的原则

- 先读取远端最新的目录树
- 用远端文件的 SHA 比对本地记录的上一次同步版本
- 如果对不上，就停下来，把两个版本都留给用户
- 只有在用户做出选择之后，才写出新的提交

## 结果

这套流程没有让同步变得更复杂，反而让我更敢在不通网络的时候继续写作。因为我知道，下一次同步会保护那些还没准备好的文字。`,
  },
  {
    id: 'demo-4',
    slug: 'reading-in-the-rain',
    title: '在雨声里读《禅与摩托车维修艺术》',
    description: '一篇还在修改中的读书草稿。',
    categories: ['阅读'],
    tags: ['读书'],
    status: 'draft',
    date: '2026-12-10T21:00',
    updated: '2026-12-15T16:05',
    content: `书店里只剩最后一本。封面有一点旧，纸页却很干净。

买下它的时候外面在下雨。我原本想找一本关于写作的书，最后却带回了一段关于「良质」的旅程。

---

待补充：第一次读时的笔记，以及那句让我停下来想了很久的话。`,
  },
  {
    id: 'demo-5',
    slug: 'december-notes',
    title: '十二月，写一点总结',
    description: '给这一年剩下的日子列一个小小的写作计划。',
    categories: ['随笔'],
    tags: ['写作', '总结'],
    status: 'draft',
    date: '2026-12-16T08:50',
    updated: '2026-12-16T08:50',
    content: `# 十二月

这个月想写的东西还很多：

- 把博客管理台整理成一篇完整的介绍
- 回顾今年读过的书
- 记录一次真正的离线写作实验

先写下来，剩下的交给时间。`,
  },
  {
    id: 'demo-6',
    slug: 'boundaries-of-ai-writing',
    title: 'AI 辅助写作：我的使用边界',
    description: '哪些环节可以让 AI 帮忙，哪些环节必须自己完成。',
    categories: ['AI'],
    tags: ['AI', '写作', '工作流'],
    status: 'published',
    date: '2026-10-28T10:10',
    updated: '2026-12-12T11:20',
    content: `## 可以用 AI 做的事

查资料、整理结构、检查错别字、把一段混乱的口述变成可读的草稿。

## 应该自己做的事

确定文章的论点，选择要讲的故事，以及对最后一句话负责。

## 一条简单的准则

如果一段文字连我自己都说不清为什么要写，那它可能不应该被发布。AI 可以帮我发现问题，但不应该代替我做这个决定。`,
  },
  {
    id: 'demo-7',
    slug: 'original-work-statement',
    title: '给博客加上一份原创声明',
    description: '关于转载、引用和原创内容的一点说明。',
    categories: ['随笔'],
    tags: ['博客', '开源'],
    status: 'published',
    date: '2026-09-19T19:30',
    updated: '2026-12-16T09:05',
    content: `欢迎阅读、引用和分享这里的文章。

- 转载请注明作者和原文链接
- 不要用于商业培训或未经允许的二次分发
- 代码片段可以自由使用，但请自负风险

原创不是一个标签，而是对读者的一种承诺：你看到的文字，来自真实写下的过程。`,
  },
];

function makePost(item) {
  const remote = item.slug;
  const isPending = item.id === 'demo-5' || item.id === 'demo-7';
  const draft = item.status === 'draft';
  const remotePath = draft ? `source/_drafts/${remote}.md` : `source/_posts/${remote}.md`;
  return {
    id: item.id,
    slug: item.slug,
    title: item.title,
    description: item.description,
    content: item.content,
    date: item.date,
    updated: item.updated,
    categories: item.categories,
    tags: item.tags,
    status: item.status,
    extra: {},
    slugManual: true,
    deleted: false,
    dirty: isPending,
    remotePath: item.id === 'demo-5' ? undefined : remotePath,
    remoteSha: item.id === 'demo-5' ? undefined : `demo-sha-${item.id}`,
    lastSyncedAt: isPending ? undefined : nowIso,
    createdAt: item.date,
    localRev: isPending ? 2 : 0,
    source: isPending ? 'local' : 'github',
  };
}

const settings = {
  siteTitle: '云墨宇宙',
  siteUrl: 'https://yunmo-universe.github.io',
  repoOwner: 'YUNMO-universe',
  repoName: 'yunmo-universe.github.io',
  branch: 'source',
  postsDir: 'source/_posts',
  draftsDir: 'source/_drafts',
  imagesDir: 'source/images/studio',
  theme: 'light',
};

const logs = [
  {
    id: 'log-demo-1',
    at: nowIso,
    kind: 'pull',
    ok: true,
    summary: '拉取完成：新增 0 · 更新 2 · 移除 0 · 冲突 0',
  },
  {
    id: 'log-demo-2',
    at: '2026-12-15T22:14:00+08:00',
    kind: 'push',
    ok: true,
    summary: '提交完成 · 3f9a2c1：更新 2 · 删除 0',
  },
];

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1120 }, deviceScaleFactor: 1, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
// Screenshots use demo content. Keep the connection state deterministic even when
// the unauthenticated GitHub API rate limit has been exhausted by local tests.
await context.route('https://api.github.com/**', async (route) => {
  const request = route.request();
  if (request.method() === 'OPTIONS') {
    await route.fulfill({
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'access-control-allow-headers': 'authorization, content-type, x-github-api-version, accept',
      },
    });
    return;
  }
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({
      full_name: 'YUNMO-universe/yunmo-universe.github.io',
      private: false,
      default_branch: 'main',
      permissions: { push: false, admin: false, maintain: false },
    }),
  });
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
await page.goto(base, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

await page.evaluate(async ({ posts, settings, logs }) => {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('yunmo-blog-studio');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['posts', 'meta'], 'readwrite');
    tx.objectStore('posts').clear();
    for (const post of posts) tx.objectStore('posts').put(post);
    tx.objectStore('meta').put({
      key: 'state',
      value: { settings, logs, lastSyncAt: logs[0].at, firstRunDone: true, schemaVersion: 1 },
    });
    tx.oncomplete = () => resolve(undefined);
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}, { posts: demoPosts.map(makePost), settings, logs });

await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('.post-row');
await page.waitForTimeout(900);

async function shot(name, options = {}) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(700, 60);
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(outDir, name), ...options });
  console.log('captured', name);
}

await shot('dashboard.png');

await page.locator('.sidebar-link', { hasText: '文章' }).click();
await page.waitForSelector('.post-list-panel');
await page.waitForTimeout(400);
await shot('posts.png');

await page.locator('.sidebar-link', { hasText: '同步中心' }).click();
await page.waitForTimeout(500);
await shot('sync.png');

await page.locator('.sidebar-link', { hasText: '设置' }).click();
await page.waitForTimeout(500);
await shot('settings.png');

await page.goto(`${base}#/posts/demo-1`, { waitUntil: 'networkidle' });
await page.waitForSelector('.editor-title');
await page.waitForTimeout(700);
await shot('editor.png');
await page.getByRole('tab', { name: '分栏' }).click();
await page.waitForTimeout(500);
await shot('editor-split.png');

// A dark-mode reference shot.
await page.goto(`${base}#/settings`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.locator('.theme-option', { hasText: '深夜墨色' }).click();
await page.waitForTimeout(500);
await page.goto(`${base}#/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
await shot('dashboard-dark.png');

// Mobile views share the same seeded local database.
await page.goto(`${base}#/settings`, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.locator('.theme-option', { hasText: '纸张浅色' }).click();
await page.waitForTimeout(400);
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${base}#/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await shot('mobile-dashboard.png');
await page.goto(`${base}#/posts/demo-1`, { waitUntil: 'networkidle' });
await page.waitForSelector('.editor-title');
await page.waitForTimeout(700);
await shot('mobile-editor.png');
await page.goto(`${base}#/posts`, { waitUntil: 'networkidle' });
await page.waitForSelector('.post-row');
await page.waitForTimeout(500);
await shot('mobile-posts.png');

console.log('ERRORS', errors.join('\n').slice(0, 2000) || 'none');
await browser.close();
