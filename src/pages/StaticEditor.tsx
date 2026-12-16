import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  ExternalLink,
  Globe2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useStaticStore } from '../store/staticStudio';
import { useStaticSyncAction } from '../hooks/useStaticSyncAction';
import { useToast } from '../components/Toast';
import { Button, IconButton } from '../components/Button';
import { LogoMark } from '../components/Brand';
import { StaticConflictCard } from '../components/StaticConflictCard';
import { ConfirmDialog } from '../components/Modal';
import { AiAssistDialog } from '../components/AiAssistDialog';
import { SitePreviewDialog } from '../components/SitePreviewDialog';
import { Pill } from '../components/StatusPill';
import { openExternal } from '../lib/native';
import { staticPageUrl } from '../lib/staticSite';
import { buildStaticPreviewDocument, currentPreviewTheme } from '../lib/sitePreview';
import { staticPendingInfo } from '../lib/staticSync';
import { relativeTime, formatDateTime } from '../lib/dates';
import { SITE_PAGES } from '../lib/workspaces';

export function StaticEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const page = useStaticStore((state) => state.pages.find((item) => item.id === id));
  const settings = useStaticStore((state) => state.settings);
  const syncing = useStaticStore((state) => state.syncing);
  const updatePage = useStaticStore((state) => state.updatePage);
  const flushNow = useStaticStore((state) => state.flushNow);
  const deletePage = useStaticStore((state) => state.deletePage);
  const restoreDeleted = useStaticStore((state) => state.restoreDeleted);
  const { run: sync } = useStaticSyncAction();
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiSelection, setAiSelection] = useState<{ start: number; end: number } | null>(null);
  const [sitePreviewOpen, setSitePreviewOpen] = useState(false);
  const contentRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    return () => {
      void useStaticStore.getState().flushNow();
    };
  }, []);

  useEffect(() => {
    setAiOpen(false);
    setAiSelection(null);
    setSitePreviewOpen(false);
  }, [id]);

  const pending = useMemo(() => (page ? staticPendingInfo(page) : null), [page]);

  useEffect(() => {
    const handleKeydown = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void useStaticStore.getState().flushNow();
        toast.success('已保存到本机');
      }
    };
    document.addEventListener('keydown', handleKeydown);
    return () => document.removeEventListener('keydown', handleKeydown);
  }, [toast]);

  if (!page) return <Navigate to={SITE_PAGES} replace />;

  const handleInsertTab = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Tab' || page.deleted) return;
    event.preventDefault();
    const element = event.currentTarget;
    const start = element.selectionStart;
    const end = element.selectionEnd;
    const next = `${page.content.slice(0, start)}  ${page.content.slice(end)}`;
    updatePage(page.id, next);
    window.requestAnimationFrame(() => {
      element.selectionStart = start + 2;
      element.selectionEnd = start + 2;
    });
  };

  const openAi = () => {
    const element = contentRef.current;
    if (!element) {
      setAiSelection(null);
      setAiOpen(true);
      return;
    }
    const start = Math.min(element.selectionStart, element.selectionEnd);
    const end = Math.max(element.selectionStart, element.selectionEnd);
    setAiSelection(start < end ? { start, end } : null);
    setAiOpen(true);
  };

  const applyAi = (value: string, range?: { start: number; end: number }) => {
    const current = useStaticStore.getState().pages.find((item) => item.id === page.id);
    if (!current) return;
    const next = range
      ? `${current.content.slice(0, range.start)}${value}${current.content.slice(range.end)}`
      : value;
    updatePage(page.id, next);
    window.requestAnimationFrame(() => {
      const element = contentRef.current;
      if (!element) return;
      const start = range ? range.start : 0;
      const end = range ? range.start + value.length : next.length;
      element.focus();
      element.setSelectionRange(Math.min(start, next.length), Math.min(end, next.length));
    });
  };

  const doDelete = async () => {
    setDeleting(true);
    try {
      await deletePage(page.id);
      toast.success('已标记删除', '下次同步时，GitHub 上的这个 HTML 文件会被移除。');
      setConfirmDelete(false);
      navigate(SITE_PAGES);
    } catch (error) {
      toast.error('删除失败', error instanceof Error ? error.message : '请稍后重试。');
    } finally {
      setDeleting(false);
    }
  };

  const restore = async () => {
    await restoreDeleted(page.id);
    toast.success('已恢复页面', '下次同步不会删除远端文件。');
  };

  return (
    <div className="editor-page static-editor-page">
      <header className="editor-topbar">
        <div className="editor-topbar__inner">
          <div className="editor-topbar__left">
            <button
              type="button"
              className="editor-brand"
              onClick={() => navigate(SITE_PAGES)}
              aria-label="回到个人站页面列表"
            >
              <LogoMark size={30} />
              <span>云墨个人站</span>
            </button>
            <span className="editor-topbar__divider" aria-hidden="true" />
            <IconButton label="返回页面列表" onClick={() => navigate(SITE_PAGES)}>
              <ArrowLeft size={19} />
            </IconButton>
            <div className="editor-topbar__title">
              <strong>{page.title}</strong>
              <span>{page.path}</span>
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
              disabled={page.deleted || !page.content.trim()}
              className="editor-ai-toggle"
              aria-label="AI 优化"
            >
              AI 优化
            </Button>
            <Button
              variant="secondary"
              icon={<RefreshCw size={16} className={syncing ? 'spin' : ''} />}
              onClick={sync}
              disabled={syncing}
            >
              {syncing ? '同步中…' : '同步'}
            </Button>
          </div>
        </div>
      </header>

      <div className="editor-shell static-editor-shell">
        <div className="static-editor-document editor-document">
          {page.deleted ? (
            <div className="deleted-banner" role="status">
              <TriangleAlert size={16} aria-hidden="true" />
              <span>这个页面已标记为待删除。同步前可以恢复它。</span>
              <Button variant="ghost" size="sm" icon={<RotateCcw size={14} />} onClick={() => void restore()}>
                恢复页面
              </Button>
            </div>
          ) : null}
          {page.conflict ? <StaticConflictCard page={page} /> : null}

          <div className="static-editor-head">
            <div>
              <div className="eyebrow">HTML PAGE</div>
              <h1>{page.title}</h1>
              {page.description ? <p>{page.description}</p> : null}
            </div>
            <div className="static-editor-head__actions">
              <Button
                variant="ghost"
                size="sm"
                icon={<ExternalLink size={14} />}
                onClick={() => openExternal(staticPageUrl(settings, page.path))}
              >
                打开线上页面
              </Button>
            </div>
          </div>

          <div className="static-editor-meta">
            <span className="static-editor-path"><Code2 size={14} aria-hidden="true" /> {page.path}</span>
            {page.conflict ? <Pill tone="danger">有冲突</Pill> : pending ? <Pill tone="warning" dot>{pending.label}</Pill> : page.remoteSha ? <Pill tone="success">已同步</Pill> : <Pill tone="neutral">仅本地</Pill>}
            <span>更新于 {relativeTime(page.updated)}</span>
            {page.lastSyncedAt ? <span>上次同步 {formatDateTime(page.lastSyncedAt)}</span> : null}
            {!page.deleted ? (
              <button type="button" className="text-link text-link--button static-editor-delete" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={13} /> 删除页面
              </button>
            ) : null}
          </div>

          <div className="static-editor-code-head">
            <span>HTML 源码</span>
            <span>{page.content.split('\n').length} 行 · {page.content.length.toLocaleString('zh-CN')} 字符</span>
          </div>
          <textarea
            ref={contentRef}
            className="static-source-editor"
            aria-label="HTML 源码"
            value={page.content}
            onChange={(event) => updatePage(page.id, event.target.value)}
            onKeyDown={handleInsertTab}
            onBlur={() => void flushNow()}
            disabled={page.deleted}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            wrap="off"
          />
          <p className="static-editor-hint">
            页面是手写的 HTML。直接修改文案、结构或内联样式；修改会先保存在本机，同步后 GitHub Pages 会重新发布。
          </p>
        </div>
      </div>

      <SitePreviewDialog
        open={sitePreviewOpen}
        onClose={() => setSitePreviewOpen(false)}
        title={page.title}
        siteName={settings.siteTitle}
        documentHtml={
          sitePreviewOpen
            ? buildStaticPreviewDocument({ page, settings, theme: currentPreviewTheme() })
            : ''
        }
        liveUrl={staticPageUrl(settings, page.path)}
      />

      <AiAssistDialog
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        kind="html"
        content={page.content}
        selection={aiSelection}
        settingsPath="/site/settings?focus=ai"
        onApply={applyAi}
      />

      <ConfirmDialog
        open={confirmDelete}
        title="删除这个页面？"
        description={`下次同步时，GitHub 上的 ${page.path} 会被删除。在同步前可以在同步中心撤销删除。`}
        confirmLabel="标记删除"
        tone="danger"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void doDelete()}
        loading={deleting}
      />
    </div>
  );
}
