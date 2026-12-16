import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  DatabaseBackup,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  FolderGit2,
  Info,
  KeyRound,
  LockKeyhole,
  Monitor,
  Moon,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  TriangleAlert,
  Upload,
  UserRound,
} from 'lucide-react';
import { zipSync, strToU8 } from 'fflate';
import { useStudioStore } from '../store/studio';
import { APP_VERSION } from '../lib/version';
import { useToast } from '../components/Toast';
import { AiSettingsPanel } from '../components/AiSettingsPanel';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/Button';
import { FormField, InlineCode } from '../components/Form';
import { ConfirmDialog } from '../components/Modal';
import { ConnectionPill } from '../components/StatusPill';
import { saveBlobWithBridge, openExternal, platformName } from '../lib/native';
import { normalizeSiteUrl, validateRemoteSettings, postTargetPath, normalizeDir } from '../lib/paths';
import { serializePost } from '../lib/frontmatter';
import { fileStamp } from '../lib/dates';
import type { BlogSettings } from '../types';

interface SiteForm {
  siteTitle: string;
  siteUrl: string;
}

interface ConnectionForm {
  repoOwner: string;
  repoName: string;
  branch: string;
  postsDir: string;
  draftsDir: string;
  imagesDir: string;
}

const REMOTE_KEYS: Array<keyof ConnectionForm> = ['repoOwner', 'repoName', 'branch', 'postsDir', 'draftsDir'];
const TOKEN_URL_FINE = 'https://github.com/settings/personal-access-tokens/new';
const TOKEN_URL_CLASSIC = 'https://github.com/settings/tokens/new?scopes=repo&description=Yunmo%20Blog%20Studio';
const REPO_URL = 'https://github.com/YUNMO-universe/yunmo-blog-studio';

