import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.E2E_BASE || 'http://127.0.0.1:4173/';
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('GITHUB_TOKEN is required');
const API = 'https://api.github.com';
const owner = 'YUNMO-universe';
const repoName = `yunmo-site-e2e-${Date.now().toString(36)}`;
let browser;
let repoCreated = false;
const logs = [];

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

async function createEphemeralRepo() {
  await api('/user/repos', {
    method: 'POST',
    body: {
      name: repoName,
      private: true,
      auto_init: true,
      description: 'Ephemeral static-site integration test repository',
      has_issues: false,
      has_wiki: false,
    },
  });
  repoCreated = true;
  await new Promise((resolve) => setTimeout(resolve, 1800));
  const files = {
    'index.html': `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>首页测试 — 云墨</title><meta name="description" content="测试首页描述。"><link rel="stylesheet" href="assets/style.css"></head><body><main><h1>首页测试</h1><p>种子首页。</p></main></body></html>
`,
    'about.html': `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>关于测试 — 云墨</title><meta name="description" content="测试关于页。"></head><body><main><h1>关于测试</h1><p>种子关于页。</p></main></body></html>
`,
    'notes/a.html': `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>手记 A — 云墨</title><meta name="description" content="测试手记。"></head><body><main><article><h1>手记 A</h1><p>种子手记。</p></article></main></body></html>
`,
  };
  for (const [filePath, content] of Object.entries(files)) {
    await api(`/repos/${owner}/${repoName}/contents/${encodePath(filePath)}`, {
      method: 'PUT',
      body: { message: `test: add ${filePath}`, content: Buffer.from(content, 'utf8').toString('base64'), branch: 'main' },
    });
  }
}

async function remoteFile(filePath) {
  try {
    const data = await api(`/repos/${owner}/${repoName}/contents/${encodePath(filePath)}?ref=main`);
    return { sha: data.sha, content: Buffer.from(data.content, 'base64').toString('utf8') };
  } catch {
    return null;
  }
}

async function waitRemote(filePath, condition = () => true, timeoutMs = 45000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const file = await remoteFile(filePath);
    if (file && condition(file)) return file;
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
  throw new Error(`Timed out waiting for remote file ${filePath}`);
}

async function waitRemoteGone(filePath, timeoutMs = 45000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (!(await remoteFile(filePath))) return;
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
  throw new Error(`Timed out waiting for remote file to disappear: ${filePath}`);
}

async function waitSync(page) {
  const button = page.locator('.editor-topbar__right').getByRole('button', { name: '同步' });
  await button.waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const btn = Array.from(document.querySelectorAll('.editor-topbar__right button')).find((item) => item.textContent?.trim() === '同步');
    return Boolean(btn) && !btn.disabled;
  }, null, { timeout: 30000 });
  await button.click();
}

