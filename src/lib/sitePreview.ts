import type { BlogSettings, Post, StaticPage, StaticSettings } from '../types';
import { renderMarkdown } from './markdown';
import { siteHomeUrl } from './paths';
import { staticPageUrl } from './staticSite';
import { countWords, readingMinutes } from './text';

export type PreviewTheme = 'light' | 'dark';

export function currentPreviewTheme(): PreviewTheme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function escapePreviewHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function blogDate(value: string): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}.${match[2]}.${match[3]}` : value;
}

/** Render the local Markdown with the live Field Notes article shell. Scripts are intentionally untouched. */
export function buildBlogPreviewDocument({
  post,
  settings,
  theme,
}: {
  post: Post;
  settings: BlogSettings;
  theme: PreviewTheme;
}): string {
  const site = siteHomeUrl(settings);
  const content = renderMarkdown(post.content, settings);
  const categories = post.categories.map((category) => `<a href="${site}/categories/">${escapePreviewHtml(category)}</a>`).join('');
  const tags = post.tags
    .map((tag) => `<a href="${site}/tags/">#${escapePreviewHtml(tag)}</a>`)
    .join('');
  const reading = readingMinutes(countWords(post.content));
  const description = post.description ? `<p class="article__dek">${escapePreviewHtml(post.description)}</p>` : '';

  return `<!doctype html>
<html lang="zh-CN" class="js" data-theme="${theme}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="${theme === 'dark' ? '#05110f' : '#f5fbf9'}">
  <base href="${escapePreviewHtml(site)}/">
  <title>${escapePreviewHtml(post.title)} — 云墨</title>
  <link rel="stylesheet" href="fonts/fonts.css">
  <link rel="stylesheet" href="css/main.css">
</head>
<body class="page-post">
  <a class="skip-link" href="#main">跳到正文</a>
  <header class="site-header">
    <div class="site-header__inner">
      <a class="brand" href="index.html" aria-label="云墨 首页">
        <img class="brand__mark" src="images/mark.png" alt="" width="34" height="34">
        <span class="brand__name">云墨</span>
      </a>
      <nav class="site-nav" aria-label="主导航">
        <a href="index.html">文章</a>
        <a href="archives/">归档</a>
        <a href="about/">关于</a>
      </nav>
    </div>
  </header>
  <main id="main">
    <article class="article container">
      <div class="article__layout">
        <header class="article__header">
          <p class="article__meta">
            <time>${escapePreviewHtml(blogDate(post.date))}</time>
            <span>${reading || 1} 分钟阅读</span>
            ${categories}
          </p>
          <h1 class="article__title">${escapePreviewHtml(post.title)}</h1>
          ${description}
        </header>
        <div class="article__body">
          <div class="post-content">${content || '<p class="empty-state">正文还是空的。</p>'}</div>
        </div>
        <footer class="article__footer">
          ${tags ? `<div class="article__tags" aria-label="文章标签">${tags}</div>` : ''}
        </footer>
      </div>
    </article>
  </main>
  <footer class="site-footer">
    <div class="container site-footer__inner">
      <div class="site-footer__brand">
        <img src="images/mark.png" alt="" width="30" height="30">
        <span>云墨</span>
      </div>
      <p class="site-footer__note">代码、系统与思考的实验笔记。</p>
      <nav class="site-footer__links" aria-label="页脚导航">
        <a href="https://github.com/YUNMO-universe">GitHub</a>
        <a href="atom.xml">RSS</a>
        <a href="#main">回到顶部</a>
      </nav>
    </div>
    <div class="container site-footer__bottom">
      <span>© 云墨</span>
      <span>用 Hexo 构建 · 持续迭代</span>
    </div>
  </footer>
</body>
</html>`;
}

/** Strip executable content and show the local HTML with the site's live styles. */
export function buildStaticPreviewDocument({
  page,
  settings,
  theme,
}: {
  page: Pick<StaticPage, 'content' | 'path'>;
  settings: StaticSettings;
  theme: PreviewTheme;
}): string {
  const doc = new DOMParser().parseFromString(page.content, 'text/html');
  doc.querySelectorAll('script, iframe, object, embed').forEach((element) => element.remove());
  doc.querySelectorAll('meta[http-equiv]').forEach((element) => {
    if ((element.getAttribute('http-equiv') || '').toLowerCase() === 'refresh') element.remove();
  });
  doc.querySelectorAll('*').forEach((element) => {
    for (const attribute of Array.from(element.attributes)) {
      if (attribute.name.toLowerCase().startsWith('on')) element.removeAttribute(attribute.name);
    }
  });

  const root = doc.documentElement;
  root.classList.remove('js');
  root.dataset.theme = theme;
  if (!root.getAttribute('lang')) root.setAttribute('lang', 'zh-CN');

  const livePageUrl = staticPageUrl(settings, page.path);
  const existingBase = doc.querySelector('base')?.getAttribute('href');
  const baseHref = existingBase ? new URL(existingBase, livePageUrl).href : new URL('.', livePageUrl).href;
  let base = doc.querySelector('base');
  if (!base) {
    base = doc.createElement('base');
    doc.head.prepend(base);
  }
  base.setAttribute('href', baseHref);

  const head = doc.head;
  head.querySelectorAll('link[rel="preload"][as="image"], link[rel="manifest"]').forEach((element) => element.remove());
  return `<!doctype html>\n${root.outerHTML}`;
}
