import { useEffect, useState } from 'react';
import { ExternalLink, Monitor, Smartphone } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { openExternal } from '../lib/native';
import { cn } from '../lib/cn';

interface SitePreviewDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  siteName: string;
  documentHtml: string;
  liveUrl: string;
}

export function SitePreviewDialog({ open, onClose, title, siteName, documentHtml, liveUrl }: SitePreviewDialogProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  useEffect(() => {
    if (open) setViewport('desktop');
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`网页预览 · ${title || '未命名内容'}`}
      description={`使用「${siteName}」当前线上样式渲染本地内容。为安全起见，预览会移除并停用页面脚本；完整交互请在浏览器中打开。`}
      size="xl"
      className="site-preview-modal"
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>关闭</Button>
          <Button variant="secondary" type="button" icon={<ExternalLink size={15} />} onClick={() => openExternal(liveUrl)}>
            在浏览器打开
          </Button>
        </>
      }
    >
      <div className="site-preview">
        <div className="site-preview__toolbar">
          <div className="segmented" role="group" aria-label="预览尺寸">
            <button
              type="button"
              className={viewport === 'desktop' ? 'is-active' : ''}
              aria-pressed={viewport === 'desktop'}
              onClick={() => setViewport('desktop')}
            >
              <Monitor size={14} /> 桌面
            </button>
            <button
              type="button"
              className={viewport === 'mobile' ? 'is-active' : ''}
              aria-pressed={viewport === 'mobile'}
              onClick={() => setViewport('mobile')}
            >
              <Smartphone size={14} /> 手机
            </button>
          </div>
          <span className="site-preview__meta">本地草稿 · 线上样式与资源</span>
        </div>
        <div className="site-preview__stage">
          <iframe
            title={`${siteName} 网页预览`}
            className={cn('site-preview__frame', viewport === 'mobile' && 'site-preview__frame--mobile')}
            srcDoc={documentHtml}
            sandbox=""
            referrerPolicy="no-referrer"
          />
        </div>
      </div>
    </Modal>
  );
}
