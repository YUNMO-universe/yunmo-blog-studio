import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileCode2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  Settings,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { FormField } from './Form';
import { TagInput } from './TagInput';
import { MarkdownPreview } from './MarkdownPreview';
import { useToast } from './Toast';
import { useImportDialogStore, type ImportContentTarget } from '../store/importDialog';
import { useStudioStore } from '../store/studio';
import { useStaticStore } from '../store/staticStudio';
import {
  AI_GENERATE_STYLE_LABELS,
  generateDraftFromLocalFiles,
  readAiConfig,
  type AiGeneratedDraft,
  type AiGenerateLength,
  type AiGenerateSiteKind,
  type AiGenerateStyle,
} from '../lib/ai';
import { secureStore } from '../lib/secureStore';
import {
  fileKindLabel,
  formatFileSize,
  pickLocalSources,
  scanDroppedDataTransfer,
  totalSourceChars,
  type LocalScanResult,
  type LocalSkippedItem,
  type LocalSourceFile,
} from '../lib/localFiles';
import { normalizeDir } from '../lib/paths';
import { slugify } from '../lib/slug';
import { validateNewStaticPath } from '../lib/staticSite';
import { sanitizeGeneratedHtml } from '../lib/markdown';
import { countWords } from '../lib/text';
import { cn } from '../lib/cn';

type Step = 'source' | 'options' | 'result';
type BlogLocation = 'draft' | 'published';
type SiteLocation = 'page' | 'note' | 'custom';

const STYLE_VALUES: AiGenerateStyle[] = ['auto', 'tutorial', 'essay', 'opinion', 'news', 'summary'];
const LENGTH_OPTIONS: { value: AiGenerateLength; label: string }[] = [
  { value: 'short', label: '短篇' },
  { value: 'medium', label: '中篇' },
  { value: 'long', label: '长篇' },
];
const STEP_ITEMS: { key: Step; label: string }[] = [
  { key: 'source', label: '选择文件' },
  { key: 'options', label: '生成设置' },
  { key: 'result', label: '审阅保存' },
];

function initialSelection(files: LocalSourceFile[]): Set<string> {
  const readable = files.filter((file) => file.kind === 'text' || file.kind === 'document').map((file) => file.id);
  return new Set(readable.length ? readable : files.map((file) => file.id));
}

