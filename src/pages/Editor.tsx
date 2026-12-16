import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bold,
  CheckCircle2,
  Code2,
  Columns2,
  Eye,
  Globe2,
  Heading2,
  ImagePlus,
  Italic,
  KeyRound,
  Link2,
  List,
  ListOrdered,
  LoaderCircle,
  PencilLine,
  Quote,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useStudioStore } from '../store/studio';
import { useSyncAction } from '../hooks/useSyncAction';
import { useToast } from '../components/Toast';
import { Button, IconButton } from '../components/Button';
import { LogoMark } from '../components/Brand';
import { ConflictCard } from '../components/ConflictCard';
import { MarkdownPreview } from '../components/MarkdownPreview';
import { ImageDialog } from '../components/ImageDialog';
import { AiAssistDialog } from '../components/AiAssistDialog';
import { SitePreviewDialog } from '../components/SitePreviewDialog';
import { Modal, ConfirmDialog } from '../components/Modal';
import { TagInput } from '../components/TagInput';
import { FormField } from '../components/Form';
import { PostStatusPill, PostSyncPill } from '../components/StatusPill';
import type { Post } from '../types';
import { cn } from '../lib/cn';
import { countWords, readingMinutes, uniqueStrings } from '../lib/text';
import { relativeTime, formatDateTime } from '../lib/dates';
import { slugify, validateSlug } from '../lib/slug';
import { postTargetPath, siteHomeUrl } from '../lib/paths';
import { buildBlogPreviewDocument, currentPreviewTheme } from '../lib/sitePreview';

type EditorMode = 'edit' | 'preview' | 'split';

interface TextEdit {
  value: string;
  start: number;
  end: number;
}

function wrapText(content: string, start: number, end: number, before: string, after: string, placeholder: string): TextEdit {
  const selected = content.slice(start, end) || placeholder;
  const next = `${content.slice(0, start)}${before}${selected}${after}${content.slice(end)}`;
  const cursorStart = start + before.length;
  return { value: next, start: cursorStart, end: cursorStart + selected.length };
}

function prefixSelectedLines(content: string, start: number, end: number, prefix: string): TextEdit {
  const blockStart = start > 0 ? content.lastIndexOf('\n', start - 1) + 1 : 0;
  const lineEnd = content.indexOf('\n', end);
  const blockEnd = lineEnd === -1 ? content.length : lineEnd;
  const block = content.slice(blockStart, blockEnd);
  const lines = block.split('\n');
  const prefixed = lines.map((line) => `${prefix}${line}`).join('\n');
  const next = `${content.slice(0, blockStart)}${prefixed}${content.slice(blockEnd)}`;
  return { value: next, start: blockStart, end: blockStart + prefixed.length };
}

function insertBlock(content: string, start: number, end: number, block: string): TextEdit {
  const before = start > 0 && content[start - 1] !== '\n' ? '\n\n' : '';
  const after = end < content.length && content[end] !== '\n' ? '\n\n' : '\n';
  const inserted = `${before}${block}${after}`;
  const next = `${content.slice(0, start)}${inserted}${content.slice(end)}`;
  return { value: next, start: start + inserted.length, end: start + inserted.length };
}

