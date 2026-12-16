import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileCode2, FileText, LoaderCircle, NotebookPen, Plus, Sparkles } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { FormField } from './Form';
import { useToast } from './Toast';
import { useAddDialogStore } from '../store/addDialog';
import { useImportDialogStore } from '../store/importDialog';
import { useStudioStore } from '../store/studio';
import { useStaticStore } from '../store/staticStudio';
import { normalizeDir } from '../lib/paths';
import { slugify } from '../lib/slug';
import { validateNewStaticPath } from '../lib/staticSite';

type BlogLocation = 'draft' | 'published';
type SiteLocation = 'page' | 'note' | 'custom';

const BLOG_LOCATIONS: { value: BlogLocation; label: string; hint: string }[] = [
  { value: 'draft', label: '草稿', hint: '写入 source/_drafts，同步后等待发布' },
  { value: 'published', label: '已发布', hint: '写入 source/_posts，同步后直接生成文章' },
];

function draftLabel(target: 'blog' | 'site'): string {
  return target === 'blog' ? '博客文章' : '个人站页面';
}

export function AddContentDialog() {
  const navigate = useNavigate();
  const toast = useToast();
  const open = useAddDialogStore((state) => state.open);
  const target = useAddDialogStore((state) => state.target);
  const closeAdd = useAddDialogStore((state) => state.closeAdd);
  const setTarget = useAddDialogStore((state) => state.setTarget);
  const openImport = useImportDialogStore((state) => state.openImport);

  const blogReady = useStudioStore((state) => state.ready);
  const siteReady = useStaticStore((state) => state.ready);
  const blogBootError = useStudioStore((state) => state.bootError);
  const siteBootError = useStaticStore((state) => state.bootError);
  const blogFirstRunDone = useStudioStore((state) => state.firstRunDone);
  const siteFirstRunDone = useStaticStore((state) => state.firstRunDone);
  const blogSettings = useStudioStore((state) => state.settings);
  const siteSettings = useStaticStore((state) => state.settings);
  const sitePages = useStaticStore((state) => state.pages);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [slugInput, setSlugInput] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [blogLocation, setBlogLocation] = useState<BlogLocation>('draft');
  const [siteLocation, setSiteLocation] = useState<SiteLocation>('page');
  const [customDir, setCustomDir] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const storeReady = target === 'blog' ? blogReady : siteReady;
  const firstRunDone = target === 'blog' ? blogFirstRunDone : siteFirstRunDone;
  const ready = storeReady && firstRunDone;
  const bootError = target === 'blog' ? blogBootError : siteBootError;
  const autoSlug = useMemo(() => slugify(title), [title]);
  const displaySlug = slugTouched ? slugInput : autoSlug;
  const finalSlug = slugify(displaySlug);
  const normalizedNotesDir = normalizeDir(siteSettings.notesDir);
  const siteDir =
    siteLocation === 'note'
      ? normalizedNotesDir
      : siteLocation === 'custom'
        ? normalizeDir(customDir)
        : '';
  const sitePath = finalSlug ? `${siteDir ? `${siteDir}/` : ''}${finalSlug}.html` : '';
  const blogDir = blogLocation === 'draft' ? blogSettings.draftsDir : blogSettings.postsDir;
  const blogPath = `${blogDir}/${autoSlug || 'draft-…'}.md`;
  const noteCount = sitePages.filter((page) => !page.deleted && page.path.startsWith(`${normalizedNotesDir}/`)).length;
  const pageCount = sitePages.filter((page) => !page.deleted && !page.path.startsWith(`${normalizedNotesDir}/`)).length;

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setDescription('');
    setSlugInput('');
    setSlugTouched(false);
    setBlogLocation('draft');
    setSiteLocation('page');
    setCustomDir('');
    setSubmitting(false);
    setError(null);
  }, [open, target]);

  useEffect(() => {
    if (!open) return;
    if (target === 'blog' && !useStudioStore.getState().ready) void useStudioStore.getState().init();
    if (target === 'site' && !useStaticStore.getState().ready) void useStaticStore.getState().init();
  }, [open, target]);

  const handleClose = () => {
    if (submitting) return;
    closeAdd();
  };

  const handleSubmit = async () => {
    setError(null);
    if (!ready) {
      setError(bootError || '目标站点还在准备中，请稍候。');
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('请填写标题。');
      return;
    }

    if (target === 'site') {
      if (siteLocation === 'custom' && !normalizeDir(customDir)) {
        setError('请填写自定义目录。');
        return;
      }
      if (!finalSlug) {
        setError('请填写文件名，或换一个能生成文件名的标题。');
        return;
      }
      if (!sitePath) {
        setError('无法生成文件路径。');
        return;
      }
      const invalid = validateNewStaticPath(sitePath, useStaticStore.getState().pages);
      if (invalid) {
        setError(invalid);
        return;
      }
    }

    setSubmitting(true);
    try {
      if (target === 'blog') {
        if (!useStudioStore.getState().ready) await useStudioStore.getState().init();
        if (!useStudioStore.getState().ready) throw new Error(useStudioStore.getState().bootError || '博客还未准备好。');
        const post = await useStudioStore.getState().createPost({ title: cleanTitle, status: blogLocation });
        closeAdd();
        navigate(`/posts/${post.id}`);
        toast.success('已添加文章', `${blogLocation === 'draft' ? '草稿' : '已发布文章'} · ${post.slug}`);
      } else {
        if (!useStaticStore.getState().ready) await useStaticStore.getState().init();
        if (!useStaticStore.getState().ready) throw new Error(useStaticStore.getState().bootError || '个人站还未准备好。');
        const page = await useStaticStore.getState().createPage({
          path: sitePath,
          title: cleanTitle,
          description: description.trim(),
        });
        closeAdd();
        navigate(`/site/pages/${page.id}`);
        toast.success('已添加页面', `文件路径：${page.path}`);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '创建失败，请稍后重试。');
    } finally {
      setSubmitting(false);
    }
  };

  const footer = (
    <>
      <Button variant="ghost" type="button" onClick={handleClose} disabled={submitting}>取消</Button>
      <Button
        variant="primary"
        type="submit"
        form="add-content-form"
        icon={<Plus size={16} />}
        loading={submitting}
        disabled={!ready || Boolean(bootError)}
      >
        {target === 'blog' ? '创建文章' : '创建页面'}
      </Button>
    </>
  );

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="添加文件"
      description="选择目标站点与位置，创建一篇新的 Markdown 文章或 HTML 页面。创建后会直接打开编辑器。"
      size="md"
      footer={footer}
      className="add-content-modal"
    >
      <div className="add-content">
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
            <FileCode2 size={14} /> 个人站文件
          </button>
        </div>

        <button
          type="button"
          className="add-content__import"
          onClick={() => {
            if (submitting) return;
            closeAdd();
            openImport(target);
          }}
          disabled={submitting}
        >
          <span className="add-content__import-icon"><Sparkles size={15} /></span>
          <span>
            <strong>从本地文件或文件夹 AI 生成</strong>
            <small>上传本地文档，自动解析成{draftLabel(target)}，无需从空白开始</small>
          </span>
          <span aria-hidden="true">→</span>
        </button>

        {!ready ? (
          <div className="add-content__loading">
            <LoaderCircle size={20} className="spin" aria-hidden="true" />
            <div>
              <strong>
                {bootError
                  ? '暂时无法读取目标站点'
                  : !storeReady
                    ? `正在读取${target === 'blog' ? '博客' : '个人站'}资料…`
                    : '正在读取目标站点的现有结构…'}
              </strong>
              <p>{bootError || '首次读取可能需要从 GitHub 获取页面与模板，完成前会禁用创建。'}</p>
            </div>
          </div>
        ) : (
          <form
            id="add-content-form"
            className="settings-form add-content__form"
            onSubmit={(event) => {
              event.preventDefault();
              void handleSubmit();
            }}
          >
            <div className="add-content__section">
              <div className="form-field__label">添加到哪个部分</div>
              {target === 'blog' ? (
                <div className="add-content__locations">
                  <div className="segmented segmented--full" role="group" aria-label="博客位置">
                    {BLOG_LOCATIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={blogLocation === option.value ? 'is-active' : ''}
                        aria-pressed={blogLocation === option.value}
                        onClick={() => setBlogLocation(option.value)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                  <p className="form-field__hint">
                    {BLOG_LOCATIONS.find((option) => option.value === blogLocation)?.hint}。草稿不会出现在博客首页，需要之后再发布。
                  </p>
                </div>
              ) : (
                <div className="add-content__locations">
                  <div className="segmented segmented--full" role="group" aria-label="个人站位置">
                    <button
                      type="button"
                      className={siteLocation === 'page' ? 'is-active' : ''}
                      aria-pressed={siteLocation === 'page'}
                      onClick={() => setSiteLocation('page')}
                    >
                      站点页面 · {pageCount}
                    </button>
                    <button
                      type="button"
                      className={siteLocation === 'note' ? 'is-active' : ''}
                      aria-pressed={siteLocation === 'note'}
                      onClick={() => setSiteLocation('note')}
                    >
                      <NotebookPen size={13} /> 手记 · {noteCount}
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
                  <p className="form-field__hint">
                    {siteLocation === 'page'
                      ? '写入仓库根目录。根目录页面不会自动加入站点导航。'
                      : siteLocation === 'note'
                        ? `写入 ${normalizedNotesDir}/，并复用现有手记的页头和样式。手记列表仍需自行添加入口。`
                        : '写入你指定的仓库目录。目录路径不要以斜杠开头，可使用多级路径。'}
                  </p>
                </div>
              )}
            </div>

            {target === 'site' && siteLocation === 'custom' ? (
              <FormField label="目录" htmlFor="add-site-dir" hint="例如 journal 或 pages/notes。不要留空。">
                <input
                  id="add-site-dir"
                  className="input"
                  value={customDir}
                  onChange={(event) => setCustomDir(event.target.value)}
                  placeholder="journal"
                  spellCheck={false}
                />
              </FormField>
            ) : null}

            <FormField label="标题" htmlFor="add-title">
              <input
                id="add-title"
                className="input"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={target === 'blog' ? '例如：把过程写下来' : '例如：关于这个站点'}
                data-autofocus
              />
            </FormField>

            {target === 'site' ? (
              <div className="form-grid form-grid--2">
                <FormField label="文件名" htmlFor="add-site-slug" hint="会自动转为拼音/小写并追加 .html。">
                  <input
                    id="add-site-slug"
                    className="input"
                    value={displaySlug}
                    onChange={(event) => {
                      setSlugTouched(true);
                      setSlugInput(event.target.value);
                    }}
                    placeholder="about"
                    spellCheck={false}
                  />
                </FormField>
                <FormField label="页面路径" htmlFor="add-site-path" hint="这是写入仓库的最终路径。">
                  <input
                    id="add-site-path"
                    className="input"
                    value={sitePath || '—'}
                    readOnly
                    aria-label="最终文件路径"
                  />
                </FormField>
              </div>
            ) : (
              <FormField label="文章路径" htmlFor="add-blog-path" hint="文件名会由标题自动生成。">
                <input
                  id="add-blog-path"
                  className="input"
                  value={blogPath}
                  readOnly
                  aria-label="最终文章路径"
                />
              </FormField>
            )}

            {target === 'site' ? (
              <FormField label="摘要（可选）" htmlFor="add-description" hint="会写入 meta description 和页面列表摘要。">
                <input
                  id="add-description"
                  className="input"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="一句话说明这个页面写什么"
                />
              </FormField>
            ) : null}

            <div className="settings-note settings-note--quiet add-content__note">
              <Plus size={15} aria-hidden="true" />
              <p>
                {target === 'blog'
                  ? '新文章先保存在本机，可在编辑器里继续写作；同步后才会进入 GitHub 仓库。'
                  : '新页面会复用现有站点的页头与页脚，正文先放占位内容；创建后可以在编辑器里继续编辑并立即预览。'}
              </p>
            </div>

            {error ? <div className="form-error add-content__error" role="alert">{error}</div> : null}
          </form>
        )}
      </div>
    </Modal>
  );
}
