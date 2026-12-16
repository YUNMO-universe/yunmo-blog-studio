import { useMemo, useState } from 'react';
import { CloudOff, Eye, TriangleAlert } from 'lucide-react';
import type { Post } from '../types';
import { useStudioStore } from '../store/studio';
import { useToast } from './Toast';
import { Button } from './Button';
import { Modal, ConfirmDialog } from './Modal';
import { MarkdownPreview } from './MarkdownPreview';
import { parseFrontMatter } from '../lib/frontmatter';
import { toDateInput } from '../lib/dates';

interface ConflictCardProps {
  post: Post;
}

export function ConflictCard({ post }: ConflictCardProps) {
  const conflict = post.conflict;
  const resolveConflict = useStudioStore((state) => state.resolveConflict);
  const settings = useStudioStore((state) => state.settings);
  const toast = useToast();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirm, setConfirm] = useState<'local' | 'remote' | null>(null);
  const [busy, setBusy] = useState(false);

  const remote = useMemo(() => {
    if (!conflict?.remoteContent) return null;
    try {
      const parsed = parseFrontMatter(conflict.remoteContent);
      const title = typeof parsed.data.title === 'string' ? parsed.data.title : '远端版本';
      const description = typeof parsed.data.description === 'string' ? parsed.data.description : '';
      const date = parsed.data.date ? toDateInput(parsed.data.date) : undefined;
      return { title, description, date, content: parsed.content };
    } catch {
      return { title: '远端版本', description: '', date: undefined, content: conflict.remoteContent };
    }
  }, [conflict?.remoteContent]);

  if (!conflict) return null;

  const remoteMissing = conflict.remoteContent === undefined;
  const localLabel = post.deleted ? '仍然删除' : remoteMissing ? '保留本地' : conflict.kind === 'path-exists' ? '用本地覆盖远端' : '保留本地版本';
  const remoteLabel = post.deleted ? '恢复远端版本' : remoteMissing ? '接受远端删除' : '采用远端版本';

  const labels = {
    local: {
      title: post.deleted ? '仍然删除这篇文章？' : '保留本地版本？',
      description: post.deleted
        ? '远端上的这篇文章会在下次同步时被删除。'
        : remoteMissing
          ? '本地文章会作为新文件重新发布到 GitHub。'
          : conflict.kind === 'path-exists'
            ? 'GitHub 上的同名文件会被你的本地文章覆盖。'
            : '你的本地内容会在下次同步时覆盖 GitHub 上的版本。',
      confirm: localLabel,
    },
    remote: {
      title: '采用远端版本？',
      description: remoteMissing
        ? '远端文件已不存在，本地这篇文章会从管理台移除。'
        : post.deleted
          ? '这篇文章会恢复为 GitHub 上的内容，删除操作取消。'
          : '本地的修改会被远端内容覆盖，且无法撤销。',
      confirm: remoteLabel,
    },
  } as const;

  const doResolve = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      await resolveConflict(post.id, confirm);
      toast.success(confirm === 'remote' ? '已采用远端版本' : '已保留本地版本', confirm === 'remote' ? '本地内容已与远端对齐。' : '下次同步时会用你的版本覆盖远端内容。');
      setConfirm(null);
    } catch (error) {
      toast.error('无法解决冲突', error instanceof Error ? error.message : '请稍后重试。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={`conflict-card ${post.deleted ? 'conflict-card--tombstone' : ''}`}>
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
        tone={confirm === 'remote' && !post.deleted ? 'danger' : 'default'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void doResolve()}
        loading={busy}
      />

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={remote?.title || '远端版本'}
        description={remote?.date ? `远端版本 · ${remote.date.replace('T', ' ')}` : '远端版本'}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setPreviewOpen(false)}>
            关闭
          </Button>
        }
      >
        {remote ? (
          <>
            {remote.description ? <p className="remote-preview__description">{remote.description}</p> : null}
            <div className="remote-preview">
              <MarkdownPreview source={remote.content} settings={settings} />
            </div>
          </>
        ) : (
          <p>远端已没有这篇文章。</p>
        )}
      </Modal>
    </>
  );
}
