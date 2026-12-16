import { describe, expect, it } from 'vitest';
import { parseFrontMatter, postFromRemote, serializePost, applyRemoteContent } from '../src/lib/frontmatter';
import { createEmptyDraft } from '../src/lib/frontmatter';
import { countWords, excerptFromMarkdown } from '../src/lib/text';
import { formatDateCN, nowInput, parseLocalDate, toDateInput, toFrontMatterDate } from '../src/lib/dates';
import { fallbackSlug, slugify, validateSlug } from '../src/lib/slug';
import { imagesPublicBase, isArticleMarkdown, resolvePreviewImage } from '../src/lib/paths';

const SAMPLE = `---
title: 你好，云墨宇宙
date: 2026-12-15 18:00:00
updated: 2026-12-15 18:00:00
description: 欢迎来到云墨宇宙。
categories:
  - 随笔
tags:
  - 博客
  - 开始
---

欢迎来到**云墨宇宙**。

## 为什么要写博客

- 真实
`;

describe('front matter', () => {
  it('parses Hexo-style front matter without converting dates to Date objects', () => {
    const parsed = parseFrontMatter(SAMPLE);
    expect(parsed.hadFrontMatter).toBe(true);
    expect(parsed.data.title).toBe('你好，云墨宇宙');
    expect(parsed.data.date).toBe('2026-12-15 18:00:00');
    expect(parsed.data.tags).toEqual(['博客', '开始']);
    expect(parsed.content).toContain('欢迎来到**云墨宇宙**');
  });

  it('round-trips an article and preserves unknown front matter', () => {
    const post = postFromRemote({
      path: 'source/_posts/hello-yunmo.md',
      status: 'published',
      content: SAMPLE.replace('categories:\n  - 随笔', 'categories:\n  - 随笔\nsticky: 1\ncustom:\n  nested: true'),
      sha: 'abc123',
    });
    post.extra = { sticky: 1, custom: { nested: true } };
    const output = serializePost(post);
    const parsed = parseFrontMatter(output);
    expect(parsed.data.title).toBe('你好，云墨宇宙');
    expect(parsed.data.categories).toEqual(['随笔']);
    expect(parsed.data.tags).toEqual(['博客', '开始']);
    expect(parsed.data.sticky).toBe(1);
    expect(parsed.data.custom).toEqual({ nested: true });
    expect(parsed.content.trim()).toBe(post.content.trim());
  });

  it('creates a usable draft and serializes dates in Hexo format', () => {
    const draft = createEmptyDraft({ slug: 'my-post' });
    draft.title = '测试文章';
    draft.date = '2026-01-02T03:04';
    draft.updated = '2026-01-02T03:05';
    draft.tags = ['测试'];
    const output = serializePost(draft);
    expect(output).toContain('title: 测试文章');
    expect(output).toContain('date: 2026-01-02 03:04:00');
    expect(output).toContain('tags:');
    expect(parseFrontMatter(output).content.trim()).toBe('');
  });

  it('applies remote content using the directory status', () => {
    const old = createEmptyDraft({ status: 'published' });
    old.title = '旧标题';
    const next = applyRemoteContent(
      old,
      '---\ntitle: 远端标题\ndate: 2026-02-03 10:00:00\n---\n\n远端正文',
      'source/_drafts/remote.md',
      'sha2',
      'draft',
    );
    expect(next.status).toBe('draft');
    expect(next.title).toBe('远端标题');
    expect(next.slug).toBe('remote');
    expect(next.content).toContain('远端正文');
    expect(next.remoteSha).toBe('sha2');
  });
});

describe('dates and text', () => {
  it('treats Hexo dates as local wall-clock time', () => {
    const parsed = parseLocalDate('2026-12-15 18:00:00');
    expect(parsed).not.toBeNull();
    expect(parsed!.getFullYear()).toBe(2026);
    expect(parsed!.getMonth()).toBe(11);
    expect(parsed!.getDate()).toBe(15);
    expect(parsed!.getHours()).toBe(18);
    expect(toDateInput('2026-12-15 18:00:00')).toBe('2026-12-15T18:00');
    expect(toFrontMatterDate('2026-12-15T18:00')).toBe('2026-12-15 18:00:00');
    expect(formatDateCN('2026-12-15T18:00')).toBe('2026年12月15日');
  });

  it('counts Chinese characters and Latin words', () => {
    expect(countWords('你好 world, 这是 blog 2026')).toBe(7);
    expect(countWords('')).toBe(0);
    expect(excerptFromMarkdown('## 标题\n\n这是**正文**，包含 [链接](https://example.com)。', 20)).toContain('标题');
  });

  it('keeps update timestamps minute-precise', () => {
    expect(nowInput(new Date(2026, 11, 15, 8, 7, 9))).toBe('2026-12-15T08:07');
  });
});

describe('slugs and paths', () => {
  it('transliterates Chinese titles to pinyin', () => {
    expect(slugify('你好，云墨宇宙')).toBe('ni-hao-yun-mo-yu-zhou');
    expect(slugify('AI 与学习')).toBe('ai-yu-xue-xi');
    expect(slugify('Hello, World 2026')).toBe('hello-world-2026');
  });

  it('falls back to a date-based slug', () => {
    expect(fallbackSlug('2026-12-15T09:08')).toBe('draft-202612150908');
  });

  it('validates article filenames', () => {
    expect(validateSlug('hello-yunmo').ok).toBe(true);
    expect(validateSlug('你好').ok).toBe(true);
    expect(validateSlug('a/b').ok).toBe(false);
    expect(validateSlug('hello world').ok).toBe(false);
    expect(validateSlug('').ok).toBe(false);
  });

  it('recognises article files and ignores README scaffolds', () => {
    expect(isArticleMarkdown('source/_posts/hello.md', 'source/_posts')).toBe(true);
    expect(isArticleMarkdown('source/_posts/nested/hello.md', 'source/_posts')).toBe(false);
    expect(isArticleMarkdown('source/_drafts/README.md', 'source/_drafts')).toBe(false);
    expect(isArticleMarkdown('source/_drafts/story.md', 'source/_drafts')).toBe(true);
  });

  it('resolves source-branch images for local preview', () => {
    const settings = {
      siteTitle: '测试',
      siteUrl: 'https://example.com',
      repoOwner: 'owner',
      repoName: 'repo',
      branch: 'source',
      postsDir: 'source/_posts',
      draftsDir: 'source/_drafts',
      imagesDir: 'source/images/studio',
      theme: 'system' as const,
    };
    expect(imagesPublicBase(settings)).toBe('/images/studio/');
    expect(resolvePreviewImage('/images/studio/a.webp', settings)).toBe(
      'https://raw.githubusercontent.com/owner/repo/source/source/images/studio/a.webp',
    );
    expect(resolvePreviewImage('https://cdn.example.com/a.png', settings)).toBe('https://cdn.example.com/a.png');
  });
});
