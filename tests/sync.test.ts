import { describe, expect, it } from 'vitest';
import { planPush, commitMessageFor } from '../src/lib/sync';
import { createEmptyDraft } from '../src/lib/frontmatter';
import type { BlogSettings, Post, RemoteTree } from '../src/types';

const settings: BlogSettings = {
  siteTitle: '测试',
  siteUrl: 'https://example.com',
  repoOwner: 'owner',
  repoName: 'repo',
  branch: 'source',
  postsDir: 'source/_posts',
  draftsDir: 'source/_drafts',
  imagesDir: 'source/images/studio',
  theme: 'system',
};

function tree(files: Record<string, string>): RemoteTree {
  return {
    sha: 'tree-sha',
    headSha: 'head-sha',
    truncated: false,
    entries: Object.entries(files).map(([path, sha]) => ({ path, sha, type: 'blob' as const })),
  };
}

function post(patch: Partial<Post> = {}): Post {
  return {
    ...createEmptyDraft({ slug: 'post' }),
    id: patch.id ?? 'p1',
    title: '新文章',
    content: '# 正文',
    remoteSha: 'old',
    remotePath: 'source/_posts/post.md',
    status: 'published',
    dirty: true,
    ...patch,
  };
}

describe('planPush', () => {
  it('creates a new file and commit message', () => {
    const draft = post({ remotePath: undefined, remoteSha: undefined, status: 'draft', slug: 'new-post', title: '新文章' });
    const plan = planPush([draft], tree({}), settings);
    expect(plan.conflicts).toEqual([]);
    expect(plan.entries[0].path).toBe('source/_drafts/new-post.md');
    expect(plan.entries[0].content).toContain('title: 新文章');
    expect(plan.actions[0].kind).toBe('create');
    expect(plan.commitMessage).toBe('content: 新增文章《新文章》');
  });

  it('updates an existing file when remote SHA matches', () => {
    const plan = planPush([post()], tree({ 'source/_posts/post.md': 'old' }), settings);
    expect(plan.entries[0].path).toBe('source/_posts/post.md');
    expect(plan.actions[0].kind).toBe('update');
  });

  it('reports a conflict when the remote file changed', () => {
    const plan = planPush([post()], tree({ 'source/_posts/post.md': 'someone-else' }), settings);
    expect(plan.actions).toEqual([]);
    expect(plan.entries).toEqual([]);
    expect(plan.conflicts[0].conflict.kind).toBe('modified');
    expect(plan.conflicts[0].fetchRemoteSha).toBe('someone-else');
  });

  it('moves an article from drafts to posts and deletes the old path', () => {
    const item = post({
      status: 'draft',
      remotePath: 'source/_posts/post.md',
      remoteSha: 'old',
      slug: 'post',
    });
    const plan = planPush([item], tree({ 'source/_posts/post.md': 'old' }), settings);
    expect(plan.actions[0].kind).toBe('move');
    expect(plan.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'source/_posts/post.md', sha: null }),
        expect.objectContaining({ path: 'source/_drafts/post.md' }),
      ]),
    );
  });

  it('does not silently overwrite a same-name remote file', () => {
    const item = post({ remotePath: undefined, remoteSha: undefined, slug: 'taken' });
    const plan = planPush([item], tree({ 'source/_posts/taken.md': 'other' }), settings);
    expect(plan.entries).toEqual([]);
    expect(plan.conflicts[0].conflict.kind).toBe('path-exists');
  });

  it('deletes a remote file for a tombstone and reports a conflict if it was modified', () => {
    const tombstone = post({ deleted: true, dirty: true, status: 'published', remoteSha: 'old' });
    const clean = planPush([tombstone], tree({ 'source/_posts/post.md': 'old' }), settings);
    expect(clean.actions[0].kind).toBe('delete');
    expect(clean.entries[0].sha).toBeNull();

    const changed = planPush([tombstone], tree({ 'source/_posts/post.md': 'changed' }), settings);
    expect(changed.actions).toEqual([]);
    expect(changed.conflicts[0].conflict.kind).toBe('delete-modified');
  });

  it('detects that the remote copy disappeared', () => {
    const plan = planPush([post()], tree({}), settings);
    expect(plan.conflicts[0].conflict.kind).toBe('deleted');
    expect(plan.conflicts[0].fetchRemotePath).toBeUndefined();
  });

  it('builds compact commit messages', () => {
    expect(commitMessageFor([{ postId: '1', kind: 'delete', title: '标题' }])).toBe('content: 删除文章《标题》');
    expect(
      commitMessageFor([
        { postId: '1', kind: 'update', title: 'A' },
        { postId: '2', kind: 'create', title: 'B' },
      ]),
    ).toBe('content: 同步 2 篇来自云墨博客工作台的文章');
  });
});
