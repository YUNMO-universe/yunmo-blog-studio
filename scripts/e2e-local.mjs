import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const base = process.env.E2E_BASE || 'http://127.0.0.1:4173/';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', acceptDownloads: true });
const token = process.env.GITHUB_TOKEN;
if (token) {
  await context.addInitScript((value) => {
    try { localStorage.setItem('yunmo.writer.token', value); } catch { /* ignore */ }
  }, token);
}
const page = await context.newPage();
const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

await page.goto(base, { waitUntil: 'networkidle' });
await page.waitForSelector('.post-row');
const initialPostCount = await page.locator('.post-row').count();
assert.ok(initialPostCount > 0);
console.log(`1. remote blog loaded (${initialPostCount} posts)`);

const title = '用一座工作台，打理自己的博客';
await page.getByRole('button', { name: '写一篇新文章' }).first().click();
await page.waitForSelector('#add-title');
await page.locator('#add-title').fill(title);
await page.locator('.add-content-modal .modal__footer .btn--primary').click();
await page.waitForSelector('textarea[aria-label="文章标题"]');
await page.locator('textarea[aria-label="文章标题"]').fill(title);
await page.waitForTimeout(100);
const slugInput = page.locator('#editor-slug');
assert.equal(await slugInput.inputValue(), 'yong-yi-zuo-gong-zuo-tai-da-li-zi-ji-de-bo-ke');
console.log('2. title auto-slug:', await slugInput.inputValue());

const content = `## 为什么要写博客

写作是**重新理解**一件事的过程。

\`\`\`ts
const idea = 'write it down';
console.log(idea);
\`\`\`

- 真实地记录
- 可复用地整理
`;
const textarea = page.locator('textarea[aria-label="Markdown 正文"]');
await textarea.fill(content);
await page.getByRole('tab', { name: '预览' }).click();
await page.waitForSelector('.editor-preview .prose');
assert.match(await page.locator('.editor-preview .prose').innerText(), /为什么要写博客/);
assert.equal(await page.locator('.editor-preview .prose strong').first().innerText(), '重新理解');
assert.equal(await page.locator('.editor-preview .prose pre code').count(), 1);
console.log('3. markdown preview rendered');

await page.getByRole('tab', { name: '编辑' }).click();
await page.locator('input[aria-label="分类"]').fill('工具');
await page.locator('input[aria-label="分类"]').press('Enter');
await page.locator('input[aria-label="标签"]').fill('跨端');
await page.locator('input[aria-label="标签"]').press('Enter');
await page.locator('input[aria-label="标签"]').fill('写作');
await page.locator('input[aria-label="标签"]').press('Enter');
await page.locator('.post-settings button', { hasText: '已发布' }).click();
await page.waitForTimeout(250);
const settingsText = await page.locator('.post-settings').innerText();
assert.match(settingsText, /source\/_posts\/yong-yi-zuo-gong-zuo-tai-da-li-zi-ji-de-bo-ke\.md/);
console.log('4. taxonomy and status updated');

await page.getByRole('tab', { name: '预览' }).click();
await page.getByRole('tab', { name: '编辑' }).click();
const body = page.locator('textarea[aria-label="Markdown 正文"]');
await body.evaluate((el, text) => {
  el.focus();
  el.value = text;
  el.setSelectionRange(text.length, text.length);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, content);
// insert an external image via the dialog
await page.getByRole('button', { name: '插入图片' }).click();
await page.getByRole('tab', { name: '图片链接' }).click();
await page.locator('#image-url').fill('https://example.com/cover.png');
await page.locator('#image-alt-url').fill('封面');
await page.getByRole('button', { name: '插入图片', exact: true }).last().click();
await page.waitForTimeout(300);
await page.getByRole('tab', { name: '预览' }).click();
assert.equal(await page.locator('.editor-preview .prose img').count(), 1);
console.log('5. image link inserted');

await page.getByRole('button', { name: '返回文章列表' }).click();
await page.waitForSelector('.post-row');
await page.waitForTimeout(700);
let bodyText = await page.locator('body').innerText();
assert.match(bodyText, /用一座工作台，打理自己的博客/);
assert.match(bodyText, /本地新建/);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('.post-row');
assert.match(await page.locator('body').innerText(), /用一座工作台，打理自己的博客/);
console.log('6. local save survives reload');

await page.locator('.search-box input').fill('重新理解');
await page.waitForTimeout(200);
assert.equal(await page.locator('.post-row').count(), 1);
assert.match(await page.locator('.post-row').innerText(), /用一座工作台/);
await page.locator('.search-box input').fill('');
console.log('7. search works');

await page.goto(base + '#/taxonomy', { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
assert.match(await page.locator('.taxonomy-panel').first().innerText(), /工具/);
assert.match(await page.locator('.taxonomy-panel').nth(1).innerText(), /跨端/);
console.log('8. taxonomy page derived from articles');

await page.goto(base + '#/settings', { waitUntil: 'networkidle' });
await page.waitForTimeout(300);
await page.locator('.theme-option', { hasText: '深夜墨色' }).click();
await page.waitForTimeout(300);
assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
await page.locator('.theme-option', { hasText: '薄荷纸页' }).click();
await page.waitForTimeout(300);
assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
console.log('9. theme switch works');

const downloadPromise = page.waitForEvent('download');
await page.getByRole('button', { name: '导出备份' }).click();
const download = await downloadPromise;
const downloadPath = await download.path();
const backup = JSON.parse(await fs.readFile(downloadPath, 'utf8'));
assert.equal(backup.app, 'yunmo-blog-studio');
assert.ok(backup.posts.some((p) => p.title === title));
assert.equal(backup.token, undefined);
assert.equal(JSON.stringify(backup).includes('ghp_'), false);
console.log('10. JSON backup exported, no token');

await page.locator('input[type=file][accept*="json"]').setInputFiles(downloadPath);
await page.waitForTimeout(300);
await page.getByRole('button', { name: '恢复备份' }).click();
await page.waitForFunction(() => document.querySelector('.toast-stack')?.textContent?.includes('备份已恢复'), null, { timeout: 10000 });
console.log('11. backup restored');

await page.goto(base + '#/posts', { waitUntil: 'networkidle' });
await page.waitForSelector('.post-row');
assert.equal(await page.locator('.post-row').count(), initialPostCount + 1);
console.log('12. restored posts visible');

assert.deepEqual(errors, []);
console.log('E2E_LOCAL_OK');
await browser.close();
