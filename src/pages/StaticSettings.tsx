import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FolderGit2,
  Info,
  KeyRound,
  LockKeyhole,
  Monitor,
  Moon,
  RefreshCw,
  Save,
  ShieldCheck,
  Sun,
  Trash2,
  TriangleAlert,
  UserRound,
} from 'lucide-react';
import { useStaticStore } from '../store/staticStudio';
import { APP_VERSION } from '../lib/version';
import { useToast } from '../components/Toast';
import { AiSettingsPanel } from '../components/AiSettingsPanel';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/Button';
import { FormField, InlineCode } from '../components/Form';
import { ConfirmDialog } from '../components/Modal';
import { ConnectionPill } from '../components/StatusPill';
import { openExternal, platformName } from '../lib/native';
import { normalizeSiteUrl, normalizeDir } from '../lib/paths';
import { validateStaticSettings } from '../lib/staticSite';
import type { StaticSettings as StaticSettingsValue } from '../types';

interface SiteForm {
  siteTitle: string;
  siteUrl: string;
  notesDir: string;
}

interface ConnectionForm {
  repoOwner: string;
  repoName: string;
  branch: string;
  notesDir: string;
}

const TOKEN_URL_FINE = 'https://github.com/settings/personal-access-tokens/new';
const TOKEN_URL_CLASSIC = 'https://github.com/settings/tokens/new?scopes=repo&description=Yunmo%20Site%20Studio';
const REPO_URL = 'https://github.com/YUNMO-universe/yunmo-blog-studio';

