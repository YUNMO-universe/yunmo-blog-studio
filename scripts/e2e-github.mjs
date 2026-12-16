import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const base = process.env.E2E_BASE || 'http://127.0.0.1:4173/';
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('GITHUB_TOKEN is required');
const API = 'https://api.github.com';

async function api(urlPath, options = {}) {
  const response = await fetch(API + urlPath, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!response.ok) throw new Error(`GitHub API ${response.status} ${urlPath}: ${data?.message || text}`);
  return data;
}

const encodePath = (value) => value.split('/').map(encodeURIComponent).join('/');
const repoName = `yunmo-blog-studio-e2e-${Date.now().toString(36)}`;
const owner = 'YUNMO-universe';
let browser;
let context;
let repoCreated = false;
const logs = [];

async function createEphemeralRepo() {
  await api('/user/repos', {
    method: 'POST',
    body: {
      name: repoName,
      private: true,
      auto_init: true,
      description: 'Ephemeral integration test repository for Yunmo Blog Studio',
      has_issues: false,
      has_wiki: false,
    },
  });
  repoCreated = true;
  await new Promise((resolve) => setTimeout(resolve, 1800));

  const mainRef = await api(`/repos/${owner}/${repoName}/git/ref/heads/main`);
  await api(`/repos/${owner}/${repoName}/git/refs`, {
    method: 'POST',
    body: { ref: 'refs/heads/source', sha: mainRef.object.sha },
  });
  await new Promise((resolve) => setTimeout(resolve, 800));

  const files = {
    'source/_posts/welcome-e2e.md': `---\ntitle: 测试仓库的欢迎文章\ndate: 2026-12-01 09:00:00\nupdated: 2026-12-01 09:00:00\ndescription: 这是端到端测试仓库里的种子文章。\ncategories:\n  - 测试\ntags:\n  - 同步\n---\n\n欢迎来到测试仓库。\n\n这份内容只用于验证云墨博客工作台的 GitHub 同步。\n`,
    'source/_drafts/draft-e2e.md': `---\ntitle: 测试仓库里的草稿\ndate: 2026-12-02 10:00:00\nupdated: 2026-12-02 10:00:00\ndescription: 草稿目录中的文章不会发布。\ncategories:\n  - 测试\ntags:\n  - 草稿\n---\n\n一篇还没有准备发布的草稿。\n`,
    'source/_drafts/README.md': '# 草稿\n\n这个文件是脚手架说明，不应该被识别为文章。\n',
  };
  for (const [filePath, content] of Object.entries(files)) {
    await api(`/repos/${owner}/${repoName}/contents/${encodePath(filePath)}`, {
      method: 'PUT',
      body: {
        message: `test: add ${filePath}`,
        content: Buffer.from(content, 'utf8').toString('base64'),
        branch: 'source',
      },
    });
  }
  await api(`/repos/${owner}/${repoName}`, { method: 'PATCH', body: { default_branch: 'source' } });
}

async function remoteFile(filePath) {
  try {
    const data = await api(`/repos/${owner}/${repoName}/contents/${encodePath(filePath)}?ref=source`);
    return { sha: data.sha, content: Buffer.from(data.content, 'base64').toString('utf8') };
  } catch {
    return null;
  }
}

async function remoteTree() {
  const data = await api(`/repos/${owner}/${repoName}/git/trees/source?recursive=1`);
  return data.tree;
}

async function waitRemote(filePath, condition = () => true, timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const file = await remoteFile(filePath);
    if (file && condition(file)) return file;
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
  throw new Error(`Timed out waiting for remote file ${filePath}`);
}

async function waitRemoteGone(filePath, timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (!(await remoteFile(filePath))) return;
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
  throw new Error(`Timed out waiting for remote file to disappear: ${filePath}`);
}

async function waitLocalText(page, selector, text, timeoutMs = 30000) {
  await page.waitForFunction(
    ({ selector, text }) => (document.querySelector(selector)?.textContent || '').includes(text),
    { selector, text },
    { timeout: timeoutMs },
  );
}

async function clickSync(page) {
  await page.getByRole('button', { name: '同步到博客' }).click();
  await page.waitForFunction(() => {
    const button = Array.from(document.querySelectorAll('button')).find((item) => item.textContent?.includes('同步到博客'));
    return button && !button.disabled;
  }, null, { timeout: 45000 });
}

