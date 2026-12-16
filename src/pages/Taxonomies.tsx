import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Folder, FolderOpen, PencilLine, Plus, Tag, Tags, Trash2 } from 'lucide-react';
import { useStudioStore } from '../store/studio';
import { useToast } from '../components/Toast';
import { PageHeader } from '../components/PageHeader';
import { Button, IconButton } from '../components/Button';
import { Modal, ConfirmDialog } from '../components/Modal';
import { FormField } from '../components/Form';
import { uniqueStrings } from '../lib/text';

type Kind = 'categories' | 'tags';

interface Item {
  name: string;
  count: number;
}

const COPY: Record<
  Kind,
  { title: string; singular: string; icon: ReactNode; description: string; empty: string; filterKey: string }
> = {
  categories: {
    title: '分类',
    singular: '分类',
    icon: <FolderOpen size={18} />,
    description: '分类像书架，告诉读者这篇文章大致属于哪里。',
    empty: '还没有分类。打开任意文章，在右侧「文章设置」里添加。',
    filterKey: 'category',
  },
  tags: {
    title: '标签',
    singular: '标签',
    icon: <Tag size={18} />,
    description: '标签是关键词，让相关的文章彼此相连。',
    empty: '还没有标签。打开任意文章，在右侧「文章设置」里添加。',
    filterKey: 'tag',
  },
};

