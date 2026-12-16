import { useCallback } from 'react';
import { useStudioStore } from '../store/studio';
import { useToast } from '../components/Toast';

export function useSyncAction() {
  const syncing = useStudioStore((state) => state.syncing);
  const token = useStudioStore((state) => state.token);
  const toast = useToast();

  const run = useCallback(async () => {
    if (useStudioStore.getState().syncing) return;
    try {
      await useStudioStore.getState().syncNow();
      const state = useStudioStore.getState();
      const conflicts = state.posts.filter((post) => post.conflict).length;
      if (conflicts) {
        toast.info('同步完成，但有冲突需要处理', `请在「同步中心」处理 ${conflicts} 处冲突。`);
      } else {
        toast.success(state.token ? '已同步' : '已刷新', state.token ? '远端与本地博客内容已对齐。' : '以只读方式从博客读取了最新内容。');
      }
    } catch (error) {
      toast.error(stateLabel(useStudioStore.getState().token), error instanceof Error ? error.message : '请稍后重试。');
    }
  }, [toast]);

  return { run, syncing, token };
}

function stateLabel(token: string | null): string {
  return token ? '同步失败' : '刷新失败';
}
