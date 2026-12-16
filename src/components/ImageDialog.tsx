import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ImagePlus, Link2, LoaderCircle, Upload, X } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { FormField } from './Form';
import { useToast } from './Toast';
import { useStudioStore } from '../store/studio';
import { prepareImageForUpload } from '../lib/images';
import { GitHubClient, explainGitHubError } from '../lib/github';
import { imagePathForFilename, imageUrlForFilename } from '../lib/paths';

interface ImageDialogProps {
  open: boolean;
  onClose: () => void;
  postSlug: string;
  onInsert: (markdown: string) => void;
}

function prettySize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function ImageDialog({ open, onClose, postSlug, onInsert }: ImageDialogProps) {
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [alt, setAlt] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const previewRef = useRef<string>('');
  const toast = useToast();
  const settings = useStudioStore((state) => state.settings);
  const token = useStudioStore((state) => state.token);
  const connection = useStudioStore((state) => state.connection);

  useEffect(() => {
    if (!open) {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      previewRef.current = '';
      setFile(null);
      setPreviewUrl('');
      setAlt('');
      setUrl('');
      setError('');
      setBusy(false);
      setMode('upload');
      setDragOver(false);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  const setSelectedFile = (next: File | null) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = '';
    setFile(next);
    setError('');
    if (next) {
      const nextUrl = URL.createObjectURL(next);
      previewRef.current = nextUrl;
      setPreviewUrl(nextUrl);
      if (!alt) setAlt(next.name.replace(/\.[^.]+$/, ''));
    } else {
      setPreviewUrl('');
    }
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0] ?? null;
    setSelectedFile(next);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragOver(false);
    const next = event.dataTransfer.files?.[0] ?? null;
    if (next) setSelectedFile(next);
  };

  const upload = async () => {
    if (!token) {
      toast.error('上传图片需要 GitHub 写入令牌', '请先到「设置 → GitHub 连接」填写令牌。');
      return;
    }
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const prepared = await prepareImageForUpload(file);
      const safeSlug = postSlug.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36) || 'image';
      const random = Math.random().toString(36).slice(2, 6);
      const filename = `${safeSlug}-${Date.now().toString(36)}-${random}.${prepared.extension}`;
      const path = imagePathForFilename(filename, settings);
      const client = new GitHubClient(settings, token);
      await client.putFile(path, prepared.base64, `content: 上传图片 ${filename}`);
      const imageUrl = imageUrlForFilename(filename, settings);
      onInsert(`![${alt.trim() || '图片'}](${imageUrl})`);
      toast.success('图片已上传', `已保存到 ${path}`);
      onClose();
    } catch (uploadError) {
      const message = explainGitHubError(uploadError);
      setError(message);
      toast.error('图片上传失败', message);
    } finally {
      setBusy(false);
    }
  };

  const insertUrl = () => {
    const value = url.trim();
    if (!value) {
      setError('请输入图片地址。');
      return;
    }
    if (!/^(https?:\/\/|\/)/i.test(value)) {
      setError('图片地址需要以 http(s):// 或 / 开头。');
      return;
    }
    onInsert(`![${alt.trim() || '图片'}](${value})`);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title="插入图片"
      description="上传到 GitHub 后会自动插入 Markdown，发布分支更新后即可在博客显示。"
      size="md"
    >
      <div className="segmented segmented--full" role="tablist" aria-label="图片来源">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'upload'}
          className={mode === 'upload' ? 'is-active' : ''}
          onClick={() => {
            setMode('upload');
            setError('');
          }}
        >
          <ImagePlus size={15} /> 上传图片
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'url'}
          className={mode === 'url' ? 'is-active' : ''}
          onClick={() => {
            setMode('url');
            setError('');
          }}
        >
          <Link2 size={15} /> 图片链接
        </button>
      </div>

      {mode === 'upload' ? (
        <div className="image-upload">
          {!token ? (
            <div className="callout callout--warning">
              <strong>当前为只读模式</strong>
              <p>上传图片需要能写入仓库 Contents 的 GitHub 令牌。也可以切换到「图片链接」直接插入外链。</p>
            </div>
          ) : connection.mode === 'readonly' ? (
            <div className="callout callout--warning">
              <strong>令牌可能没有写入权限</strong>
              <p>如果上传失败，请确认令牌对该仓库至少拥有 Contents 的读写权限。</p>
            </div>
          ) : null}

          <label
            htmlFor="image-file-input"
            className={`dropzone ${dragOver ? 'is-dragover' : ''} ${previewUrl ? 'dropzone--preview' : ''}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
            <input
              id="image-file-input"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="visually-hidden"
              onChange={handleFile}
              disabled={busy}
            />
            {previewUrl ? (
              <img src={previewUrl} alt="" className="dropzone__preview" />
            ) : (
              <span className="dropzone__icon">
                <Upload size={22} />
              </span>
            )}
            <span className="dropzone__text">
              {file ? (
                <>
                  <strong>{file.name}</strong>
                  <small>{prettySize(file.size)} · 点击可重新选择</small>
                </>
              ) : (
                <>
                  <strong>选择图片，或拖到这里</strong>
                  <small>PNG / JPG / WebP / GIF · 编辑时自动压缩为 WebP（GIF 保留动画）</small>
                </>
              )}
            </span>
            {previewUrl ? (
              <button
                type="button"
                className="dropzone__remove"
                aria-label="移除已选图片"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  setSelectedFile(null);
                }}
              >
                <X size={14} />
              </button>
            ) : null}
          </label>

          <FormField label="图片说明（alt）" htmlFor="image-alt">
            <input
              id="image-alt"
              className="input"
              value={alt}
              onChange={(event) => setAlt(event.target.value)}
              placeholder="描述图片内容，方便搜索与无障碍阅读"
              maxLength={120}
            />
          </FormField>

          {error ? <p className="form-error" role="alert">{error}</p> : null}

          <div className="modal-actions-row">
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              取消
            </Button>
            <Button
              variant="primary"
              onClick={upload}
              disabled={!file || !token}
              loading={busy}
              icon={<ImagePlus size={16} />}
            >
              上传并插入
            </Button>
          </div>
        </div>
      ) : (
        <div className="image-upload">
          <FormField label="图片地址" htmlFor="image-url" hint="可以填写外链，也可以填写站内路径，例如 /images/studio/photo.webp">
            <input
              id="image-url"
              className="input"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://… 或 /images/…"
              autoFocus
            />
          </FormField>
          <FormField label="图片说明（alt）" htmlFor="image-alt-url">
            <input
              id="image-alt-url"
              className="input"
              value={alt}
              onChange={(event) => setAlt(event.target.value)}
              placeholder="描述图片内容"
              maxLength={120}
            />
          </FormField>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="modal-actions-row">
            <Button variant="ghost" onClick={onClose}>
              取消
            </Button>
            <Button variant="primary" onClick={insertUrl} icon={<Link2 size={16} />}>
              插入图片
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