export function Settings() {
  const settings = useStudioStore((state) => state.settings);
  const posts = useStudioStore((state) => state.posts);
  const token = useStudioStore((state) => state.token);
  const connection = useStudioStore((state) => state.connection);
  const saveSettings = useStudioStore((state) => state.saveSettings);
  const saveToken = useStudioStore((state) => state.saveToken);
  const forgetToken = useStudioStore((state) => state.forgetToken);
  const checkConnection = useStudioStore((state) => state.checkConnection);
  const importBackup = useStudioStore((state) => state.importBackup);
  const clearLibrary = useStudioStore((state) => state.clearLibrary);
  const flushNow = useStudioStore((state) => state.flushNow);
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const tokenInputRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const [site, setSite] = useState<SiteForm>({ siteTitle: settings.siteTitle, siteUrl: settings.siteUrl });
  const [conn, setConn] = useState<ConnectionForm>({
    repoOwner: settings.repoOwner,
    repoName: settings.repoName,
    branch: settings.branch,
    postsDir: settings.postsDir,
    draftsDir: settings.draftsDir,
    imagesDir: settings.imagesDir,
  });
  const [tokenValue, setTokenValue] = useState('');
  const [tokenVisible, setTokenVisible] = useState(false);
  const [savingSite, setSavingSite] = useState(false);
  const [savingConn, setSavingConn] = useState(false);
  const [savingToken, setSavingToken] = useState(false);
  const [checking, setChecking] = useState(false);
  const [testingTheme, setTestingTheme] = useState(false);
  const [pendingRemote, setPendingRemote] = useState<BlogSettings | null>(null);
  const [confirmRemoveToken, setConfirmRemoveToken] = useState(false);
  const [pendingImport, setPendingImport] = useState<{ raw: unknown; name: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    setSite({ siteTitle: settings.siteTitle, siteUrl: settings.siteUrl });
  }, [settings.siteTitle, settings.siteUrl]);

  useEffect(() => {
    setConn({
      repoOwner: settings.repoOwner,
      repoName: settings.repoName,
      branch: settings.branch,
      postsDir: settings.postsDir,
      draftsDir: settings.draftsDir,
      imagesDir: settings.imagesDir,
    });
  }, [
    settings.repoOwner,
    settings.repoName,
    settings.branch,
    settings.postsDir,
    settings.draftsDir,
    settings.imagesDir,
  ]);

  useEffect(() => {
    if (searchParams.get('focus') !== 'token') return;
    const timer = window.setTimeout(() => {
      tokenInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      tokenInputRef.current?.focus();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchParams]);

  const visiblePosts = useMemo(() => posts.filter((post) => !post.deleted), [posts]);

  const saveSite = async (event: FormEvent) => {
    event.preventDefault();
    if (!site.siteTitle.trim()) {
      toast.error('站点名称不能为空');
      return;
    }
    setSavingSite(true);
    try {
      await saveSettings({
        ...useStudioStore.getState().settings,
        siteTitle: site.siteTitle.trim(),
        siteUrl: normalizeSiteUrl(site.siteUrl),
      });
      toast.success('博客信息已保存');
    } catch (error) {
      toast.error('保存失败', error instanceof Error ? error.message : '请稍后重试。');
    } finally {
      setSavingSite(false);
    }
  };

  const currentConnection = (): BlogSettings => ({
    ...useStudioStore.getState().settings,
    repoOwner: conn.repoOwner.trim(),
    repoName: conn.repoName.trim(),
    branch: conn.branch.trim(),
    postsDir: normalizeDir(conn.postsDir),
    draftsDir: normalizeDir(conn.draftsDir),
    imagesDir: normalizeDir(conn.imagesDir),
  });

  const saveConnection = async (event: FormEvent) => {
    event.preventDefault();
    const next = currentConnection();
    const validation = validateRemoteSettings(next);
    if (validation) {
      toast.error('连接设置需要修正', validation);
      return;
    }
    if (conn.branch.trim() === 'main' || conn.branch.trim() === 'gh-pages') {
      toast.error('请填写写作分支，而不是发布分支', '当前博客的写作分支是 source；main / gh-pages 通常是生成出来的站点。');
      return;
    }
    const remoteChanged = REMOTE_KEYS.some((key) => (useStudioStore.getState().settings[key] as string) !== (next[key] as string));
    if (remoteChanged && posts.length > 0) {
      setPendingRemote(next);
      return;
    }
    await applyConnection(next);
  };

  const applyConnection = async (next: BlogSettings) => {
    setSavingConn(true);
    try {
      const result = await useStudioStore.getState().saveSettings(next);
      setPendingRemote(null);
      toast.success(
        result.remoteReset ? '连接已更新' : '连接设置已保存',
        result.remoteReset
          ? '本地文章已保留，远端关联已重置。请到同步中心确认是否上传到新仓库。'
          : '后续同步会使用新的连接信息。',
      );
    } catch (error) {
      toast.error('保存连接失败', error instanceof Error ? error.message : '请稍后重试。');
    } finally {
      setSavingConn(false);
    }
  };

  const applyToken = async () => {
    const value = tokenValue.trim();
    if (!value) {
      toast.info('请输入访问令牌');
      return;
    }
    setSavingToken(true);
    try {
      const info = await saveToken(value);
      setTokenValue('');
      if (info.mode === 'write') {
        toast.success('令牌已保存', '现在可以把本地文章提交到 GitHub。');
      } else if (info.mode === 'readonly') {
        toast.info('令牌已保存，但只有读取权限', '请为令牌开启该仓库 Contents 的读写权限。');
      } else if (info.mode === 'offline') {
        toast.info('令牌已保存在本机', '当前无法连接 GitHub，稍后会自动重试。');
      } else {
        toast.error('令牌已保存，但连接检查未通过', info.message);
      }
    } catch (error) {
      toast.error('无法保存令牌', error instanceof Error ? error.message : '请稍后重试。');
    } finally {
      setSavingToken(false);
    }
  };

  const removeToken = async () => {
    try {
      await forgetToken();
      setConfirmRemoveToken(false);
      toast.success('令牌已移除', '之后只能以只读方式读取公开仓库。');
    } catch (error) {
      toast.error('移除失败', error instanceof Error ? error.message : '请稍后重试。');
    }
  };

  const testConnection = async () => {
    setChecking(true);
    try {
      const info = await checkConnection();
      if (info.mode === 'error' || info.mode === 'offline') {
        toast.error('连接检查未通过', info.message);
      } else {
        toast.success('连接正常', info.message);
      }
    } finally {
      setChecking(false);
    }
  };

  const applyTheme = async (theme: BlogSettings['theme']) => {
    setTestingTheme(true);
    try {
      await saveSettings({ ...useStudioStore.getState().settings, theme });
    } catch (error) {
      toast.error('无法切换外观', error instanceof Error ? error.message : '请稍后重试。');
    } finally {
      setTestingTheme(false);
    }
  };

  const exportJson = async () => {
    const snapshot = useStudioStore.getState().exportSnapshot();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const stamp = fileStamp();
    const result = await saveBlobWithBridge(`yunmo-blog-studio-backup-${stamp}.json`, blob);
    if (result.ok) {
      toast.success('备份已导出', result.path ? `已保存到 ${result.path}` : '浏览器开始下载备份文件。');
    } else if (!result.canceled) {
      toast.error('导出失败', result.message);
    }
  };

  const exportMarkdown = async () => {
    try {
      await flushNow();
      const current = useStudioStore.getState();
      const files: Record<string, Uint8Array> = {};
      for (const post of current.posts.filter((item) => !item.deleted)) {
        files[postTargetPath(post, current.settings)] = strToU8(serializePost(post));
      }
      if (!Object.keys(files).length) {
        toast.info('没有可导出的文章');
        return;
      }
      const zipped = zipSync(files, { level: 6 });
      const blob = new Blob([zipped as BlobPart], { type: 'application/zip' });
      const stamp = fileStamp();
      const result = await saveBlobWithBridge(`yunmo-blog-markdown-${stamp}.zip`, blob);
      if (result.ok) {
        toast.success('Markdown 已导出', result.path ? `已保存到 ${result.path}` : '浏览器开始下载压缩包。');
      } else if (!result.canceled) {
        toast.error('导出失败', result.message);
      }
    } catch (error) {
      toast.error('导出失败', error instanceof Error ? error.message : '请稍后重试。');
    }
  };

  const handleImportFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      setPendingImport({ raw: parsed, name: file.name });
    } catch {
      toast.error('无法读取备份文件', '请确认它是从云墨博客工作台导出的 JSON 备份。');
    }
  };

  const confirmImport = async () => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      const result = await importBackup(pendingImport.raw);
      toast.success('备份已恢复', `已导入 ${result.posts} 篇文章。访问令牌未包含在备份中，仍使用本机现有的令牌。`);
      setPendingImport(null);
    } catch (error) {
      toast.error('恢复备份失败', error instanceof Error ? error.message : '请确认备份文件格式。');
    } finally {
      setImporting(false);
    }
  };

  const confirmClearLibrary = async () => {
    setImporting(true);
    try {
      await clearLibrary();
      toast.success('本地文章已清空', '连接设置与访问令牌保留。需要时可以从 GitHub 重新拉取。');
      setConfirmClear(false);
    } catch (error) {
      toast.error('清空失败', error instanceof Error ? error.message : '请稍后重试。');
    } finally {
      setImporting(false);
    }
  };

  const storageName =
    platformName() === 'android'
      ? 'Android Keystore 加密的本机存储'
      : platformName() === 'windows'
        ? 'Windows 系统安全存储（DPAPI）'
        : '浏览器本地存储（仅开发预览）';

  return (
    <div className="page settings-page">
      <PageHeader
        eyebrow="PREFERENCES"
        title="设置"
        description="连接你的博客、管理访问令牌，以及备份这台设备上的文章。"
        actions={
          <Button
            variant="secondary"
            icon={<RefreshCw size={15} className={checking ? 'spin' : ''} />}
            onClick={() => void testConnection()}
            disabled={checking || connection.mode === 'checking'}
          >
            {checking ? '检查中…' : '测试连接'}
          </Button>
        }
      />

      <div className="settings-topbar">
        <div>
          <span className="settings-topbar__label">当前连接</span>
          <ConnectionPill connection={connection} />
        </div>
        <div>
          <span className="settings-topbar__label">已连接仓库</span>
          <strong>{settings.repoOwner}/{settings.repoName}</strong>
          <span className="settings-topbar__sep">·</span>
          <code>{settings.branch}</code>
        </div>
        <div>
          <span className="settings-topbar__label">访问令牌</span>
          <strong>{token ? '已保存' : '未填写'}</strong>
        </div>
      </div>

      <div className="settings-stack">
        <section className="panel settings-section" id="site">
          <SectionHead
            icon={<UserRound size={20} />}
            eyebrow="PUBLIC SITE"
            title="博客信息"
            description="这些信息用于管理台展示和本地预览，不会修改 Hexo 的站点配置。"
          />
          <form className="settings-form" onSubmit={(event) => void saveSite(event)}>
            <div className="form-grid form-grid--2">
              <FormField label="站点名称" htmlFor="site-title" hint="显示在侧边栏与文章预览中。">
                <input
                  id="site-title"
                  className="input"
                  value={site.siteTitle}
                  onChange={(event) => setSite({ ...site, siteTitle: event.target.value })}
                  placeholder="云墨宇宙"
                />
              </FormField>
              <FormField label="站点地址" htmlFor="site-url" hint="用于打开博客和解析文章中的站内图片。">
                <input
                  id="site-url"
                  className="input"
                  value={site.siteUrl}
                  onChange={(event) => setSite({ ...site, siteUrl: event.target.value })}
                  placeholder="https://username.github.io"
                  spellCheck={false}
                />
              </FormField>
            </div>
            <div className="settings-actions">
              <Button variant="primary" type="submit" icon={<Save size={16} />} loading={savingSite}>
                保存博客信息
              </Button>
            </div>
          </form>
        </section>

        <section className="panel settings-section" id="connection">
          <SectionHead
            icon={<FolderGit2 size={20} />}
            eyebrow="GITHUB CONNECTION"
            title="GitHub 连接"
            description="管理台直接读写写作分支中的 Markdown 文件。默认连接「云墨宇宙」当前的 source 分支。"
          />
          <div className="connection-row">
            <ConnectionPill connection={connection} />
            <span className="connection-row__message">{connection.message}</span>
          </div>
          <form className="settings-form" onSubmit={(event) => void saveConnection(event)}>
            <div className="form-grid form-grid--2">
              <FormField label="仓库所有者" htmlFor="repo-owner" hint="GitHub 用户名或组织名，不需要填写 @。">
                <input
                  id="repo-owner"
                  className="input"
                  value={conn.repoOwner}
                  onChange={(event) => setConn({ ...conn, repoOwner: event.target.value })}
                  spellCheck={false}
                  autoCapitalize="none"
                />
              </FormField>
              <FormField label="仓库名" htmlFor="repo-name" hint="例如 username.github.io 或 blog-source。">
                <input
                  id="repo-name"
                  className="input"
                  value={conn.repoName}
                  onChange={(event) => setConn({ ...conn, repoName: event.target.value })}
                  spellCheck={false}
                  autoCapitalize="none"
                />
              </FormField>
              <FormField
                label="写作分支"
                htmlFor="repo-branch"
                hint="必须是对应写作源文件的分支。"
                error={conn.branch === 'main' || conn.branch === 'gh-pages' ? '这通常是生成后的发布分支，请改回 source。' : undefined}
              >
                <input
                  id="repo-branch"
                  className="input"
                  value={conn.branch}
                  onChange={(event) => setConn({ ...conn, branch: event.target.value })}
                  spellCheck={false}
                  autoCapitalize="none"
                />
              </FormField>
              <FormField label="图片上传目录" htmlFor="images-dir" hint="新上传的图片会保存在这个目录下。">
                <input
                  id="images-dir"
                  className="input"
                  value={conn.imagesDir}
                  onChange={(event) => setConn({ ...conn, imagesDir: event.target.value })}
                  spellCheck={false}
                />
              </FormField>
              <FormField label="已发布文章目录" htmlFor="posts-dir" hint="Hexo 默认是 source/_posts。">
                <input
                  id="posts-dir"
                  className="input"
                  value={conn.postsDir}
                  onChange={(event) => setConn({ ...conn, postsDir: event.target.value })}
                  spellCheck={false}
                />
              </FormField>
              <FormField label="草稿目录" htmlFor="drafts-dir" hint="Hexo 默认是 source/_drafts。">
                <input
                  id="drafts-dir"
                  className="input"
                  value={conn.draftsDir}
                  onChange={(event) => setConn({ ...conn, draftsDir: event.target.value })}
                  spellCheck={false}
                />
              </FormField>
            </div>
            <div className="settings-note">
              <Info size={15} aria-hidden="true" />
              <p>
                修改仓库、分支或文章目录后，本机文章会保留，但远端关联会重置为「尚未同步」。
                下次同步时，管理台会把本地文章视为新内容提交；如果新分支已有同名文件，会先提示冲突。
              </p>
            </div>
            <div className="settings-actions">
              <Button variant="primary" type="submit" icon={<Save size={16} />} loading={savingConn}>
                保存连接设置
              </Button>
            </div>
          </form>
        </section>

        <section className="panel settings-section" id="token">
          <SectionHead
            icon={<KeyRound size={20} />}
            eyebrow="WRITE ACCESS"
            title="访问令牌"
            description="令牌只用于直接连接 api.github.com，不会发送给任何其他服务，也不会写入备份文件。"
          />
          <div className="token-status-row">
            <div className={`token-status ${token ? 'is-set' : ''}`}>
              <span className="token-status__icon">{token ? <ShieldCheck size={20} /> : <LockKeyhole size={20} />}</span>
              <div>
                <strong>{token ? '访问令牌已保存' : '还没有访问令牌'}</strong>
                <span>{token ? '可以提交本地修改；如果权限不足，同步前仍会提示。' : '目前只能读取公开仓库；本地修改会保留，但不会上传。'}</span>
              </div>
            </div>
            <div className="token-actions">
              {token ? (
                <Button variant="ghost" size="sm" icon={<Trash2 size={14} />} onClick={() => setConfirmRemoveToken(true)}>
                  移除令牌
                </Button>
              ) : null}
            </div>
          </div>
          <form
            className="token-form"
            onSubmit={(event) => {
              event.preventDefault();
              void applyToken();
            }}
          >
            <FormField label={token ? '更换访问令牌' : '填写访问令牌'} htmlFor="github-token">
              <div className="input-with-action">
                <input
                  ref={tokenInputRef}
                  id="github-token"
                  className="input"
                  type={tokenVisible ? 'text' : 'password'}
                  value={tokenValue}
                  onChange={(event) => setTokenValue(event.target.value)}
                  placeholder={token ? '已安全保存，输入新令牌可替换' : 'ghp_… 或 github_pat_…'}
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="input-with-action__button"
                  onClick={() => setTokenVisible((visible) => !visible)}
                  aria-label={tokenVisible ? '隐藏令牌' : '显示令牌'}
                >
                  {tokenVisible ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </FormField>
            <Button variant="primary" type="submit" icon={<KeyRound size={16} />} loading={savingToken} disabled={!tokenValue.trim()}>
              保存令牌
            </Button>
          </form>
          <div className="settings-note settings-note--quiet">
            <LockKeyhole size={15} aria-hidden="true" />
            <p>
              令牌会保存在{storageName}中。推荐使用 Fine-grained personal access token，只授予目标仓库的
              <InlineCode>Contents: Read and write</InlineCode> 权限。
            </p>
          </div>
          <div className="token-links">
            <button type="button" className="text-link text-link--button" onClick={() => openExternal(TOKEN_URL_FINE)}>
              创建 Fine-grained 令牌 <ExternalLink size={13} />
            </button>
            <span className="token-links__sep" aria-hidden="true">·</span>
            <button type="button" className="text-link text-link--button" onClick={() => openExternal(TOKEN_URL_CLASSIC)}>
              创建经典令牌 <ExternalLink size={13} />
            </button>
            <a
              className="text-link"
              href="https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens"
              target="_blank"
              rel="noreferrer"
              onClick={(event) => {
                event.preventDefault();
                openExternal('https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens');
              }}
            >
              GitHub 官方说明 <ExternalLink size={13} />
            </a>
          </div>
        </section>

        <section className="panel settings-section" id="appearance">
          <SectionHead
            icon={<Sun size={20} />}
            eyebrow="APPEARANCE"
            title="外观"
            description="选择一个适合当前环境的阅读与写作氛围。"
          />
          <div className="theme-grid" role="group" aria-label="主题">
            <ThemeOption
              active={settings.theme === 'system'}
              icon={<Monitor size={20} />}
              title="跟随系统"
              description="自动使用设备的浅色或深色外观"
              onClick={() => void applyTheme('system')}
            />
            <ThemeOption
              active={settings.theme === 'light'}
              icon={<Sun size={20} />}
              title="薄荷纸页"
              description="薄荷纸、青绿文字与网格，取自云墨宇宙博客"
              onClick={() => void applyTheme('light')}
            />
            <ThemeOption
              active={settings.theme === 'dark'}
              icon={<Moon size={20} />}
              title="深夜墨色"
              description="深墨底色、青绿光晕与星点，取自云墨个人站"
              onClick={() => void applyTheme('dark')}
            />
          </div>
          {testingTheme ? <p className="settings-saving"><RefreshCw size={13} className="spin" /> 正在应用…</p> : null}
        </section>

        <AiSettingsPanel />

        <section className="panel settings-section" id="backup">
          <SectionHead
            icon={<DatabaseBackup size={20} />}
            eyebrow="BACKUP & MIGRATION"
            title="备份与迁移"
            description="所有文章都保存在本机数据库中。建议在更换设备或重装系统前导出一份备份。"
          />
          <div className="backup-grid">
            <div className="backup-card">
              <span className="backup-card__icon"><Download size={19} /></span>
              <div>
                <strong>完整备份（JSON）</strong>
                <p>包含设置、文章元数据、正文、同步状态与记录，不包含访问令牌。</p>
              </div>
              <Button variant="secondary" size="sm" icon={<Download size={15} />} onClick={() => void exportJson()}>
                导出备份
              </Button>
            </div>
            <div className="backup-card">
              <span className="backup-card__icon"><FileArchive size={19} /></span>
              <div>
                <strong>Markdown 压缩包</strong>
                <p>按当前目录规则导出所有文章，可直接放进 Hexo 的 source 目录。</p>
              </div>
              <Button variant="secondary" size="sm" icon={<Download size={15} />} onClick={() => void exportMarkdown()}>
                导出 Markdown
              </Button>
            </div>
            <div className="backup-card">
              <span className="backup-card__icon"><Upload size={19} /></span>
              <div>
                <strong>恢复备份</strong>
                <p>用一份 JSON 备份替换本机文章与设置。当前访问令牌会保留。</p>
              </div>
              <Button variant="secondary" size="sm" icon={<Upload size={15} />} onClick={() => importRef.current?.click()}>
                选择备份文件
              </Button>
              <input
                ref={importRef}
                type="file"
                accept=".json,application/json"
                className="visually-hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  void handleImportFile(file);
                  event.target.value = '';
                }}
              />
            </div>
          </div>
        </section>

        <section className="panel settings-section" id="data">
          <SectionHead
            icon={<CloudDownload size={20} />}
            eyebrow="LOCAL DATA"
            title="本地数据"
            description="这些操作只影响这台设备上的缓存，不会删除 GitHub 上的任何内容。"
          />
          <div className="data-row">
            <div>
              <strong>清空本机文章</strong>
              <p>移除本机保存的 {visiblePosts.length} 篇文章与同步记录；保留连接设置、访问令牌和备份文件。</p>
            </div>
            <Button variant="ghost" size="sm" icon={<Trash2 size={14} />} onClick={() => setConfirmClear(true)}>
              清空本地文章
            </Button>
          </div>
          <div className="data-row data-row--about">
            <div>
              <strong>关于云墨博客工作台</strong>
              <p>同时管理个人 Hexo 博客与静态个人站的本地优先管理台：Windows 与 Android 共用同一套界面、同步引擎、网页预览与 AI 辅助编辑。</p>
              <div className="about-meta">
                <span><Info size={13} /> 版本 {APP_VERSION}</span>
                <span><ShieldCheck size={13} /> MIT License</span>
                <span><FolderGit2 size={13} /> 源码公开在 GitHub</span>
              </div>
            </div>
            <Button variant="ghost" size="sm" icon={<ExternalLink size={14} />} onClick={() => openExternal(REPO_URL)}>
              查看源码
            </Button>
          </div>
        </section>

        <footer className="settings-footer">
          <span>云墨博客工作台 · 为「云墨宇宙」与「云墨个人站」而作</span>
          <span>所有文章与设置优先保存在这台设备上。</span>
        </footer>
      </div>

      <ConfirmDialog
        open={pendingRemote !== null}
        title="切换连接配置？"
        description={
          <span>
            本机有 {visiblePosts.length} 篇文章。保存后它们会保留，但远端关联会重置为「尚未同步」。
            下次同步时，管理台会把这些文章视为新内容提交到
            <InlineCode>{pendingRemote ? `${pendingRemote.repoOwner}/${pendingRemote.repoName} · ${pendingRemote.branch}` : ''}</InlineCode>。
            如果新仓库里已有同名文件，会先提示冲突，不会直接覆盖。
          </span>
        }
        confirmLabel="保存并切换"
        onCancel={() => setPendingRemote(null)}
        onConfirm={() => {
          if (pendingRemote) void applyConnection(pendingRemote);
        }}
        loading={savingConn}
      />

      <ConfirmDialog
        open={confirmRemoveToken}
        title="移除访问令牌？"
        description="移除后，管理台只能以只读方式读取公开仓库，未提交的本地修改仍会保留在本机。"
        confirmLabel="移除令牌"
        tone="danger"
        onCancel={() => setConfirmRemoveToken(false)}
        onConfirm={() => void removeToken()}
      />

      <ConfirmDialog
        open={pendingImport !== null}
        title="恢复这份备份？"
        description={
          <span>
            将用 <InlineCode>{pendingImport?.name ?? '备份文件'}</InlineCode> 替换本机的全部文章、设置和同步记录。
            当前访问令牌会保留。此操作无法撤销。
          </span>
        }
        confirmLabel="恢复备份"
        tone="danger"
        onCancel={() => setPendingImport(null)}
        onConfirm={() => void confirmImport()}
        loading={importing}
      />

      <ConfirmDialog
        open={confirmClear}
        title="清空本机文章？"
        description="本机上的文章和同步记录会被删除。GitHub 上的文件、连接设置与访问令牌不会受影响。清空后需要重新同步才能取回文章。"
        confirmLabel="清空本地文章"
        tone="danger"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => void confirmClearLibrary()}
        loading={importing}
      />
    </div>
  );
}

function SectionHead({
  icon,
  eyebrow,
  title,
  description,
}: {
  icon: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="settings-head">
      <span className="settings-head__icon" aria-hidden="true">{icon}</span>
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </div>
  );
}

function ThemeOption({
  active,
  icon,
  title,
  description,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`theme-option ${active ? 'is-active' : ''}`} onClick={onClick} aria-pressed={active}>
      <span className="theme-option__icon">{icon}</span>
      <span className="theme-option__body">
        <strong>{title}</strong>
        <small>{description}</small>
      </span>
      <span className="theme-option__check"><CheckCircle2 size={17} /></span>
    </button>
  );
}