export function Editor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const post = useStudioStore((state) => state.posts.find((item) => item.id === id));
  const posts = useStudioStore((state) => state.posts);
  const settings = useStudioStore((state) => state.settings);
  const token = useStudioStore((state) => state.token);
  const syncing = useStudioStore((state) => state.syncing);
  const updatePost = useStudioStore((state) => state.updatePost);
  const flushNow = useStudioStore((state) => state.flushNow);
  const { run: sync } = useSyncAction();
  const toast = useToast();

  const [mode, setMode] = useState<EditorMode>('edit');
  const [imageOpen, setImageOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiSelection, setAiSelection] = useState<{ start: number; end: number } | null>(null);
  const [sitePreviewOpen, setSitePreviewOpen] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<[number, number] | null>(null);
  const initialId = useRef(id);

  const suggestions = useMemo(
    () => ({
      tags: uniqueStrings(posts.flatMap((item) => item.tags)),
      categories: uniqueStrings(posts.flatMap((item) => item.categories)),
    }),
    [posts],
  );

  useEffect(() => {
    setMode('edit');
    setSettingsOpen(false);
    setImageOpen(false);
    setAiOpen(false);
    setAiSelection(null);
    setSitePreviewOpen(false);
  }, [id]);

  useEffect(() => {
    return () => {
      void useStudioStore.getState().flushNow();
    };
  }, []);

  useEffect(() => {
    const handleKeydown = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void flushNow();
        toast.success('已保存到本机');
      }
    };
    document.addEventListener('keydown', handleKeydown);
    return () => document.removeEventListener('keydown', handleKeydown);
  }, [flushNow, toast]);

  useEffect(() => {
    if (!post) return;
    const title = titleRef.current;
    if (title) {
      title.style.height = 'auto';
      title.style.height = `${title.scrollHeight}px`;
    }
  }, [post?.title]);

  useEffect(() => {
    if (!post || initialId.current !== post.id) return;
    if (post.title === '未命名草稿' && !post.content) {
      const timer = window.setTimeout(() => titleRef.current?.focus(), 80);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (!pendingSelection.current) return;
    const selection = pendingSelection.current;
    pendingSelection.current = null;
    const frame = window.requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(selection[0], selection[1]);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [post?.content, mode]);

  if (!post) {
    return (
      <div className="editor-missing">
        <LogoMark size={58} />
        <div className="eyebrow">NOT FOUND</div>
        <h1>这篇文章不在这里</h1>
        <p>它可能已经被删除，或者尚未从 GitHub 同步到本机。</p>
        <Button variant="primary" icon={<ArrowLeft size={16} />} onClick={() => navigate('/posts')}>
          返回文章列表
        </Button>
      </div>
    );
  }

  const words = countWords(post.content);
  const minutes = readingMinutes(words);
  const pending = post.dirty || post.deleted;
  const slugError = validateSlug(post.slug);

  const commitEdit = (edit: TextEdit) => {
    if (!id) return;
    updatePost(id, { content: edit.value });
    pendingSelection.current = [edit.start, edit.end];
  };

  const handleFormat = (kind: 'bold' | 'italic' | 'code' | 'heading' | 'quote' | 'bullets' | 'numbers' | 'link') => {
    const textarea = textareaRef.current;
    if (!textarea || !id) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const content = post.content;
    switch (kind) {
      case 'bold':
        commitEdit(wrapText(content, start, end, '**', '**', '粗体文字'));
        break;
      case 'italic':
        commitEdit(wrapText(content, start, end, '*', '*', '斜体文字'));
        break;
      case 'code':
        commitEdit(wrapText(content, start, end, '`', '`', 'code'));
        break;
      case 'heading':
        commitEdit(prefixSelectedLines(content, start, end, '## '));
        break;
      case 'quote':
        commitEdit(prefixSelectedLines(content, start, end, '> '));
        break;
      case 'bullets':
        commitEdit(prefixSelectedLines(content, start, end, '- '));
        break;
      case 'numbers':
        commitEdit(prefixSelectedLines(content, start, end, '1. '));
        break;
      case 'link': {
        const label = content.slice(start, end) || '链接文字';
        const url = 'https://';
        const inserted = `[${label}](${url})`;
        const next = `${content.slice(0, start)}${inserted}${content.slice(end)}`;
        const urlStart = start + label.length + 3;
        updatePost(id, { content: next });
        pendingSelection.current = [urlStart, urlStart + url.length];
        break;
      }
      default:
        break;
    }
  };

  const handleImageInsert = (markdown: string) => {
    if (!id) return;
    const textarea = textareaRef.current;
    const content = post.content;
    const start = textarea?.selectionStart ?? content.length;
    const end = textarea?.selectionEnd ?? content.length;
    commitEdit(insertBlock(content, start, end, markdown));
    setMode('edit');
  };

  const openAi = () => {
    const textarea = textareaRef.current;
    if (!textarea) {
      setAiSelection(null);
      setAiOpen(true);
      return;
    }
    const start = Math.min(textarea.selectionStart, textarea.selectionEnd);
    const end = Math.max(textarea.selectionStart, textarea.selectionEnd);
    setAiSelection(start < end ? { start, end } : null);
    setAiOpen(true);
  };

  const applyAi = (value: string, range?: { start: number; end: number }) => {
    if (!post) return;
    const current = useStudioStore.getState().posts.find((item) => item.id === post.id);
    if (!current) return;
    const next = range
      ? `${current.content.slice(0, range.start)}${value}${current.content.slice(range.end)}`
      : value;
    updatePost(post.id, { content: next });
    setMode('edit');
    pendingSelection.current = range
      ? [range.start, range.start + value.length]
      : [next.length, next.length];
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Tab') {
      const textarea = event.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      if (event.shiftKey) return;
      event.preventDefault();
      const next = `${post.content.slice(0, start)}  ${post.content.slice(end)}`;
      if (!id) return;
      updatePost(id, { content: next });
      pendingSelection.current = [start + 2, start + 2];
    } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void flushNow();
      toast.success('已保存到本机');
    }
  };

  const handleSync = async () => {
    if (!slugError.ok) {
      toast.error('文章文件名需要先修正', slugError.message);
      setSettingsOpen(true);
      return;
    }
    if (!token) {
      toast.info('先连接 GitHub 才能同步', '填写访问令牌后，就可以把本地修改提交并发布。');
      navigate('/settings?focus=token');
      return;
    }
    await flushNow();
    await sync();
  };

  const handleDeleteDone = () => {
    navigate('/posts');
  };

  const showEditor = mode === 'edit' || mode === 'split';
  const showPreview = mode === 'preview' || mode === 'split';

  return (
    <div className="editor-page">
      <header className="editor-topbar">
        <div className="editor-topbar__inner">
          <div className="editor-topbar__left">
            <button type="button" className="editor-brand" onClick={() => navigate('/')} aria-label="回到概览">
              <LogoMark size={30} />
              <span>云墨</span>
            </button>
            <span className="editor-topbar__divider" aria-hidden="true" />
            <IconButton label="返回文章列表" onClick={() => navigate('/posts')}>
              <ArrowLeft size={19} />
            </IconButton>
            <div className="editor-topbar__title">
              <strong>编辑文章</strong>
              <span>{pending ? '有尚未同步的修改' : '已与 GitHub 对齐'}</span>
            </div>
          </div>
          <div className="editor-topbar__right">
            <span className="autosave">
              <CheckCircle2 size={14} aria-hidden="true" />
              本地自动保存
            </span>
            <Button
              variant="ghost"
              icon={<Globe2 size={16} />}
              onClick={() => setSitePreviewOpen(true)}
              className="editor-site-preview"
              aria-label="预览网页"
            >
              预览网页
            </Button>
            <Button
              variant="ghost"
              icon={<Sparkles size={16} />}
              onClick={openAi}
              disabled={post.deleted || !post.content.trim()}
              className="editor-ai-toggle"
              aria-label="AI 优化"
            >
              AI 优化
            </Button>
            <Button
              variant="ghost"
              icon={<SlidersHorizontal size={16} />}
              onClick={() => setSettingsOpen(true)}
              className="editor-settings-toggle"
              aria-label="文章设置"
            >
              文章设置
            </Button>
            <Button
              variant={token ? 'primary' : 'secondary'}
              icon={syncing ? undefined : token ? <CloudUploadIcon /> : <KeyRound size={16} />}
              onClick={() => void handleSync()}
              disabled={syncing}
              loading={syncing}
            >
              {displaySyncLabel(token, syncing)}
            </Button>
          </div>
        </div>
      </header>

      {post.deleted ? (
        <div className="deleted-banner">
          <TriangleAlert size={16} aria-hidden="true" />
          <span>这篇文章已标记为删除，将在下次同步时从 GitHub 移除。</span>
        </div>
      ) : null}

      <div className="editor-shell">
        <div className="editor-layout">
          <section className="editor-document" aria-label="文章内容">
            <ConflictCard post={post} />
            <textarea
              ref={titleRef}
              className="editor-title"
              rows={1}
              value={post.title}
              onChange={(event) => {
                if (id) updatePost(id, { title: event.target.value });
              }}
              onFocus={(event) => {
                if (event.target.value === '未命名草稿') event.target.select();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  const textarea = textareaRef.current;
                  textarea?.focus();
                  textarea?.setSelectionRange(0, 0);
                }
              }}
              placeholder="文章标题"
              aria-label="文章标题"
              spellCheck={false}
            />

            <div className="editor-byline">
              <PostStatusPill post={post} />
              <PostSyncPill post={post} settings={settings} />
              <span>{formatDateTime(post.date)}</span>
              <span className="editor-byline__dot" aria-hidden="true">·</span>
              <span>更新于 {relativeTime(post.updated)}</span>
            </div>

            <div className="editor-tabs-row">
              <div className="segmented editor-tabs" role="tablist" aria-label="编辑模式">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'edit'}
                  className={mode === 'edit' ? 'is-active' : ''}
                  onClick={() => setMode('edit')}
                >
                  <PencilLine size={14} /> 编辑
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'preview'}
                  className={mode === 'preview' ? 'is-active' : ''}
                  onClick={() => setMode('preview')}
                >
                  <Eye size={14} /> 预览
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'split'}
                  className={cn('editor-tab--split', mode === 'split' && 'is-active')}
                  onClick={() => setMode('split')}
                >
                  <Columns2 size={14} /> 分栏
                </button>
              </div>
              <span className="editor-words">{words.toLocaleString('zh-CN')} 字 · 约 {minutes} 分钟</span>
            </div>

            {showEditor ? (
              <div className="editor-toolbar" role="toolbar" aria-label="Markdown 格式工具">
                <ToolbarButton label="粗体 (Ctrl+B)" onClick={() => handleFormat('bold')}>
                  <Bold size={16} />
                </ToolbarButton>
                <ToolbarButton label="斜体" onClick={() => handleFormat('italic')}>
                  <Italic size={16} />
                </ToolbarButton>
                <span className="editor-toolbar__sep" aria-hidden="true" />
                <ToolbarButton label="二级标题" onClick={() => handleFormat('heading')}>
                  <Heading2 size={17} />
                </ToolbarButton>
                <ToolbarButton label="引用" onClick={() => handleFormat('quote')}>
                  <Quote size={16} />
                </ToolbarButton>
                <span className="editor-toolbar__sep" aria-hidden="true" />
                <ToolbarButton label="无序列表" onClick={() => handleFormat('bullets')}>
                  <List size={17} />
                </ToolbarButton>
                <ToolbarButton label="有序列表" onClick={() => handleFormat('numbers')}>
                  <ListOrdered size={17} />
                </ToolbarButton>
                <ToolbarButton label="链接" onClick={() => handleFormat('link')}>
                  <Link2 size={16} />
                </ToolbarButton>
                <ToolbarButton label="插入图片" onClick={() => setImageOpen(true)}>
                  <ImagePlus size={17} />
                </ToolbarButton>
                <ToolbarButton label="行内代码" onClick={() => handleFormat('code')}>
                  <Code2 size={17} />
                </ToolbarButton>
              </div>
            ) : null}

            <div className={cn('editor-surface', mode === 'split' && 'editor-surface--split')}>
              {showEditor ? (
                <textarea
                  ref={textareaRef}
                  className="editor-textarea"
                  value={post.content}
                  onChange={(event) => {
                    if (id) updatePost(id, { content: event.target.value });
                  }}
                  onKeyDown={handleTextareaKeyDown}
                  placeholder="从这里开始写……"
                  aria-label="Markdown 正文"
                  spellCheck={false}
                />
              ) : null}
              {showPreview ? (
                <div className="editor-preview">
                  <MarkdownPreview source={post.content} settings={settings} emptyText="正文还是空的。切换到「编辑」，写下第一句话。" />
                </div>
              ) : null}
            </div>

            <div className="editor-footer-note">
              <span>Markdown 语法 · 图片会上传到 {settings.imagesDir}</span>
              <span>草稿与发布后都需要同步到 GitHub 才会更新站点。</span>
            </div>
          </section>

          <aside className="editor-side">
            <PostSettingsPanel post={post} suggestions={suggestions} onDeleted={handleDeleteDone} />
          </aside>
        </div>
      </div>

      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        variant="sheet"
        size="md"
        title="文章设置"
      >
        <PostSettingsPanel
          post={post}
          suggestions={suggestions}
          onDeleted={() => {
            setSettingsOpen(false);
            handleDeleteDone();
          }}
        />
      </Modal>

      <ImageDialog
        open={imageOpen}
        onClose={() => setImageOpen(false)}
        postSlug={post.slug}
        onInsert={handleImageInsert}
      />

      <SitePreviewDialog
        open={sitePreviewOpen}
        onClose={() => setSitePreviewOpen(false)}
        title={post.title}
        siteName={settings.siteTitle}
        documentHtml={
          sitePreviewOpen
            ? buildBlogPreviewDocument({ post, settings, theme: currentPreviewTheme() })
            : ''
        }
        liveUrl={siteHomeUrl(settings)}
      />

      <AiAssistDialog
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        kind="markdown"
        content={post.content}
        selection={aiSelection}
        settingsPath="/settings?focus=ai"
        onApply={applyAi}
      />

    </div>
  );
}

