import { useEffect } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useStaticStore } from '../store/staticStudio';
import { StaticBoot } from '../components/StaticBoot';
import { StaticShell } from '../components/StaticLayout';
import { StaticPages } from './StaticPages';
import { StaticEditor } from './StaticEditor';
import { StaticSyncCenter } from './StaticSyncCenter';
import { StaticSettings } from './StaticSettings';
import { applyThemeToDocument, onDesktopMenu } from '../lib/native';
import { installBackHandler, installSaveBridge } from '../lib/back';
import { useStaticSyncAction } from '../hooks/useStaticSyncAction';
import { SITE_HOME, SITE_PAGES, SITE_SETTINGS, SITE_SYNC } from '../lib/workspaces';
import { useAddDialogStore } from '../store/addDialog';
import { useImportDialogStore } from '../store/importDialog';

export function StaticWorkspace() {
  const ready = useStaticStore((state) => state.ready);
  const settings = useStaticStore((state) => state.settings);
  const init = useStaticStore((state) => state.init);

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    if (!ready) return;
    applyThemeToDocument(settings.theme);
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return undefined;
    const handleChange = () => {
      if (useStaticStore.getState().settings.theme === 'system') applyThemeToDocument('system');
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
      void useStaticStore.getState().flushNow();
    };
    const visibility = () => {
      if (document.visibilityState === 'hidden') handler();
    };
    window.addEventListener('pagehide', handler);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('pagehide', handler);
      document.removeEventListener('visibilitychange', visibility);
      void useStaticStore.getState().flushNow();
    };
  }, [ready]);

  if (!ready) return <StaticBoot />;
  return <StaticRoutes />;
}

function StaticRoutes() {
  const navigate = useNavigate();
  const { run: sync } = useStaticSyncAction();

  useEffect(() => {
    return onDesktopMenu(async (type) => {
      if (type === 'new-post') {
        useAddDialogStore.getState().openAdd('site');
      } else if (type === 'import-local') {
        useImportDialogStore.getState().openImport('site');
      } else if (type === 'sync') {
        await sync();
      } else if (type === 'settings' || type === 'about') {
        navigate(SITE_SETTINGS);
      }
    });
  }, [navigate, sync]);

  return (
    <Routes>
      <Route element={<StaticShell />}>
        <Route path={SITE_HOME} element={<Navigate to={SITE_PAGES} replace />} />
        <Route path={SITE_PAGES} element={<StaticPages />} />
        <Route path={`${SITE_PAGES}/:id`} element={<StaticEditor />} />
        <Route path={SITE_SYNC} element={<StaticSyncCenter />} />
        <Route path={SITE_SETTINGS} element={<StaticSettings />} />
        <Route path="*" element={<Navigate to={SITE_PAGES} replace />} />
      </Route>
    </Routes>
  );
}
