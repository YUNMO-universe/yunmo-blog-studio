import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4173';
const token = process.env.GITHUB_TOKEN || (await fs.readFile('/root/projects/.dsh/github-token', 'utf8').catch(() => '')).trim();
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
if (token) {
  await context.addInitScript((value) => {
    try { localStorage.setItem('yunmo.writer.token', value); } catch {}
  }, token);
}
const page = await context.newPage();
const pageErrors = [];
const requests = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') pageErrors.push(message.text()); });

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type',
};

await page.route('https://api.deepseek.com/**', async (route) => {
  const request = route.request();
  if (request.method() === 'OPTIONS') {
    await route.fulfill({ status: 204, headers: cors });
    return;
  }
  const payload = request.postDataJSON();
  requests.push(payload);
  const system = payload?.messages?.[0]?.content || '';
  const user = payload?.messages?.[1]?.content || '';
  let content = '连接正常';
  if (user.includes('个人站 HTML 页面源码')) content = '云墨的个人站，记录代码、作品与生活片段。';
  else if (user.includes('Markdown 正文')) content = '欢迎来到云墨，在这里记录技术实践、学习笔记与日常思考。';
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: cors,
    body: JSON.stringify({
      id: 'mock-completion',
      model: payload?.model || 'mock',
      choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
    }),
  });
});

async function waitText(text, timeout = 60000) {
  await page.waitForFunction((value) => document.body.innerText.includes(value), text, { timeout });
}

// 1. Save the AI key and test the connection through the settings UI.
await page.goto(`${base}/#/settings?focus=ai`, { waitUntil: 'networkidle' });
await page.waitForSelector('#ai', { timeout: 90000 });
await waitText('AI 服务尚未配置');
await page.locator('#ai-api-key').fill('sk-test-mock-key');
await page.getByRole('button', { name: '保存 AI 设置', exact: true }).click();
await waitText('AI 设置已保存');
await waitText('AI 服务已配置');
await page.getByRole('button', { name: '保存并测试', exact: true }).click();
await waitText('AI 连接正常');
await page.waitForFunction(() => !document.querySelector('.toast'), null, { timeout: 10000 });
await page.screenshot({ path: 'docs/screenshots/ai-settings.png' });
console.log('1. AI settings saved and connection tested');

// 2. Optimize a selected fragment of a Markdown article.
await page.goto(`${base}/#/posts`, { waitUntil: 'networkidle' });
await page.waitForSelector('.post-row', { timeout: 90000 });
await page.locator('.post-row').first().click();
const markdown = page.locator('textarea[aria-label="Markdown 正文"]');
await markdown.waitFor({ timeout: 30000 });
await markdown.evaluate((element) => { element.focus(); element.setSelectionRange(0, 10); });
await page.getByRole('button', { name: 'AI 优化', exact: true }).click();
await page.waitForSelector('.ai-dialog', { timeout: 30000 });
await waitText('选中片段');
await page.locator('.ai-dialog .segmented button').filter({ hasText: '润色' }).click();
await page.getByRole('button', { name: '开始优化', exact: true }).click();
await page.waitForSelector('.ai-pane__textarea', { timeout: 30000 });
const blogPrompt = requests.find((item) => (item.messages?.[1]?.content || '').includes('Markdown 正文'));
assert.ok(blogPrompt, 'Markdown request was not captured');
assert.ok((blogPrompt.messages[1].content || '').includes('处理范围：选中的片段'));
await page.waitForFunction(() => !document.querySelector('.toast'), null, { timeout: 10000 });
await page.screenshot({ path: 'docs/screenshots/ai-dialog.png' });
await page.getByRole('button', { name: '应用到正文', exact: true }).click();
await page.waitForSelector('.ai-dialog', { state: 'detached', timeout: 30000 });
const afterBlogApply = await markdown.inputValue();
assert.ok(afterBlogApply.startsWith('欢迎来到云墨，在这里记录技术实践、学习笔记与日常思考。'), 'Blog AI result was not applied to the selection');
console.log('2. Markdown selection optimized and applied only after confirmation');

// 3. Optimize a selected fragment of a static HTML page.
await page.goto(`${base}/#/site/pages`, { waitUntil: 'networkidle' });
await page.waitForSelector('.static-page-row', { timeout: 90000 });
const indexPath = page.locator('.static-page-row').filter({ hasText: 'index.html' }).first();
await indexPath.click();
const html = page.locator('textarea[aria-label="HTML 源码"]');
await html.waitFor({ timeout: 30000 });
const htmlSource = await html.inputValue();
const selectionStart = Math.max(0, htmlSource.indexOf('云墨'));
await html.evaluate((element, start) => { element.focus(); element.setSelectionRange(start, start + 10); }, selectionStart);
await page.getByRole('button', { name: 'AI 优化', exact: true }).click();
await page.waitForSelector('.ai-dialog', { timeout: 30000 });
await waitText('选中片段');
await page.getByRole('button', { name: '开始优化', exact: true }).click();
await page.waitForSelector('.ai-pane__textarea', { timeout: 30000 });
const htmlPrompt = requests.find((item) => (item.messages?.[1]?.content || '').includes('个人站 HTML 页面源码'));
assert.ok(htmlPrompt, 'HTML request was not captured');
assert.ok((htmlPrompt.messages[1].content || '').includes('保留全部 HTML 结构'));
await page.waitForFunction(() => !document.querySelector('.toast'), null, { timeout: 10000 });
await page.screenshot({ path: 'docs/screenshots/ai-dialog-html.png' });
await page.getByRole('button', { name: '应用到正文', exact: true }).click();
await page.waitForSelector('.ai-dialog', { state: 'detached', timeout: 30000 });
const afterHtmlApply = await html.inputValue();
assert.ok(afterHtmlApply.includes('云墨的个人站，记录代码、作品与生活片段。'), 'HTML AI result was not applied to the selection');
console.log('3. HTML selection optimized and applied only after confirmation');

assert.deepEqual(pageErrors, [], pageErrors.join('\n'));
console.log('E2E_AI_OK');
await browser.close();
