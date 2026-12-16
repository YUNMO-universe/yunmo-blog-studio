import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const base = process.env.E2E_BASE || 'http://127.0.0.1:4173/';
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('GITHUB_TOKEN is required to read the public personal site without hitting the anonymous API limit');
const outDir = path.join(process.cwd(), 'docs', 'screenshots');
await fs.mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const errors = [];

async function capture(context, name, mobile = false) {
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(`${base}#/site/pages`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.static-page-row', { timeout: 90000 });
  await page.waitForFunction(() => {
    const status = document.querySelector('.connection-status');
    return Boolean(status) && !status.textContent?.includes('检查中');
  }, null, { timeout: 60000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(outDir, `${mobile ? 'site-mobile-pages' : 'site-pages'}.png`) });

  await page.locator('.static-page-row', { hasText: '你好，云墨' }).click();
  await page.waitForSelector('.static-source-editor');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(outDir, `${mobile ? 'site-mobile-editor' : 'site-editor'}.png`) });
  await page.close();
}

const desktop = await browser.newContext({
  viewport: { width: 1440, height: 1120 },
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai',
});
await desktop.addInitScript((value) => {
  try { localStorage.setItem('yunmo.writer.token', value); } catch { /* ignore */ }
}, token);
await capture(desktop, 'desktop');
await desktop.close();

const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai',
  isMobile: true,
  hasTouch: true,
});
await mobile.addInitScript((value) => {
  try { localStorage.setItem('yunmo.writer.token', value); } catch { /* ignore */ }
}, token);
await capture(mobile, 'mobile', true);
await mobile.close();

console.log('captured personal site screenshots');
console.log('ERRORS', errors.join('\n').slice(0, 1200) || 'none');
await browser.close();