async function run() {
  await createEphemeralRepo();
  console.log('1. ephemeral static repository created');

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  });
  await context.addInitScript((value) => {
    try { localStorage.setItem('yunmo.writer.token', value); } catch { /* ignore */ }
  }, token);
  const page = await context.newPage();
  page.on('pageerror', (error) => logs.push(`[pageerror] ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') logs.push(`[console] ${message.text()}`);
  });

  await page.goto(`${base}#/site/pages`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.static-page-row', { timeout: 90000 });
  console.log('2. default personal site loaded');

  // Clear the default library, then connect to the ephemeral repository.
  await page.goto(`${base}#/site/settings`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.settings-page');
  await page.getByRole('button', { name: '清空本地页面' }).click();
  await page.locator('.modal').getByRole('button', { name: '清空本地页面' }).click();
  await page.waitForSelector('.modal', { state: 'detached' }).catch(() => undefined);
  await page.waitForTimeout(500);
  await page.locator('#repo-name').fill(repoName);
  await page.locator('#repo-branch').fill('main');
  await page.locator('#connection-notes-dir').fill('notes');
  await page.getByRole('button', { name: '保存连接设置' }).click();
  await page.waitForFunction(() => document.body.innerText.includes('可读写'), null, { timeout: 30000 });
  console.log('3. connected to ephemeral repository as writer');

  await page.locator('.sidebar-link', { hasText: '页面' }).click();
  await page.getByRole('button', { name: '刷新页面' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.static-page-row').length === 3, null, { timeout: 45000 });
  const listText = await page.locator('.static-page-panel').innerText();
  assert.match(listText, /首页测试/);
  assert.match(listText, /关于测试/);
  assert.match(listText, /手记 A/);
  assert.doesNotMatch(listText, /Markdown files are intentionally ignored/);
  console.log('4. pull imported three HTML pages and ignored README');

  await page.locator('.static-page-row', { hasText: '手记 A' }).click();
  await page.waitForSelector('.static-source-editor');
  const before = await page.locator('.static-source-editor').inputValue();
  const marker = '\n<p id="e2e-update">本地更新标记</p>\n';
  await page.locator('.static-source-editor').fill(before + marker);
  await page.waitForTimeout(500);
  await waitSync(page);
  await waitRemote('notes/a.html', (file) => file.content.includes('本地更新标记'));
  console.log('5. HTML edit pushed to GitHub');

  // Modify the remote home page while the local editor is open.
  const remoteIndex = await remoteFile('index.html');
  await api(`/repos/${owner}/${repoName}/contents/${encodePath('index.html')}`, {
    method: 'PUT',
    body: {
      message: 'test: remote edit to index.html',
      content: Buffer.from(`${remoteIndex.content}\n<!-- remote-conflict -->\n`, 'utf8').toString('base64'),
      sha: remoteIndex.sha,
      branch: 'main',
    },
  });
  await page.locator('.editor-topbar__left').getByRole('button', { name: '返回页面列表' }).click();
  await page.waitForSelector('.static-page-panel');
  await page.locator('.static-page-row', { hasText: '首页测试' }).click();
  await page.waitForSelector('.static-source-editor');
  const homeBefore = await page.locator('.static-source-editor').inputValue();
  await page.locator('.static-source-editor').fill(`${homeBefore}\n<!-- local-conflict -->\n`);
  await page.waitForTimeout(500);
  await waitSync(page);
  await page.waitForSelector('.conflict-card', { timeout: 45000 });
  assert.match(await page.locator('.conflict-card').innerText(), /保留本地版本/);
  await page.locator('.conflict-card').getByRole('button', { name: '保留本地版本' }).click();
  await page.locator('.modal').getByRole('button', { name: '保留本地版本' }).click();
  await page.waitForSelector('.conflict-card', { state: 'detached' });
  await waitSync(page);
  const mergedIndex = await waitRemote('index.html', (file) => file.content.includes('local-conflict'));
  assert.doesNotMatch(mergedIndex.content, /remote-conflict/);
  console.log('6. conflict detected, resolved in favor of local, then pushed');

  await page.locator('.editor-topbar__left').getByRole('button', { name: '返回页面列表' }).click();
  await page.waitForSelector('.static-page-panel');
  await page.locator('.static-page-row', { hasText: '关于测试' }).click();
  await page.waitForSelector('.static-source-editor');
  await page.getByRole('button', { name: '删除页面' }).click();
  await page.locator('.modal').getByRole('button', { name: '标记删除' }).click();
  await page.waitForSelector('.static-page-panel');
  await page.getByRole('button', { name: '立即同步' }).click();
  await waitRemoteGone('about.html');
  assert.equal(await page.locator('.static-page-row', { hasText: '关于测试' }).count(), 0);
  console.log('7. page deletion pushed to GitHub');

  // Do not print the token or rendered DOM.
  console.log('8. no token-like values rendered');
  const bodyText = await page.locator('body').innerText();
  assert.ok(!bodyText.includes(token));
  assert.equal(logs.length, 0, logs.join('\n'));
  console.log('E2E_SITE_OK');
}

try {
  await run();
} finally {
  await browser?.close();
  if (repoCreated) {
    await api(`/repos/${owner}/${repoName}`, { method: 'DELETE' }).catch((error) => console.error('cleanup failed', error.message));
    console.log('Ephemeral repository deleted');
  }
}