export function LocalImportDialog() {
  const navigate = useNavigate();
  const toast = useToast();
  const open = useImportDialogStore((state) => state.open);
  const target = useImportDialogStore((state) => state.target);
  const closeImport = useImportDialogStore((state) => state.closeImport);
  const setTarget = useImportDialogStore((state) => state.setTarget);

  const blogSettings = useStudioStore((state) => state.settings);
  const siteSettings = useStaticStore((state) => state.settings);

  const controllerRef = useRef<AbortController | null>(null);
  const stepTimerRef = useRef<number | null>(null);
  const dragDepthRef = useRef(0);

  const [step, setStep] = useState<Step>('source');
  const [files, setFiles] = useState<LocalSourceFile[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [skipped, setSkipped] = useState<LocalSkippedItem[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);
  const [limitReached, setLimitReached] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const [blogLocation, setBlogLocation] = useState<BlogLocation>('draft');
  const [siteLocation, setSiteLocation] = useState<SiteLocation>('note');
  const [customDir, setCustomDir] = useState('');
  const [style, setStyle] = useState<AiGenerateStyle>('auto');
  const [length, setLength] = useState<AiGenerateLength>('medium');
  const [instructions, setInstructions] = useState('');

  const [aiConfigured, setAiConfigured] = useState(false);
  const [aiChecking, setAiChecking] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [draft, setDraft] = useState<AiGeneratedDraft | null>(null);
  const [draftTarget, setDraftTarget] = useState<ImportContentTarget>('blog');
  const [draftSiteKind, setDraftSiteKind] = useState<AiGenerateSiteKind>('note');
  const [contentMode, setContentMode] = useState<'edit' | 'preview'>('edit');
  const [slugInput, setSlugInput] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      controllerRef.current?.abort();
      return;
    }
    setStep('source');
    setFiles([]);
    setSelectedIds(new Set());
    setSkipped([]);
    setSkippedCount(0);
    setLimitReached(false);
    setScanning(false);
    setDragOver(false);
    setScanError(null);
    setBlogLocation('draft');
    setSiteLocation('note');
    setCustomDir('');
    setStyle('auto');
    setLength('medium');
    setInstructions('');
    setGenerating(false);
    setGenError(null);
    setDraft(null);
    setDraftTarget(target);
    setDraftSiteKind('note');
    setContentMode('edit');
    setSlugInput('');
    setSlugTouched(false);
    setSaving(false);
    setSaveError(null);
    dragDepthRef.current = 0;
    // The dialog resets once each time it opens; target is read at open time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (target === 'blog' && !useStudioStore.getState().ready) void useStudioStore.getState().init();
    if (target === 'site' && !useStaticStore.getState().ready) void useStaticStore.getState().init();
  }, [open, target]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setAiChecking(true);
    const config = readAiConfig();
    void secureStore.ai
      .read()
      .then((key) => {
        if (!active) return;
        setAiConfigured(
          Boolean(config.baseUrl.trim() && config.model.trim() && (key || config.provider === 'custom')),
        );
      })
      .catch(() => {
        if (active) setAiConfigured(false);
      })
      .finally(() => {
        if (!active) return;
        setAiChecking(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
      if (stepTimerRef.current) window.clearTimeout(stepTimerRef.current);
    };
  }, []);

  const handleClose = useCallback(() => {
    if (saving) return;
    controllerRef.current?.abort();
    closeImport();
  }, [closeImport, saving]);

  const applyScan = (result: LocalScanResult) => {
    if (result.canceled) return;
    setFiles(result.files);
    setSelectedIds(initialSelection(result.files));
    setSkipped(result.skipped);
    setSkippedCount(result.skippedCount);
    setLimitReached(result.limitReached);
    setScanError(result.files.length ? null : '没有找到可解析的文件，请检查文件类型或换一个文件夹。');
  };

  const handlePick = async (mode: 'files' | 'folder') => {
    if (scanning || generating) return;
    setScanError(null);
    setScanning(true);
    try {
      const result = await pickLocalSources(mode);
      applyScan(result);
    } catch (error) {
      setScanError(error instanceof Error ? error.message : '读取本地文件失败，请重试。');
    } finally {
      setScanning(false);
    }
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current += 1;
    if (!scanning && !generating) setDragOver(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragOver(false);
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setDragOver(false);
    if (scanning || generating) return;
    const transfer = event.dataTransfer;
    if (!transfer) return;
    setScanError(null);
    setScanning(true);
    try {
      const result = await scanDroppedDataTransfer(transfer);
      applyScan(result);
    } catch (error) {
      setScanError(error instanceof Error ? error.message : '读取拖入的文件失败，请重试。');
    } finally {
      setScanning(false);
    }
  };

  const selectedFiles = useMemo(
    () => files.filter((file) => selectedIds.has(file.id)),
    [files, selectedIds],
  );
  const selectedTextFiles = selectedFiles.filter((file) => file.kind !== 'image' && Boolean(file.content?.trim()));
  const hasTextSource = selectedTextFiles.length > 0;
  const selectedChars = useMemo(() => totalSourceChars(files, selectedIds), [files, selectedIds]);
  const selectedImages = selectedFiles.filter((file) => file.kind === 'image');
  const allSelected = files.length > 0 && selectedFiles.length === files.length;

  const toggleFile = (id: string) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds(allSelected ? new Set() : new Set(files.map((file) => file.id)));
  };

  const removeFile = (id: string) => {
    setFiles((previous) => previous.filter((file) => file.id !== id));
    setSelectedIds((previous) => {
      const next = new Set(previous);
      next.delete(id);
      return next;
    });
  };

  const normalizedNotesDir = normalizeDir(siteSettings.notesDir);
  const siteDir =
    siteLocation === 'note'
      ? normalizedNotesDir
      : siteLocation === 'custom'
        ? normalizeDir(customDir)
        : '';
  const autoSlug = draft ? slugify(draft.title) : '';
  const displaySlug = slugTouched ? slugInput : autoSlug;
  const finalSlug = slugify(displaySlug);
  const sitePath = finalSlug ? `${siteDir ? `${siteDir}/` : ''}${finalSlug}.html` : '';
  const blogDir = blogLocation === 'draft' ? blogSettings.draftsDir : blogSettings.postsDir;
  const blogPath = `${blogDir}/${autoSlug || 'draft-…'}.md`;

  const goSettings = () => {
    const settingsTarget = step === 'result' ? draftTarget : target;
    handleClose();
    navigate(settingsTarget === 'site' ? '/site/settings?focus=ai' : '/settings?focus=ai');
  };

  const runGenerate = async () => {
    if (!hasTextSource) {
      setGenError('请至少勾选一个可解析的文本文件（Markdown、TXT、HTML、DOCX 等）。');
      return;
    }
    if (!aiConfigured) {
      setGenError('尚未配置 AI 服务，请先到「设置 → AI 辅助」填写服务地址、模型与 API Key。');
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setGenerating(true);
    setGenError(null);
    setSaveError(null);
    const generateTarget = step === 'result' ? draftTarget : target;
    const generateSiteKind: AiGenerateSiteKind =
      step === 'result' ? draftSiteKind : siteLocation === 'note' ? 'note' : 'page';
    try {
      const result = await generateDraftFromLocalFiles(
        {
          target: generateTarget,
          siteKind: generateSiteKind,
          files: selectedFiles.map((file) => ({
            name: file.name,
            relativePath: file.relativePath,
            kind: file.kind,
            content: file.content,
            truncated: file.truncated,
          })),
          style,
          length,
          instructions,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setDraft(result);
      setDraftTarget(generateTarget);
      setDraftSiteKind(generateSiteKind);
      setSlugInput(slugify(result.title));
      setSlugTouched(false);
      setContentMode('edit');
      setStep('result');
    } catch (error) {
      if (controller.signal.aborted) return;
      setGenError(error instanceof Error ? error.message : 'AI 解析失败，请稍后重试。');
    } finally {
      if (!controller.signal.aborted) setGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaveError(null);
    const title = draft.title.trim();
    const description = draft.description.trim();
    const content = draft.content.trim();
    if (!title) {
      setSaveError('请填写标题。');
      return;
    }
    if (!content) {
      setSaveError('正文不能为空。');
      return;
    }
    if (draftTarget === 'site') {
      if (siteLocation === 'custom' && !normalizeDir(customDir)) {
        setSaveError('请返回设置填写自定义目录。');
        return;
      }
      if (!finalSlug) {
        setSaveError('请填写文件名，或换一个能生成文件名的标题。');
        return;
      }
      if (!sitePath) {
        setSaveError('无法生成文件路径。');
        return;
      }
      const invalid = validateNewStaticPath(sitePath, useStaticStore.getState().pages);
      if (invalid) {
        setSaveError(invalid);
        return;
      }
    }
    setSaving(true);
    try {
      if (draftTarget === 'blog') {
        if (!useStudioStore.getState().ready) await useStudioStore.getState().init();
        if (!useStudioStore.getState().ready) throw new Error(useStudioStore.getState().bootError || '博客还未准备好。');
        const post = await useStudioStore.getState().createPost({
          title,
          status: blogLocation,
          description,
          content,
          tags: draft.tags,
          categories: draft.categories,
        });
        closeImport();
        navigate(`/posts/${post.id}`);
        toast.success('已从本地文件生成文章', `${blogLocation === 'draft' ? '草稿' : '已发布文章'} · ${post.slug}`);
      } else {
        if (!useStaticStore.getState().ready) await useStaticStore.getState().init();
        if (!useStaticStore.getState().ready) throw new Error(useStaticStore.getState().bootError || '个人站还未准备好。');
        const bodyHtml = sanitizeGeneratedHtml(content);
        if (!bodyHtml.trim()) throw new Error('生成的 HTML 正文为空或包含不安全内容，请检查正文。');
        const page = await useStaticStore.getState().createPage({ path: sitePath, title, description, bodyHtml });
        closeImport();
        navigate(`/site/pages/${page.id}`);
        toast.success('已从本地文件生成个人站页面', `文件路径：${page.path}`);
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '保存失败，请稍后重试。');
    } finally {
      setSaving(false);
    }
  };

  const stepIndex = STEP_ITEMS.findIndex((item) => item.key === step);

  const footer =
    step === 'source' ? (
      <>
        <Button variant="ghost" onClick={handleClose} disabled={saving || generating}>取消</Button>
        <Button
          variant="primary"
          icon={<ArrowRight size={16} />}
          disabled={!hasTextSource || scanning}
          onClick={() => {
            setGenError(null);
            setStep('options');
          }}
        >
          下一步：设置生成
        </Button>
      </>
    ) : step === 'options' ? (
      <>
        <Button
          variant="ghost"
          icon={<ArrowLeft size={16} />}
          onClick={() => {
            setGenError(null);
            setStep('source');
          }}
          disabled={generating}
        >
          上一步
        </Button>
        <Button
          variant="primary"
          icon={<Sparkles size={16} />}
          loading={generating}
          disabled={!hasTextSource || !aiConfigured || aiChecking}
          onClick={() => void runGenerate()}
        >
          {generating ? 'AI 正在解析…' : 'AI 解析并生成'}
        </Button>
      </>
    ) : (
      <>
        <Button
          variant="ghost"
          icon={<ArrowLeft size={16} />}
          onClick={() => {
            setSaveError(null);
            setGenError(null);
            setStep('options');
          }}
          disabled={generating || saving}
        >
          返回设置
        </Button>
        <Button
          variant="secondary"
          icon={<RefreshCw size={15} />}
          loading={generating}
          disabled={saving || !aiConfigured || !hasTextSource}
          onClick={() => void runGenerate()}
        >
          重新生成
        </Button>
        <Button
          variant="primary"
          icon={<Check size={16} />}
          loading={saving}
          disabled={generating || !draft}
          onClick={() => void handleSave()}
        >
          {draftTarget === 'blog'
            ? blogLocation === 'draft'
              ? '保存为草稿'
              : '保存为已发布文章'
            : '创建个人站页面'}
        </Button>
      </>
    );

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="从本地文件生成"
      description="选择电脑上的文件或整个文件夹，由 AI 解析素材并生成博客文章或个人站内容；结果会先进入审阅，再保存到本机。"
      size="lg"
      footer={footer}
      className="import-modal"
    >
      <div className="import-dialog">
        <ol className="import-steps" aria-label="生成步骤">
          {STEP_ITEMS.map((item, index) => (
            <li
              key={item.key}
              className={cn(
                'import-step',
                index === stepIndex && 'is-active',
                index < stepIndex && 'is-done',
              )}
              aria-current={index === stepIndex ? 'step' : undefined}
            >
              <span className="import-step__dot">{index < stepIndex ? <Check size={12} /> : index + 1}</span>
              <span>{item.label}</span>
            </li>
          ))}
        </ol>

        {step === 'source' ? (
          <div className="import-source">
            <div
              className={cn('import-drop', dragOver && 'is-over', scanning && 'is-busy')}
              onDragEnter={handleDragEnter}
              onDragOver={(event) => {
                event.preventDefault();
                if (!scanning && !generating) setDragOver(true);
              }}
              onDragLeave={handleDragLeave}
              onDrop={(event) => void handleDrop(event)}
            >
              <span className="import-drop__icon">
                {scanning ? <LoaderCircle size={26} className="spin" /> : <UploadCloud size={26} />}
              </span>
              <strong>{scanning ? '正在读取本地文件…' : '把文件或文件夹拖到这里'}</strong>
              <p>
                支持 Markdown、TXT、HTML、JSON、CSV、常见代码文本、DOCX 与图片素材。
                桌面端可直接选择整个文件夹，文件只在本机读取。
              </p>
              <div className="import-drop__actions">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<FileText size={15} />}
                  disabled={scanning || generating}
                  onClick={() => void handlePick('files')}
                >
                  选择文件
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<FolderOpen size={15} />}
                  disabled={scanning || generating}
                  onClick={() => void handlePick('folder')}
                >
                  选择文件夹
                </Button>
              </div>
              <small>会自动跳过隐藏文件、密钥/证书、node_modules、.git 等目录；单个文件过大时会按上限截断。</small>
            </div>

            {scanError ? <div className="form-error import-error" role="alert">{scanError}</div> : null}

            {files.length ? (
              <div className="import-files">
                <div className="import-files__head">
                  <div>
                    <strong>已读取 {files.length} 个文件</strong>
                    <span>
                      已选 {selectedFiles.length} 个 · 可解析文本 {selectedChars.toLocaleString('zh-CN')} 字符
                    </span>
                  </div>
                  <div className="import-files__tools">
                    <button type="button" className="text-link text-link--button" onClick={toggleAll}>
                      {allSelected ? '取消全选' : '全选'}
                    </button>
                    <button
                      type="button"
                      className="text-link text-link--button"
                      onClick={() => {
                        setFiles([]);
                        setSelectedIds(new Set());
                        setSkipped([]);
                        setSkippedCount(0);
                        setLimitReached(false);
                        setScanError(null);
                      }}
                    >
                      清空
                    </button>
                  </div>
                </div>
                <ul className="import-file-list">
                  {files.map((file) => {
                    const checked = selectedIds.has(file.id);
                    return (
                      <li key={file.id} className={cn('import-file', checked && 'is-checked')}>
                        <label className="import-file__main">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleFile(file.id)}
                            aria-label={`选择 ${file.relativePath}`}
                          />
                          <span className="import-file__icon" aria-hidden="true">
                            {file.dataUrl ? (
                              <img src={file.dataUrl} alt="" />
                            ) : file.kind === 'image' ? (
                              <ImageIcon size={16} />
                            ) : file.kind === 'document' ? (
                              <FileText size={16} />
                            ) : (
                              <FileCode2 size={16} />
                            )}
                          </span>
                          <span className="import-file__info">
                            <strong title={file.relativePath}>{file.relativePath}</strong>
                            <small>
                              {fileKindLabel(file)} · {formatFileSize(file.size)}
                              {file.kind === 'image'
                                ? ' · 仅记录文件名，不解析图片内容'
                                : file.content
                                  ? ` · ${file.content.length.toLocaleString('zh-CN')} 字符${file.truncated ? '（已截断）' : ''}`
                                  : ' · 空文件'}
                            </small>
                          </span>
                        </label>
                        <button
                          type="button"
                          className="icon-btn icon-btn--sm icon-btn--ghost"
                          aria-label={`移除 ${file.relativePath}`}
                          onClick={() => removeFile(file.id)}
                        >
                          <X size={14} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {skippedCount > 0 ? (
              <div className="import-skipped">
                <strong>已跳过 {skippedCount} 项</strong>
                <span>
                  {skipped.slice(0, 4).map((item) => `${item.name}（${item.reason}）`).join('；')}
                  {skippedCount > 4 ? ` 等 ${skippedCount} 项` : ''}
                </span>
              </div>
            ) : null}
            {limitReached ? (
              <p className="form-field__hint">文件数量较多，本次最多读取前 120 个文件。可以缩小文件夹范围后再试。</p>
            ) : null}
            {selectedImages.length && hasTextSource ? (
              <p className="form-field__hint">已勾选 {selectedImages.length} 张图片：AI 只会参考文件名，不会识别图片像素内容。</p>
            ) : null}
            {!hasTextSource && files.length ? (
              <p className="form-field__hint">当前勾选的文件里没有可解析的文本，请勾选 Markdown、TXT、HTML、DOCX 等文档文件。</p>
            ) : null}
          </div>
        ) : null}

        {step === 'options' ? (
          <div className="import-options">
            {aiChecking ? (
              <div className="import-loading">
                <LoaderCircle size={18} className="spin" aria-hidden="true" />
                <span>正在检查 AI 服务配置…</span>
              </div>
            ) : !aiConfigured ? (
              <div className="ai-config-missing import-config-missing">
                <LockKeyhole size={20} aria-hidden="true" />
                <div>
                  <strong>还没有配置 AI 服务</strong>
                  <p>本地解析需要先在「AI 辅助」中填写服务地址、模型与 API Key。只有点击生成后，所选文件的文本才会发送给你配置的服务。</p>
                </div>
                <Button variant="primary" size="sm" icon={<Settings size={15} />} onClick={goSettings}>
                  去设置 AI 辅助
                </Button>
              </div>
            ) : null}

            <div className="import-options__section">
              <div className="form-field__label">生成到哪里</div>
              <div className="segmented segmented--full" role="group" aria-label="目标站点">
                <button
                  type="button"
                  className={target === 'blog' ? 'is-active' : ''}
                  aria-pressed={target === 'blog'}
                  onClick={() => setTarget('blog')}
                >
                  <FileText size={14} /> 博客文章
                </button>
                <button
                  type="button"
                  className={target === 'site' ? 'is-active' : ''}
                  aria-pressed={target === 'site'}
                  onClick={() => setTarget('site')}
                >
                  <FileCode2 size={14} /> 个人站内容
                </button>
              </div>
            </div>

            <div className="import-options__section">
              <div className="form-field__label">放在哪个位置</div>
              {target === 'blog' ? (
                <>
                  <div className="segmented segmented--full" role="group" aria-label="博客位置">
                    <button
                      type="button"
                      className={blogLocation === 'draft' ? 'is-active' : ''}
                      aria-pressed={blogLocation === 'draft'}
                      onClick={() => setBlogLocation('draft')}
                    >
                      草稿
                    </button>
                    <button
                      type="button"
                      className={blogLocation === 'published' ? 'is-active' : ''}
                      aria-pressed={blogLocation === 'published'}
                      onClick={() => setBlogLocation('published')}
                    >
                      已发布
                    </button>
                  </div>
                  <p className="form-field__hint">
                    草稿写入 {blogSettings.draftsDir}，已发布写入 {blogSettings.postsDir}；保存后仍可在编辑器继续修改。
                  </p>
                </>
              ) : (
                <>
                  <div className="segmented segmented--full" role="group" aria-label="个人站位置">
                    <button
                      type="button"
                      className={siteLocation === 'note' ? 'is-active' : ''}
                      aria-pressed={siteLocation === 'note'}
                      onClick={() => setSiteLocation('note')}
                    >
                      手记
                    </button>
                    <button
                      type="button"
                      className={siteLocation === 'page' ? 'is-active' : ''}
                      aria-pressed={siteLocation === 'page'}
                      onClick={() => setSiteLocation('page')}
                    >
                      站点页面
                    </button>
                    <button
                      type="button"
                      className={siteLocation === 'custom' ? 'is-active' : ''}
                      aria-pressed={siteLocation === 'custom'}
                      onClick={() => setSiteLocation('custom')}
                    >
                      自定义目录
                    </button>
                  </div>
                  {siteLocation === 'custom' ? (
                    <input
                      className="input"
                      value={customDir}
                      onChange={(event) => setCustomDir(event.target.value)}
                      placeholder="例如 journal"
                      aria-label="自定义目录"
                      spellCheck={false}
                    />
                  ) : null}
                  <p className="form-field__hint">
                    {siteLocation === 'note'
                      ? `写入 ${normalizedNotesDir}/，复用现有手记页头与样式。`
                      : siteLocation === 'page'
                        ? '写入仓库根目录，复用现有站点页面模板。'
                        : '写入指定的仓库目录，目录不要以斜杠开头。'}
                  </p>
                </>
              )}
            </div>

            <div className="form-grid form-grid--2">
              <FormField label="写作风格" htmlFor="import-style">
                <select
                  id="import-style"
                  className="input"
                  value={style}
                  onChange={(event) => setStyle(event.target.value as AiGenerateStyle)}
                >
                  {STYLE_VALUES.map((value) => (
                    <option key={value} value={value}>
                      {AI_GENERATE_STYLE_LABELS[value]}
                    </option>
                  ))}
                </select>
              </FormField>
              <div className="form-field">
                <div className="form-field__label">篇幅</div>
                <div className="segmented segmented--full" role="group" aria-label="篇幅">
                  {LENGTH_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={length === option.value ? 'is-active' : ''}
                      aria-pressed={length === option.value}
                      onClick={() => setLength(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <FormField label="补充要求（可选）" htmlFor="import-instructions" hint="例如：保留技术细节、用第一人称、突出结论、不要提到某部分内容。">
              <textarea
                id="import-instructions"
                className="input input--textarea"
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                placeholder="告诉 AI 你希望如何组织这篇内容…"
                rows={3}
              />
            </FormField>

            <div className="settings-note settings-note--quiet import-options__note">
              <Sparkles size={15} aria-hidden="true" />
              <p>
                将解析已勾选的 {selectedTextFiles.length} 个文本文件（约 {selectedChars.toLocaleString('zh-CN')} 字符），生成
                {target === 'blog' ? '一篇博客文章草稿' : siteLocation === 'note' ? '一篇个人站手记' : '一个个人站页面'}。
                素材文本会发送到你配置的 AI 服务，不会上传本地原文件。
              </p>
            </div>

            {genError ? <div className="form-error import-error" role="alert">{genError}</div> : null}
          </div>
        ) : null}

        {step === 'result' && draft ? (
          <div className="import-result">
            <div className="import-result__summary">
              <span>
                目标：{draftTarget === 'blog' ? '博客文章' : draftSiteKind === 'note' ? '个人站手记' : '个人站页面'}
              </span>
              <span>
                素材：{selectedTextFiles.length} 个文本文件 · {selectedChars.toLocaleString('zh-CN')} 字符
              </span>
            </div>

            <FormField label="标题" htmlFor="import-result-title">
              <input
                id="import-result-title"
                className="input"
                value={draft.title}
                onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                data-autofocus
              />
            </FormField>

            <FormField
              label={draftTarget === 'blog' ? '摘要' : '页面摘要'}
              htmlFor="import-result-description"
              hint={draftTarget === 'blog' ? '写入文章 front matter 的 description，用于列表与 SEO。' : '写入页面 meta description 与列表摘要。'}
            >
              <input
                id="import-result-description"
                className="input"
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              />
            </FormField>

            {draftTarget === 'blog' ? (
              <div className="form-grid form-grid--2">
                <FormField label="标签" htmlFor="import-result-tags">
                  <TagInput
                    id="import-result-tags"
                    label="文章标签"
                    values={draft.tags}
                    onChange={(values) => setDraft({ ...draft, tags: values })}
                    placeholder="输入标签后回车"
                  />
                </FormField>
                <FormField label="分类" htmlFor="import-result-categories">
                  <TagInput
                    id="import-result-categories"
                    label="文章分类"
                    values={draft.categories}
                    onChange={(values) => setDraft({ ...draft, categories: values })}
                    placeholder="输入分类后回车"
                  />
                </FormField>
              </div>
            ) : (
              <div className="form-grid form-grid--2">
                <FormField label="文件名" htmlFor="import-result-slug" hint="会自动转为拼音/小写并追加 .html。">
                  <input
                    id="import-result-slug"
                    className="input"
                    value={displaySlug}
                    onChange={(event) => {
                      setSlugTouched(true);
                      setSlugInput(event.target.value);
                    }}
                    placeholder="my-note"
                    spellCheck={false}
                  />
                </FormField>
                <FormField label="页面路径" htmlFor="import-result-path" hint="这是写入仓库的最终路径。">
                  <input
                    id="import-result-path"
                    className="input"
                    value={sitePath || '—'}
                    readOnly
                    aria-label="最终页面路径"
                  />
                </FormField>
              </div>
            )}

            {draftTarget === 'blog' ? (
              <div className="import-result__path-row">
                <div className="segmented" role="group" aria-label="保存位置">
                  <button
                    type="button"
                    className={blogLocation === 'draft' ? 'is-active' : ''}
                    aria-pressed={blogLocation === 'draft'}
                    onClick={() => setBlogLocation('draft')}
                  >
                    草稿
                  </button>
                  <button
                    type="button"
                    className={blogLocation === 'published' ? 'is-active' : ''}
                    aria-pressed={blogLocation === 'published'}
                    onClick={() => setBlogLocation('published')}
                  >
                    已发布
                  </button>
                </div>
                <span className="import-result__path">{blogPath}</span>
              </div>
            ) : (
              <p className="form-field__hint import-result__site-hint">
                保存时会自动复用个人站现有的页头、页脚与样式，并生成相对路径的 &lt;base&gt;。正文为经过安全清洗的 HTML 片段。
              </p>
            )}

            <div className="import-result__content">
              <div className="import-result__content-head">
                <span className="form-field__label">{draftTarget === 'blog' ? 'Markdown 正文' : 'HTML 正文片段'}</span>
                {draftTarget === 'blog' ? (
                  <div className="import-result__content-tools">
                    <span>{countWords(draft.content).toLocaleString('zh-CN')} 字</span>
                    <div className="segmented segmented--sm" role="group" aria-label="正文视图">
                      <button
                        type="button"
                        className={contentMode === 'edit' ? 'is-active' : ''}
                        aria-pressed={contentMode === 'edit'}
                        onClick={() => setContentMode('edit')}
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        className={contentMode === 'preview' ? 'is-active' : ''}
                        aria-pressed={contentMode === 'preview'}
                        onClick={() => setContentMode('preview')}
                      >
                        预览
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
              {draftTarget === 'blog' && contentMode === 'preview' ? (
                <div className="import-result__preview prose-wrap">
                  <MarkdownPreview source={draft.content} settings={blogSettings} />
                </div>
              ) : (
                <textarea
                  id="import-result-content"
                  className="input input--textarea import-result__textarea"
                  value={draft.content}
                  onChange={(event) => setDraft({ ...draft, content: event.target.value })}
                  spellCheck={false}
                  aria-label={draftTarget === 'blog' ? 'Markdown 正文' : 'HTML 正文片段'}
                />
              )}
            </div>

            {saveError ? <div className="form-error import-error" role="alert">{saveError}</div> : null}
            {genError ? <div className="form-error import-error" role="alert">{genError}</div> : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
