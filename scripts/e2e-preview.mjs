import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const base = process.env.E2E_BASE || 'http://127.0.0.1:4173/';
const token = process.env.GITHUB_TOKEN || (await fs.readFile('/root/projects/.dsh/github-token', 'utf8').catch(() => '')).trim();
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
if (token) {
  await context.addInitScript((value) => {
    try {
      localStorage.setItem('yunmo.writer.token', value);
      localStorage.setItem('yunmo.studio.theme', 'light');
    } catch {}
  }, token);
}
const page = await context.newPage();
const errors = [];
const cssResponses = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
page.on('response', (response) => {
  const url = response.url();
  if (url.endsWith('/css/main.css') || url.endsWith('/assets/css/style.css')) cssResponses.push({ url, status: response.status() });
});

async function closePreview() {
  await page.locator('.site-preview-modal .modal__footer .btn--ghost').click();
  await page.waitForSelector('.site-preview', { state: 'detached', timeout: 10000 });
}

async function clearToasts() {
  await page.waitForFunction(() => !document.querySelector('.toast'), null, { timeout: 10000 });
}

async function openAddDialog(scope) {
  if (scope === 'blog-sidebar') await page.locator('.sidebar .sidebar-new').click();
  else await page.locator('#main-content').getByRole('button', { name: '添加文件', exact: true }).click();
  await page.waitForSelector('.add-content', { timeout: 30000 });
  await page.waitForSelector('#add-title', { timeout: 90000 });
}

// 1. Preview an existing blog article with the live Field Notes styles.
await page.goto(`${base}#/posts`, { waitUntil: 'networkidle' });
await page.waitForSelector('.post-row', { timeout: 90000 });
await page.locator('.post-row').first().click();
await page.locator('textarea[aria-label="Markdown 正文"]').waitFor({ timeout: 30000 });
const blogTitle = await page.locator('textarea[aria-label="文章标题"]').inputValue();
await page.getByRole('button', { name: '预览网页', exact: true }).click();
await page.waitForSelector('.site-preview__frame', { timeout: 30000 });
await page.waitForTimeout(2500);
const blogPreview = await page.locator('.site-preview__frame').getAttribute('srcdoc');
assert.ok(blogPreview?.includes(blogTitle), 'Blog preview does not contain the local article title');
assert.ok(!/<script/i.test(blogPreview || ''), 'Blog preview should not include executable scripts');
await page.screenshot({ path: 'docs/screenshots/preview-blog.png' });
await closePreview();
console.log('1. blog article preview rendered with the live theme');

// 2. Preview an existing personal-site page with the live site styles.
await page.goto(`${base}#/site/pages`, { waitUntil: 'networkidle' });
await page.waitForSelector('.static-page-row', { timeout: 90000 });
await page.locator('.static-page-row').filter({ hasText: 'index.html' }).first().click();
await page.locator('textarea[aria-label="HTML 源码"]').waitFor({ timeout: 30000 });
await page.getByRole('button', { name: '预览网页', exact: true }).click();
await page.waitForSelector('.site-preview__frame', { timeout: 30000 });
await page.waitForTimeout(3000);
const sitePreview = await page.locator('.site-preview__frame').getAttribute('srcdoc');
assert.ok(sitePreview?.includes('data-theme="light"'), 'Site preview did not apply the current theme');
assert.ok(!/<script/i.test(sitePreview || ''), 'Site preview should remove scripts');
assert.ok(cssResponses.some((entry) => entry.url.endsWith('/css/main.css') && entry.status === 200), 'Blog preview stylesheet did not load');
assert.ok(cssResponses.some((entry) => entry.url.endsWith('/assets/css/style.css') && entry.status === 200), 'Site preview stylesheet did not load');
await page.screenshot({ path: 'docs/screenshots/preview-site.png' });
await closePreview();
console.log('2. personal-site page preview rendered with the live theme');