function displaySyncLabel(token: string | null, syncing: boolean): string {
  if (syncing) return '同步中…';
  if (!token) return '连接 GitHub';
  return '同步到博客';
}

function CloudUploadIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 13v8" />
      <path d="m8 17 4-4 4 4" />
      <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
    </svg>
  );
}

function ToolbarButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="toolbar-btn" aria-label={label} title={label} onClick={onClick}>
      {children}
    </button>
  );
}

function PostSettingsPanel({
  post,
  suggestions,
  onDeleted,
}: {
  post: Post;
  suggestions: { tags: string[]; categories: string[] };
  onDeleted: () => void;
}) {
  const updatePost = useStudioStore((state) => state.updatePost);
  const deletePost = useStudioStore((state) => state.deletePost);
  const settings = useStudioStore((state) => state.settings);
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const slugValidation = validateSlug(post.slug);
  const targetPath = postTargetPath(post, settings);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deletePost(post.id);
      toast.success(
        post.remotePath ? '文章已删除' : '文章已移除',
        post.remotePath ? '下次同步时会从 GitHub 删除对应的文件，可在同步中心撤销。' : '这篇文章只存在于本地。',
      );
      setConfirmDelete(false);
      onDeleted();
    } catch (error) {
      toast.error('删除失败', error instanceof Error ? error.message : '请稍后重试。');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="post-settings">
      <div className="post-settings__section">
        <div className="side-heading">发布状态</div>
        <div className="segmented segmented--full" role="tablist" aria-label="发布状态">
          <button
            type="button"
            role="tab"
            aria-selected={post.status === 'draft'}
            className={post.status === 'draft' ? 'is-active' : ''}
            onClick={() => updatePost(post.id, { status: 'draft' })}
          >
            草稿
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={post.status === 'published'}
            className={post.status === 'published' ? 'is-active' : ''}
            onClick={() => updatePost(post.id, { status: 'published' })}
          >
            已发布
          </button>
        </div>
        <p className="side-hint">
          草稿写入 <code>{settings.draftsDir}</code>，发布后写入 <code>{settings.postsDir}</code>。同步后 GitHub Actions 才会生成页面。
        </p>
      </div>

      <div className="post-settings__section">
        <div className="side-heading">文章信息</div>
        <FormField label="发布日期" htmlFor="editor-date">
          <input
            id="editor-date"
            type="datetime-local"
            className="input"
            value={post.date}
            onChange={(event) => updatePost(post.id, { date: event.target.value })}
          />
        </FormField>
        <FormField
          label="文件名"
          htmlFor="editor-slug"
          error={!slugValidation.ok ? slugValidation.message : undefined}
          hint={
            post.slugManual
              ? '文件名为 {slug}.md。手动修改后不会再随标题变化。'
              : '会自动跟随标题生成拼音文件名。'
          }
        >
          <div className="slug-row">
            <input
              id="editor-slug"
              className="input"
              value={post.slug}
              onChange={(event) => updatePost(post.id, { slug: event.target.value, slugManual: true })}
              spellCheck={false}
              autoCapitalize="none"
              aria-invalid={!slugValidation.ok}
            />
            <Button
              variant="ghost"
              size="sm"
              icon={<Sparkles size={14} />}
              onClick={() => {
                const candidate = slugify(post.title);
                if (!candidate) {
                  toast.info('先填写文章标题');
                  return;
                }
                updatePost(post.id, { slug: candidate, slugManual: false });
              }}
            >
              按标题生成
            </Button>
          </div>
        </FormField>
        <p className="side-hint">
          远端目标：<code>{targetPath}</code>
          {post.remotePath && post.remotePath !== targetPath ? '（同步时会移动远端文件）' : ''}
        </p>
        <FormField label="摘要" htmlFor="editor-description">
          <textarea
            id="editor-description"
            className="input input--textarea"
            rows={3}
            value={post.description}
            onChange={(event) => updatePost(post.id, { description: event.target.value })}
            placeholder="显示在文章列表与搜索结果中，留空则自动截取正文。"
          />
        </FormField>
        <FormField label="分类" htmlFor="editor-categories">
          <TagInput
            id="editor-categories"
            label="分类"
            values={post.categories}
            onChange={(values) => updatePost(post.id, { categories: values })}
            suggestions={suggestions.categories}
            placeholder="输入分类后按回车"
          />
        </FormField>
        <FormField label="标签" htmlFor="editor-tags">
          <TagInput
            id="editor-tags"
            label="标签"
            values={post.tags}
            onChange={(values) => updatePost(post.id, { tags: values })}
            suggestions={suggestions.tags}
            placeholder="输入标签后按回车"
          />
        </FormField>
      </div>

      <div className="post-settings__section">
        <div className="side-heading">同步信息</div>
        <dl className="side-info">
          <div>
            <dt>当前状态</dt>
            <dd><PostSyncPill post={post} settings={settings} /></dd>
          </div>
          <div>
            <dt>远端文件</dt>
            <dd><code>{post.remotePath ?? '尚未同步'}</code></dd>
          </div>
          <div>
            <dt>最后同步</dt>
            <dd>{post.lastSyncedAt ? formatDateTime(post.lastSyncedAt) : '—'}</dd>
          </div>
        </dl>
      </div>

      <button type="button" className="danger-link" onClick={() => setConfirmDelete(true)}>
        <Trash2 size={15} /> 删除这篇文章
      </button>

      <ConfirmDialog
        open={confirmDelete}
        title="删除这篇文章？"
        description={
          post.remotePath
            ? '本地会立即隐藏这篇文章，GitHub 上的文件会在下次同步时删除。你可以在同步中心撤销这次删除。'
            : '这篇文章只保存在本机，删除后无法恢复。'
        }
        confirmLabel="删除"
        tone="danger"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void handleDelete()}
        loading={deleting}
      />
    </div>
  );
}
