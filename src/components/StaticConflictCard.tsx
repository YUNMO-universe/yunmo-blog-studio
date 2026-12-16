import { useState } from 'react';
import { CloudOff, Code2, Eye, TriangleAlert } from 'lucide-react';
import type { StaticPage } from '../types';
import { useStaticStore } from '../store/staticStudio';
import { useToast } from './Toast';
import { Button } from './Button';
import { Modal, ConfirmDialog } from './Modal';
import { parseHtmlPage } from '../lib/staticSite';

export function StaticConflictCard({ page }: { page: StaticPage }) {
  const conflict = page.conflict;
  const resolveConflict = useStaticStore((state) => state.resolveConflict);
  const toast = useToast();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirm, setConfirm] = useState<'local' | 'remote' | null>(null);
  const [busy, setBusy] = useState(false);

  if (!conflict) return null;
  const remoteMissing = conflict.remoteContent === undefined;
  const localLabel = page.deleted
    ? '仍然删除'
    : remoteMissing
      ? '保留本地'
      : conflict.kind === 'path-exists'
        ? '用本地覆盖远端'
        : conflict.kind === 'deleted'
          ? '重新发布本地'
          : '保留本地版本';
  const remoteLabel = page.deleted ? '恢复远端版本' : remoteMissing ? '接受远端删除' : '采用远端版本';

  const labels = {
    local: {
      title: page.deleted ? '仍然删除这个页面？' : '保留本地版本？',
      description: page.deleted
        ? '下次同步时，远端上的这个 HTML 文件会被删除。'
        : remoteMissing
          ? '本地页面会作为一个新文件重新发布到 GitHub。'
          : conflict.kind === 'path-exists'
            ? 'GitHub 上的同名文件会被你的本地页面覆盖。'
            : '你的本地 HTML 会在下次同步时覆盖 GitHub 上的版本。',
      confirm: localLabel,
    },
    remote: {
      title: '采用远端版本？',
      description: remoteMissing
        ? '远端文件已不存在，本地这个页面会从管理台移除。'
        : page.deleted
          ? '这个页面会恢复为 GitHub 上的内容，删除操作取消。'
          : '本地的修改会被远端 HTML 覆盖，且无法撤销。',
      confirm: remoteLabel,
    },
  } as const;

  const doResolve = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      await resolveConflict(page.id, confirm);
      toast.success(
        confirm === 'remote' ? '已采用远端版本' : '已保留本地版本',
        confirm === 'remote' ? '本地页面已与远端对齐。' : '下次同步时会用你的版本覆盖远端页面。',
      );
      setConfirm(null);
    } catch (error) {
      toast.error('无法解决冲突', error instanceof Error ? error.message : '请稍后重试。');
    } finally {
      setBusy(false);
    }
  };

  const remoteMeta = conflict.remoteContent ? parseHtmlPage(conflict.remoteContent, page.path) : null;

  return (
    <>
      <div className={`conflict-card ${page.deleted ? 'conflict-card--tombstone' : ''}`}>
        <span className="conflict-card__icon" aria-hidden="true">
          <TriangleAlert size={19} />
        </span>
        <div className="conflict-card__body">
          <strong>与 GitHub 上的内容发生冲突</strong>
          <p>{conflict.message} 继续同步前，需要先决定保留哪一边。</p>
          <div className="conflict-card__actions">
            <Button variant="primary" size="sm" onClick={() => setConfirm('local')}>
              {localLabel}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setConfirm('remote')}>
              {remoteLabel}
            </Button>
            {!remoteMissing ? (
              <Button variant="ghost" size="sm" icon={<Eye size={15} />} onClick={() => setPreviewOpen(true)}>
                查看远端
              </Button>
            ) : (
              <span className="conflict-card__note"><CloudOff size={14} /> 远端文件不存在</span>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        title={confirm ? labels[confirm].title : ''}
        description={confirm ? labels[confirm].description : undefined}
        confirmLabel={confirm ? labels[confirm].confirm : undefined}
        tone={confirm === 'remote' && !page.deleted ? 'danger' : 'default'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void doResolve()}
        loading={busy}
      />

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={remoteMeta?.title || '远端版本'}
        description={`远端版本 · ${page.path}`}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setPreviewOpen(false)}>
            关闭
          </Button>
        }
      >
        <div className="static-remote-meta">
          <Code2 size={15} aria-hidden="true" />
          <span>HTML 源码</span>
        </div>
        <pre className="static-source-preview">{conflict.remoteContent}</pre>
      </Modal>
    </>
  );
}