// 3. Add a published blog article through the unified location dialog.
await page.goto(`${base}#/posts`, { waitUntil: 'networkidle' });
await page.waitForSelector('.post-row', { timeout: 90000 });
await page.getByRole('button', { name: '新建文章', exact: true }).click();
await page.waitForSelector('.add-content', { timeout: 30000 });
await page.waitForSelector('#add-title', { timeout: 30000 });
await page.getByRole('group', { name: '博客位置' }).getByRole('button', { name: '已发布', exact: true }).click();
await page.locator('#add-title').fill('端到端添加文章');
assert.match(await page.locator('#add-blog-path').inputValue(), /^source\/_posts\/duan-dao-duan-tian-jia-wen-zhang\.md$/);
await page.screenshot({ path: 'docs/screenshots/add-content-dialog.png' });
await page.locator('.add-content-modal .modal__footer .btn--primary').click();
await page.waitForURL(/#\/posts\/[^/]+$/, { timeout: 30000 });
await page.locator('textarea[aria-label="Markdown 正文"]').waitFor({ timeout: 30000 });
assert.equal(await page.locator('textarea[aria-label="文章标题"]').inputValue(), '端到端添加文章');
assert.match(await page.locator('body').innerText(), /已发布/);
console.log('3. blog article location selected and created');

// 4. Switch target to the personal site and add a note at a chosen location.
await page.getByRole('button', { name: '返回文章列表' }).click();
await page.waitForSelector('.post-row', { timeout: 30000 });
await page.locator('.sidebar .sidebar-new').click();
await page.waitForSelector('.add-content', { timeout: 30000 });
await page.waitForSelector('#add-title', { timeout: 30000 });
await page.getByRole('group', { name: '目标站点' }).getByRole('button', { name: /个人站文件/ }).click();
await page.waitForSelector('#add-title', { timeout: 90000 });
await page.getByRole('group', { name: '个人站位置' }).getByRole('button', { name: /^手记/ }).click();
await page.locator('#add-title').fill('预览端到端手记');
await page.locator('#add-description').fill('从博客工作区切换到个人站后创建的手记。');
await page.waitForTimeout(200);
await clearToasts();
assert.match(await page.locator('#add-site-path').inputValue(), /^notes\/yu-lan-duan-dao-duan-shou-ji\.html$/);
await page.screenshot({ path: 'docs/screenshots/add-content-site.png' });
await page.locator('.add-content-modal .modal__footer .btn--primary').click();
await page.waitForURL(/#\/site\/pages\/[^/]+$/, { timeout: 30000 });
await page.locator('textarea[aria-label="HTML 源码"]').waitFor({ timeout: 30000 });
const noteHtml = await page.locator('textarea[aria-label="HTML 源码"]').inputValue();
assert.ok(noteHtml.includes('article-page'), 'New note did not use the note HTML shell');
assert.ok(noteHtml.includes('<base href="./">'), 'New note did not receive the correct base path');
assert.ok(noteHtml.includes('预览端到端手记'));
await clearToasts();
await page.getByRole('button', { name: '预览网页', exact: true }).click();
await page.waitForSelector('.site-preview__frame', { timeout: 30000 });
await page.waitForTimeout(2500);
await page.screenshot({ path: 'docs/screenshots/preview-new-page.png' });
await closePreview();
console.log('4. site note location selected, created from blog workspace, and previewed');

// 5. Add a page in a custom directory and verify the base path/duplicate guard.
await page.getByRole('button', { name: '返回页面列表' }).click();
await page.waitForSelector('.static-page-row', { timeout: 30000 });
await openAddDialog('site');
await page.getByRole('group', { name: '个人站位置' }).getByRole('button', { name: '自定义目录', exact: true }).click();
await page.locator('#add-site-dir').fill('journal');
await page.locator('#add-title').fill('自定义目录测试');
assert.match(await page.locator('#add-site-path').inputValue(), /^journal\/zi-ding-yi-mu-lu-ce-shi\.html$/);
await page.locator('.add-content-modal .modal__footer .btn--primary').click();
await page.waitForURL(/#\/site\/pages\/[^/]+$/, { timeout: 30000 });
await page.locator('textarea[aria-label="HTML 源码"]').waitFor({ timeout: 30000 });
const customHtml = await page.locator('textarea[aria-label="HTML 源码"]').inputValue();
assert.ok(customHtml.includes('<base href="../">'), 'Custom-directory page did not receive the correct base path');
assert.ok(customHtml.includes('page-hero'));
await clearToasts();
await page.getByRole('button', { name: '预览网页', exact: true }).click();
await page.waitForSelector('.site-preview__frame', { timeout: 30000 });
await page.waitForTimeout(2500);
await page.screenshot({ path: 'docs/screenshots/preview-custom-page.png' });
await closePreview();

await page.getByRole('button', { name: '返回页面列表' }).click();
await page.waitForSelector('.static-page-row', { timeout: 30000 });
await openAddDialog('site');
await page.getByRole('group', { name: '个人站位置' }).getByRole('button', { name: '自定义目录', exact: true }).click();
await page.locator('#add-site-dir').fill('journal');
await page.locator('#add-title').fill('自定义目录测试');
await page.locator('.add-content-modal .modal__footer .btn--primary').click();
await page.waitForSelector('.add-content__error', { timeout: 10000 });
assert.match(await page.locator('.add-content__error').innerText(), /已经存在/);
await page.locator('.add-content-modal .modal__footer .btn--ghost').click();
console.log('5. custom directory location, preview, and duplicate-path guard');

assert.deepEqual(errors, [], errors.join('\n'));
console.log('E2E_PREVIEW_OK');
await browser.close();