export function StaticSettings() {
  const settings = useStaticStore((state) => state.settings);
  const pages = useStaticStore((state) => state.pages);
  const token = useStaticStore((state) => state.token);
  const connection = useStaticStore((state) => state.connection);
  const saveSettings = useStaticStore((state) => state.saveSettings);
  const saveToken = useStaticStore((state) => state.saveToken);
  const forgetToken = useStaticStore((state) => state.forgetToken);
  const checkConnection = useStaticStore((state) => state.checkConnection);
  const clearLibrary = useStaticStore((state) => state.clearLibrary);
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const tokenInputRef = useRef<HTMLInputElement>(null);

  const [site, setSite] = useState<SiteForm>({
    siteTitle: settings.siteTitle,
    siteUrl: settings.siteUrl,
    notesDir: settings.notesDir,
  });
  const [conn, setConn] = useState<ConnectionForm>({
    repoOwner: settings.repoOwner,
    repoName: settings.repoName,
    branch: settings.branch,
    notesDir: settings.notesDir,
  });
  const [tokenValue, setTokenValue] = useState('');
  const [tokenVisible, setTokenVisible] = useState(false);
  const [savingSite, setSavingSite] = useState(false);
  const [savingConn, setSavingConn] = useState(false);
  const [savingToken, setSavingToken] = useState(false);
  const [checking, setChecking] = useState(false);
  const [testingTheme, setTestingTheme] = useState(false);
  const [pendingRemote, setPendingRemote] = useState<StaticSettingsValue | null>(null);
  const [confirmRemoveToken, setConfirmRemoveToken] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const visiblePages = useMemo(() => pages.filter((page) => !page.deleted), [pages]);

  useEffect(() => {
    setSite({ siteTitle: settings.siteTitle, siteUrl: settings.siteUrl, notesDir: settings.notesDir });
    setConn({ repoOwner: settings.repoOwner, repoName: settings.repoName, branch: settings.branch, notesDir: settings.notesDir });
  }, [settings.siteTitle, settings.siteUrl, settings.repoOwner, settings.repoName, settings.branch, settings.notesDir]);

  useEffect(() => {
    if (searchParams.get('focus') !== 'token') return;
    const timer = window.setTimeout(() => {
      tokenInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      tokenInputRef.current?.focus();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchParams]);

  const saveSite = async (event: FormEvent) => {
    event.preventDefault();
    if (!site.siteTitle.trim()) {
      toast.error('站点名称不能为空');
      return;
    }
    if (!site.notesDir.trim()) {
      toast.error('手记目录不能为空');
      return;
    }
    setSavingSite(true);
    try {
      await saveSettings({
        ...useStaticStore.getState().settings,
        siteTitle: site.siteTitle.trim(),
        siteUrl: normalizeSiteUrl(site.siteUrl),
        notesDir: normalizeDir(site.notesDir) || 'notes',
      });
      toast.success('个人站信息已保存');
    } catch (error) {
      toast.error('保存失败', error instanceof Error ? error.message : '请稍后重试。');
    } finally {
      setSavingSite(false);
    }
  };

  const currentConnection = (): StaticSettingsValue => ({
    ...useStaticStore.getState().settings,
    repoOwner: conn.repoOwner.trim(),
    repoName: conn.repoName.trim(),
    branch: conn.branch.trim(),
    notesDir: normalizeDir(conn.notesDir) || 'notes',
  });

  const saveConnection = async (event: FormEvent) => {
    event.preventDefault();
    const next = currentConnection();
    const validation = validateStaticSettings(next);
    if (validation) {
      toast.error('连接设置需要修正', validation);
      return;
    }
    const remoteChanged =
      settings.repoOwner !== next.repoOwner || settings.repoName !== next.repoName || settings.branch !== next.branch;
    if (remoteChanged && pages.length > 0) {
      setPendingRemote(next);
      return;
    }
    await applyConnection(next);
  };

  const applyConnection = async (next: StaticSettingsValue) => {
    setSavingConn(true);
    try {
      const result = await saveSettings(next);
      setPendingRemote(null);
      toast.success(
        result.remoteReset ? '连接已更新' : '连接设置已保存',
        result.remoteReset
          ? '本机页面会保留，远端关联已重置。请到同步中心确认是否上传到新仓库。'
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
        toast.success('令牌已保存', '博客与个人站共用这个本机令牌，现在可以提交修改。');
      } else if (info.mode === 'readonly') {
        toast.info('令牌已保存，但只有读取权限', '请为令牌开启目标仓库 Contents 的读写权限。');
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
      toast.success('令牌已移除', '之后两个站点都只能以只读方式读取公开仓库。');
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

  const applyTheme = async (theme: StaticSettingsValue['theme']) => {
    setTestingTheme(true);
    try {
      await saveSettings({ ...useStaticStore.getState().settings, theme });
    } catch (error) {
      toast.error('无法切换外观', error instanceof Error ? error.message : '请稍后重试。');
    } finally {
      setTestingTheme(false);
    }
  };

  const clearLocalPages = async () => {
    setClearing(true);
    try {
      await clearLibrary();
      toast.success('本地页面已清空', '连接设置与访问令牌保留。需要时可以从 GitHub 重新拉取。');
      setConfirmClear(false);
    } catch (error) {
      toast.error('清空失败', error instanceof Error ? error.message : '请稍后重试。');
    } finally {
      setClearing(false);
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
        eyebrow="SITE PREFERENCES"
        title="个人站设置"
        description="连接 yunmo-site 仓库、管理共用的 GitHub 令牌，以及个人站页面的本机数据。"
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
            eyebrow="PERSONAL SITE"
            title="个人站信息"
            description="用于管理台展示和打开线上页面，不会修改站点里的 HTML 内容。"
          />
          <form className="settings-form" onSubmit={(event) => void saveSite(event)}>
            <div className="form-grid form-grid--2">
              <FormField label="站点名称" htmlFor="site-title" hint="显示在侧边栏与页面列表中。">
                <input
                  id="site-title"
                  className="input"
                  value={site.siteTitle}
                  onChange={(event) => setSite({ ...site, siteTitle: event.target.value })}
                  placeholder="云墨 · Personal Site"
                />
              </FormField>
              <FormField label="站点地址" htmlFor="site-url" hint="GitHub Pages 或其他线上地址。">
                <input
                  id="site-url"
                  className="input"
                  value={site.siteUrl}
                  onChange={(event) => setSite({ ...site, siteUrl: event.target.value })}
                  placeholder="https://username.github.io/yunmo-site"
                  spellCheck={false}
                />
              </FormField>
              <FormField label="手记目录" htmlFor="notes-dir" hint="例如 notes，用于在页面列表里识别手记。">
                <input
                  id="notes-dir"
                  className="input"
                  value={site.notesDir}
                  onChange={(event) => setSite({ ...site, notesDir: event.target.value })}
                  placeholder="notes"
                  spellCheck={false}
                />
              </FormField>
            </div>
            <div className="settings-actions">
              <Button variant="primary" type="submit" icon={<Save size={16} />} loading={savingSite}>
                保存个人站信息
              </Button>
            </div>
          </form>
        </section>

        <section className="panel settings-section" id="connection">
          <SectionHead
            icon={<FolderGit2 size={20} />}
            eyebrow="GITHUB CONNECTION"
            title="GitHub 连接"
            description="页面文件直接来自这个仓库。当前默认仓库是 YUNMO-universe/yunmo-site 的 master 分支。"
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
              <FormField label="仓库名" htmlFor="repo-name" hint="个人站源码仓库，例如 yunmo-site。">
                <input
                  id="repo-name"
                  className="input"
                  value={conn.repoName}
                  onChange={(event) => setConn({ ...conn, repoName: event.target.value })}
                  spellCheck={false}
                  autoCapitalize="none"
                />
              </FormField>
              <FormField label="源码分支" htmlFor="repo-branch" hint="yunmo-site 当前使用 master。">
                <input
                  id="repo-branch"
                  className="input"
                  value={conn.branch}
                  onChange={(event) => setConn({ ...conn, branch: event.target.value })}
                  spellCheck={false}
                  autoCapitalize="none"
                />
              </FormField>
              <FormField label="手记目录" htmlFor="connection-notes-dir" hint="与页面列表中的手记目录保持一致。">
                <input
                  id="connection-notes-dir"
                  className="input"
                  value={conn.notesDir}
                  onChange={(event) => setConn({ ...conn, notesDir: event.target.value })}
                  spellCheck={false}
                />
              </FormField>
            </div>
            <div className="settings-note">
              <Info size={15} aria-hidden="true" />
              <p>修改仓库或分支后，本机页面会保留，但远端关联会重置为「尚未同步」。下次同步时会先读取远端 HTML，并提示同名冲突。</p>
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
            description="博客与个人站共用这个本机 GitHub 令牌，只用于直接连接 api.github.com，不会发送给其他服务。"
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
              令牌会保存在{storageName}中。推荐使用 Fine-grained personal access token，并同时授予
              <InlineCode>YUNMO-universe/yunmo-universe.github.io</InlineCode> 与
              <InlineCode>YUNMO-universe/yunmo-site</InlineCode> 的 <InlineCode>Contents: Read and write</InlineCode> 权限。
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
            description="两个站点共用当前设备的外观偏好。"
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

        <section className="panel settings-section" id="data">
          <SectionHead
            icon={<TriangleAlert size={20} />}
            eyebrow="LOCAL DATA"
            title="本地数据"
            description="这些操作只影响这台设备上的个人站页面缓存，不会删除 GitHub 上的任何内容。"
          />
          <div className="data-row">
            <div>
              <strong>清空本机页面</strong>
              <p>移除本机保存的 {visiblePages.length} 个个人站页面与同步记录；保留连接设置、访问令牌和站点设置。</p>
            </div>
            <Button variant="ghost" size="sm" icon={<Trash2 size={14} />} onClick={() => setConfirmClear(true)}>
              清空本地页面
            </Button>
          </div>
          <div className="data-row data-row--about">
            <div>
              <strong>关于个人站工作区</strong>
              <p>直接编辑 yunmo-site 的 HTML 页面与手记，可预览网页、用 AI 优化文案，并在指定目录创建新页面；每次同步把本地修改合并为一个原子 Git 提交。</p>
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
          <span>云墨个人站 · 页面在本地编辑，GitHub 是发布源</span>
          <span>所有页面与设置优先保存在这台设备上。</span>
        </footer>
      </div>

      <ConfirmDialog
        open={pendingRemote !== null}
        title="切换个人站连接？"
        description={
          <span>
            本机有 {visiblePages.length} 个页面。保存后它们会保留，但远端关联会重置为「尚未同步」。下次同步时，管理台会把本地页面视为新内容提交到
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
        description="移除后，博客和个人站都只能以只读方式读取公开仓库；未提交的本地修改仍会保留在本机。"
        confirmLabel="移除令牌"
        tone="danger"
        onCancel={() => setConfirmRemoveToken(false)}
        onConfirm={() => void removeToken()}
      />

      <ConfirmDialog
        open={confirmClear}
        title="清空本机个人站页面？"
        description="本机保存的页面与同步记录会被删除。GitHub 上的文件、连接设置与访问令牌不会受影响。清空后需要重新拉取才能取回页面。"
        confirmLabel="清空本地页面"
        tone="danger"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => void clearLocalPages()}
        loading={clearing}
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
