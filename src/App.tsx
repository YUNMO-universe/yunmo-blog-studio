import { useEffect } from 'react';
import { HashRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useStudioStore } from './store/studio';
import { ToastProvider } from './components/Toast';
import { AppShell } from './components/Layout';
import { BootScreen } from './components/BootScreen';
import { Dashboard } from './pages/Dashboard';
import { Posts } from './pages/Posts';
import { Editor } from './pages/Editor';
import { Taxonomies } from './pages/Taxonomies';
import { SyncCenter } from './pages/SyncCenter';
import { Settings } from './pages/Settings';
import { NotFound } from './pages/NotFound';
import { StaticWorkspace } from './pages/StaticWorkspace';
import { AddContentDialog } from './components/AddContentDialog';
import { LocalImportDialog } from './components/LocalImportDialog';
import { useAddDialogStore } from './store/addDialog';
import { useImportDialogStore } from './store/importDialog';
import { applyThemeToDocument, onDesktopMenu } from './lib/native';
import { useSyncAction } from './hooks/useSyncAction';
import { installBackHandler, installSaveBridge } from './lib/back';
import { isStaticWorkspace, SITE_PAGES, SITE_SETTINGS } from './lib/workspaces';

export default function App() {
  return (
    <HashRouter>
      <ScrollToTop />
      <ToastProvider>
        <WorkspaceGate />
        <AddContentDialog />
        <LocalImportDialog />
      </ToastProvider>
    </HashRouter>
  );
}

function ScrollToTop() {
  const location = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  return null;
}

function WorkspaceGate() {
  const location = useLocation();
  return isStaticWorkspace(location.pathname) ? <StaticWorkspace /> : <BlogWorkspace />;
}

function BlogWorkspace() {
  const ready = useStudioStore((state) => state.ready);
  const settings = useStudioStore((state) => state.settings);
  const init = useStudioStore((state) => state.init);

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    if (!ready) return;
    applyThemeToDocument(settings.theme);
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return undefined;
    const handleChange = () => {
      if (useStudioStore.getState().settings.theme === 'system') applyThemeToDocument('system');
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [ready, settings.theme]);

  useEffect(() => {
    if (!ready) return;
    const uninstallBack = installBackHandler();
    const uninstallSave = installSaveBridge();
    return () => {
      uninstallBack();
      uninstallSave();
    };
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    const handler = () => {
      void useStudioStore.getState().flushNow();
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden') handler();
    };
    window.addEventListener('pagehide', handler);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('pagehide', handler);
      document.removeEventListener('visibilitychange', visibility);
      void useStudioStore.getState().flushNow();
    };
  }, [ready]);

  if (!ready) return <BootScreen />;
  return <BlogRoutes />;
}

function BlogRoutes() {
  const navigate = useNavigate();
  const { run: sync } = useSyncAction();

  useEffect(() => {
    return onDesktopMenu(async (type) => {
      if (type === 'new-post') {
        useAddDialogStore.getState().openAdd('blog');
      } else if (type === 'import-local') {
        useImportDialogStore.getState().openImport('blog');
      } else if (type === 'sync') {
        await sync();
      } else if (type === 'settings' || type === 'about') {
        navigate('/settings');
      }
    });
  }, [navigate, sync]);

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Dashboard />} />
        <Route path="posts" element={<Posts />} />
        <Route path="posts/:id" element={<Editor />} />
        <Route path="taxonomy" element={<Taxonomies />} />
        <Route path="sync" element={<SyncCenter />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
