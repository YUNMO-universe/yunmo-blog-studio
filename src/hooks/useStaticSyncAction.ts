import { useCallback } from 'react';
import { useStaticStore } from '../store/staticStudio';
import { useToast } from '../components/Toast';

export function useStaticSyncAction() {
  const syncing = useStaticStore((state) => state.syncing);
  const token = useStaticStore((state) => state.token);
  const toast = useToast();

  const run = useCallback(async () => {
    if (useStaticStore.getState().syncing) return;
    try {
      await useStaticStore.getState().syncNow();
      const state = useStaticStore.getState();
      const conflicts = state.pages.filter((page) => page.conflict).length;
      if (conflicts) {
        toast.info('同步完成，但有冲突需要处理', `请在「同步中心」处理 ${conflicts} 处冲突。`);
      } else {
        toast.success(
          state.token ? '已同步' : '已刷新',
          state.token ? '远端与本地个人站页面已对齐。' : '以只读方式从个人站仓库读取了最新页面。',
        );
      }
    } catch (error) {
      toast.error(useStaticStore.getState().token ? '同步失败' : '刷新失败', error instanceof Error ? error.message : '请稍后重试。');
    }
  }, [toast]);

  return { run, syncing, token };
}
