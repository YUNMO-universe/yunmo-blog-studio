import { LoaderCircle, RefreshCw } from 'lucide-react';
import { useStaticStore } from '../store/staticStudio';
import { LogoMark } from './Brand';
import { Button } from './Button';
import { APP_VERSION } from '../lib/version';

export function StaticBoot() {
  const bootError = useStaticStore((state) => state.bootError);
  const init = useStaticStore((state) => state.init);

  return (
    <div className="boot-screen">
      <div className="boot-screen__glow" aria-hidden="true" />
      <div className="boot-screen__card">
        <div className="boot-screen__brand">
          <LogoMark size={68} />
          <div className="eyebrow">YUNMO PERSONAL SITE</div>
          <h1>云墨 · 个人站</h1>
          <p>把项目、手记与近况，留在自己的页面上。</p>
        </div>
        {bootError ? (
          <div className="boot-screen__error" role="alert">
            <strong>无法打开个人站资料库</strong>
            <p>{bootError}</p>
            <Button variant="primary" icon={<RefreshCw size={16} />} onClick={() => void init()}>
              重新尝试
            </Button>
            <p className="boot-screen__hint">如果问题持续出现，请检查本地存储权限。</p>
          </div>
        ) : (
          <div className="boot-screen__loading">
            <LoaderCircle size={19} className="spin" aria-hidden="true" />
            正在打开个人站资料库…
          </div>
        )}
      </div>
      <span className="boot-screen__version">v{APP_VERSION}</span>
    </div>
  );
}