export function Taxonomies() {
  const posts = useStudioStore((state) => state.posts);
  const updatePost = useStudioStore((state) => state.updatePost);
  const flushNow = useStudioStore((state) => state.flushNow);
  const createPost = useStudioStore((state) => state.createPost);
  const toast = useToast();
  const navigate = useNavigate();
  const [rename, setRename] = useState<{ kind: Kind; oldName: string; value: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: Kind; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const visible = useMemo(() => posts.filter((post) => !post.deleted), [posts]);
  const data = useMemo(() => {
    const collect = (kind: Kind): Item[] => {
      const map = new Map<string, number>();
      for (const post of visible) {
        for (const value of post[kind]) map.set(value, (map.get(value) ?? 0) + 1);
      }
      return Array.from(map.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
    };
    return { categories: collect('categories'), tags: collect('tags') };
  }, [visible]);

  const applyRename = async () => {
    if (!rename) return;
    const nextName = rename.value.trim();
    if (!nextName) {
      toast.error('名称不能为空');
      return;
    }
    if (nextName === rename.oldName) {
      setRename(null);
      return;
    }
    setBusy(true);
    try {
      const affected = useStudioStore.getState().posts.filter((post) => post[rename.kind].includes(rename.oldName));
      for (const post of affected) {
        const values = uniqueStrings(post[rename.kind].map((value) => (value === rename.oldName ? nextName : value)));
        updatePost(post.id, { [rename.kind]: values });
      }
      setRename(null);
      toast.success(
        `已重命名${COPY[rename.kind].singular}`,
        affected.length
          ? `已更新 ${affected.length} 篇文章，同步后会写入 GitHub。`
          : '这个条目已经在本地更新。',
      );
      if (affected.length) await flushNow();
    } finally {
      setBusy(false);
    }
  };

  const applyDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const affected = useStudioStore.getState().posts.filter((post) => post[deleteTarget.kind].includes(deleteTarget.name));
      for (const post of affected) {
        updatePost(post.id, { [deleteTarget.kind]: post[deleteTarget.kind].filter((value) => value !== deleteTarget.name) });
      }
      const label = deleteTarget.name;
      setDeleteTarget(null);
      toast.success(`已移除${COPY[deleteTarget.kind].singular}「${label}」`, `已从 ${affected.length} 篇文章中移除，同步后生效。`);
      if (affected.length) await flushNow();
    } finally {
      setBusy(false);
    }
  };

  const empty = visible.length === 0;
  const countFor = (target: { kind: Kind; name: string }) =>
    visible.filter((post) => post[target.kind].includes(target.name)).length;
  const renameTargetExists = Boolean(
    rename && data[rename.kind].some((item) => item.name !== rename.oldName && item.name === rename.value.trim()),
  );

  const renderPanel = (kind: Kind) => {
    const copy = COPY[kind];
    const items = data[kind];
    return (
      <section className="panel taxonomy-panel" key={kind}>
        <div className="panel__head">
          <div>
            <div className="eyebrow">{kind === 'categories' ? 'CATEGORIES' : 'TAGS'}</div>
            <h2>
              <span className="taxonomy-title-icon">{copy.icon}</span> {copy.title}
              <span className="taxonomy-title-count">{items.length}</span>
            </h2>
            <p>{copy.description}</p>
          </div>
        </div>
        {items.length ? (
          <div className="taxonomy-list">
            {items.map((item) => (
              <div className="taxonomy-row" key={item.name}>
                <Link
                  to={`/posts?${copy.filterKey}=${encodeURIComponent(item.name)}`}
                  className="taxonomy-row__main"
                >
                  <span className="taxonomy-row__name">{item.name}</span>
                  <span className="taxonomy-row__count">{item.count} 篇</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
                <div className="taxonomy-row__actions">
                  <IconButton
                    label={`重命名${copy.singular} ${item.name}`}
                    size="sm"
                    onClick={() => setRename({ kind, oldName: item.name, value: item.name })}
                  >
                    <PencilLine size={14} />
                  </IconButton>
                  <IconButton
                    label={`删除${copy.singular} ${item.name}`}
                    size="sm"
                    variant="danger"
                    onClick={() => setDeleteTarget({ kind, name: item.name })}
                  >
                    <Trash2 size={14} />
                  </IconButton>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-inline empty-inline--column">
            <span className="empty-inline__icon">
              {kind === 'categories' ? <Folder size={19} /> : <Tags size={19} />}
            </span>
            <div>
              <strong>{empty ? '还没有内容' : `还没有${copy.title}`}</strong>
              <p>{empty ? '写下第一篇文章，或者从 GitHub 同步已有的内容。' : copy.empty}</p>
            </div>
            {empty ? (
              <Button
                variant="secondary"
                size="sm"
                icon={<Plus size={15} />}
                onClick={async () => {
                  try {
                    const post = await createPost();
                    navigate(`/posts/${post.id}`);
                  } catch (error) {
                    toast.error('无法新建文章', error instanceof Error ? error.message : undefined);
                  }
                }}
              >
                新建文章
              </Button>
            ) : null}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="TAXONOMY"
        title="分类与标签"
        description="整理博客的知识结构。重命名和删除会先作用到本地文章，等你同步后才写入 GitHub。"
        actions={
          <Link to="/posts" className="text-link text-link--header">
            全部文章 <ArrowRight size={15} />
          </Link>
        }
      />

      {posts.some((post) => post.dirty) ? (
        <div className="notice-bar">
          <span>这里只展示本机已有的文章。远端新增的文章需要先到「同步中心」拉取，才能在这里整理。</span>
        </div>
      ) : null}

      <div className="taxonomy-grid">
        {renderPanel('categories')}
        {renderPanel('tags')}
      </div>

      <Modal
        open={rename !== null}
        onClose={() => (busy ? undefined : setRename(null))}
        title={rename ? `重命名${COPY[rename.kind].singular}` : ''}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRename(null)} disabled={busy}>
              取消
            </Button>
            <Button variant="primary" onClick={() => void applyRename()} loading={busy}>
              保存
            </Button>
          </>
        }
      >
        {rename ? (
          <FormField
            label={`新的${COPY[rename.kind].singular}名称`}
            htmlFor="taxonomy-rename"
            hint={
              renameTargetExists
                ? '这个名字已经存在，保存后会合并到已有条目。'
                : '会同步更新所有包含这个条目的本地文章。'
            }
          >
            <input
              id="taxonomy-rename"
              className="input"
              value={rename.value}
              onChange={(event) => setRename({ ...rename, value: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void applyRename();
                }
              }}
              autoFocus
            />
          </FormField>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget ? `删除${COPY[deleteTarget.kind].singular}「${deleteTarget.name}」？` : ''}
        description={
          deleteTarget
            ? `这个条目会从所有本地文章中移除${countFor(deleteTarget) ? `（共 ${countFor(deleteTarget)} 篇）` : ''}。同步后，GitHub 上的文章元数据也会更新。`
            : undefined
        }
        confirmLabel="移除"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void applyDelete()}
        loading={busy}
      />
    </div>
  );

}
