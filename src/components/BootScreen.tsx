import { LoaderCircle, RefreshCw } from 'lucide-react';
import { useStudioStore } from '../store/studio';
import { LogoMark } from './Brand';
import { Button } from './Button';
import { APP_VERSION } from '../lib/version';

export function BootScreen() {
  const bootError = useStudioStore((state) => state.bootError);
  const init = useStudioStore((state) => state.init);

  return (
    <div className="boot-screen">
      <div className="boot-screen__glow" aria-hidden="true" />
      <div className="boot-screen__card">
        <div className="boot-screen__brand">
          <LogoMark size={68} />
          <div className="eyebrow">YUNMO BLOG STUDIO</div>
          <h1>云墨博客工作台</h1>
          <p>把写作留在本机，把发布交给一次同步。</p>
        </div>
        {bootError ? (
          <div className="boot-screen__error" role="alert">
            <strong>无法打开本地资料库</strong>
            <p>{bootError}</p>
            <Button variant="primary" icon={<RefreshCw size={16} />} onClick={() => void init()}>
              重新尝试
            </Button>
            <p className="boot-screen__hint">如果问题持续出现，请检查浏览器或应用的本地存储权限。</p>
          </div>
        ) : (
          <div className="boot-screen__loading">
            <LoaderCircle size={19} className="spin" aria-hidden="true" />
            正在打开你的博客资料库…
          </div>
        )}
      </div>
      <span className="boot-screen__version">v{APP_VERSION}</span>
    </div>
  );
}