async function run() {
  await createEphemeralRepo();
  console.log('1. ephemeral repository created');

  browser = await chromium.launch({ headless: true });
  context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    acceptDownloads: true,
  });
  await context.addInitScript((value) => {
    try {
      localStorage.setItem('yunmo.writer.token', value);
    } catch {
      // ignore about:blank
    }
  }, token);
  const page = await context.newPage();
  page.on('pageerror', (error) => logs.push(`[pageerror] ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') logs.push(`[console] ${message.text()}`);
  });

  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForSelector('.post-row');
  assert.ok((await page.locator('.post-row').count()) > 0);

  // Clear the default local library, then connect to the ephemeral repository.
  await page.goto(`${base}#/settings`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: '清空本地文章' }).click();
  await page.locator('.modal').getByRole('button', { name: '清空本地文章' }).click();
  await page.waitForSelector('.modal', { state: 'detached' }).catch(() => undefined);
  await page.waitForTimeout(500);
  await page.locator('#repo-name').fill(repoName);
  await page.locator('#repo-owner').fill(owner);
  await page.getByRole('button', { name: '保存连接设置' }).click();
  await page.waitForFunction(() => document.body.innerText.includes('可读写'), null, { timeout: 30000 });
  console.log('2. connected to ephemeral repository as writer');

  await page.locator('.sidebar-link', { hasText: '同步中心' }).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: '仅拉取' }).click();
  await page.waitForTimeout(1200);
  await page.locator('.sidebar-link', { hasText: '文章' }).click();
  await page.waitForSelector('.post-row');
  const listText = await page.locator('.post-list-panel').innerText();
  assert.match(listText, /测试仓库的欢迎文章/);
  assert.match(listText, /测试仓库里的草稿/);
  assert.doesNotMatch(listText, /脚手架说明/);
  assert.equal(await page.locator('.post-row').count(), 2);
  console.log('3. pull imported two seed posts and ignored draft README');

  await page.getByRole('button', { name: '新建文章' }).click();
  await page.waitForSelector('#add-title');
  await page.locator('#add-title').fill('端到端同步测试');
  await page.locator('.add-content-modal .modal__footer .btn--primary').click();
  await page.waitForSelector('textarea[aria-label="文章标题"]');
  await page.locator('textarea[aria-label="文章标题"]').fill('端到端同步测试');
  await page.locator('textarea[aria-label="Markdown 正文"]').fill('## 测试\n\n这是一篇通过真实 GitHub API 同步的文章。\n');
  await page.waitForTimeout(150);
  const slug = 'duan-dao-duan-tong-bu-ce-shi';
  await page.locator('.post-settings').getByRole('tab', { name: '草稿' }).click();
  await page.waitForTimeout(900);
  await clickSync(page);
  await waitRemote(`source/_drafts/${slug}.md`, (file) => file.content.includes('端到端同步测试'));
  await waitLocalText(page, '.post-settings', `source/_drafts/${slug}.md`);
  console.log('4. new draft pushed to GitHub');

  await page.locator('.post-settings').getByRole('tab', { name: '已发布' }).click();
  await page.waitForTimeout(900);
  await clickSync(page);
  await waitRemote(`source/_posts/${slug}.md`, (file) => file.content.includes('端到端同步测试'));
  await waitRemoteGone(`source/_drafts/${slug}.md`);
  await waitLocalText(page, '.post-settings', `source/_posts/${slug}.md`);
  console.log('5. draft moved to published in one atomic commit');

  await page.getByRole('tab', { name: '编辑' }).click();
  const editorBody = page.locator('textarea[aria-label="Markdown 正文"]');
  await editorBody.fill('## 测试\n\n这是一篇通过真实 GitHub API 同步的文章。\n\n本地同步后的更新。\n');
  await page.waitForTimeout(900);
  await clickSync(page);
  const updated = await waitRemote(`source/_posts/${slug}.md`, (file) => file.content.includes('本地同步后的更新'));
  assert.match(updated.content, /本地同步后的更新/);
  console.log('6. edit pushed as an update');

  // Simulate another writer changing the same remote article.
  const modifiedRemote = `${updated.content}\n远端另一位写作者的修改。\n`;
  await api(`/repos/${owner}/${repoName}/contents/${encodePath(`source/_posts/${slug}.md`)}`, {
    method: 'PUT',
    body: {
      message: 'test: remote concurrent edit',
      content: Buffer.from(modifiedRemote, 'utf8').toString('base64'),
      sha: updated.sha,
      branch: 'source',
    },
  });
  await editorBody.fill('## 测试\n\n这是一篇通过真实 GitHub API 同步的文章。\n\n本地同步后的更新。\n\n本地正在写的版本。\n');
  await page.waitForTimeout(900);
  await clickSync(page);
  await page.waitForSelector('.conflict-card', { timeout: 30000 });
  assert.match(await page.locator('.conflict-card').innerText(), /冲突/);
  const stillRemote = await remoteFile(`source/_posts/${slug}.md`);
  assert.match(stillRemote.content, /远端另一位写作者的修改/);
  assert.doesNotMatch(stillRemote.content, /本地正在写的版本/);
  console.log('7. concurrent remote edit produced a conflict without overwriting');

  const conflictCard = page.locator('.conflict-card');
  await conflictCard.getByRole('button', { name: '保留本地版本' }).click();
  await page.locator('.modal').getByRole('button', { name: '保留本地版本' }).click();
  await page.waitForSelector('.conflict-card', { state: 'detached' });
  await page.waitForTimeout(700);
  await clickSync(page);
  const resolved = await waitRemote(`source/_posts/${slug}.md`, (file) => file.content.includes('本地正在写的版本'));
  assert.doesNotMatch(resolved.content, /远端另一位写作者的修改/);
  console.log('8. local version can be kept and force-pushed');

  // Image upload goes directly through the Contents API.
  const imageFile = path.join(process.cwd(), '.artifacts', 'e2e-upload.png');
  const generated = spawnSync('node', ['-e', "require('sharp')({create:{width:360,height:180,channels:3,background:'#b4442e'}}).png().toFile('.artifacts/e2e-upload.png').then(()=>process.exit(0))"], { stdio: 'inherit' });
  if (generated.status !== 0) throw new Error('Could not create test image');
  await page.getByRole('button', { name: '插入图片' }).click();
  await page.locator('#image-file-input').setInputFiles(imageFile);
  await page.waitForSelector('#image-file-input');
  await page.getByRole('button', { name: '上传并插入' }).click();
  await page.waitForTimeout(1800);
  await page.waitForFunction(
    () => (document.querySelector('textarea[aria-label="Markdown 正文"]')?.value || '').includes('/images/studio/'),
    null,
    { timeout: 10000 },
  );
  const tree = await remoteTree();
  const uploadedImage = tree.find((entry) => entry.path.startsWith('source/images/studio/') && entry.path.includes('duan-dao-duan-tong-bu-ce-shi'));
  assert.ok(uploadedImage, 'Uploaded image was not found on the source branch');
  console.log('9. image uploaded to GitHub and inserted into Markdown');

  await page.waitForTimeout(700);
  await clickSync(page);
  await waitRemote(`source/_posts/${slug}.md`, (file) => file.content.includes('/images/studio/'));
  console.log('10. post containing uploaded image was pushed');

  const state = await page.evaluate(() => ({
    tokenLeakedInDom: document.body.innerText.includes('ghp_') || document.body.innerText.includes('github_pat_'),
  }));
  assert.equal(state.tokenLeakedInDom, false);
  console.log('11. no token-like value is rendered in the DOM');
  assert.equal(logs.filter((line) => line.startsWith('[pageerror]')).length, 0, logs.join('\n'));
}

try {
  await run();
  console.log('E2E_GITHUB_OK');
} catch (error) {
  console.error('E2E_GITHUB_FAILED:', error.message);
  if (logs.length) console.error(logs.join('\n').slice(0, 3000));
  throw error;
} finally {
  if (browser) await browser.close();
  if (repoCreated) {
    try {
      await api(`/repos/${owner}/${repoName}`, { method: 'DELETE' });
      console.log('Ephemeral repository deleted');
    } catch (error) {
      console.error(`Could not delete ephemeral repo ${owner}/${repoName}: ${error.message}`);
    }
  }
}
