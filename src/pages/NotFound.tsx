import { ArrowLeft, Compass } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/Button';
import { LogoMark } from '../components/Brand';

export function NotFound() {
  const navigate = useNavigate();
  return (
    <div className="missing-page">
      <LogoMark size={58} />
      <div className="eyebrow">404 · LOST PAGE</div>
      <h1>这一页走丢了</h1>
      <p>它可能被移动、删除，或者从未存在过。回到工作台，继续写下一篇文章。</p>
      <Button variant="primary" icon={<ArrowLeft size={16} />} onClick={() => navigate('/')}>
        回到概览
      </Button>
    </div>
  );
}
