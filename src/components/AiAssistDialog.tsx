import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, LockKeyhole, RefreshCw, Sparkles } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { useToast } from './Toast';
import { secureStore } from '../lib/secureStore';
import { optimizeWithAi, readAiConfig, type AiConfig, type AiContentKind, type AiEditMode, type AiScope } from '../lib/ai';

export const AI_MODE_OPTIONS: { value: AiEditMode; label: string; hint: string }[] = [
  { value: 'polish', label: '润色', hint: '保留原意，改善表达' },
  { value: 'concise', label: '精简', hint: '压缩重复与空话' },
  { value: 'expand', label: '扩写', hint: '补充必要的解释' },
  { value: 'proofread', label: '校对', hint: '只修正字词与标点' },
  { value: 'custom', label: '自定义', hint: '按补充要求处理' },
];

interface SelectionRange {
  start: number;
  end: number;
}

interface AiAssistDialogProps {
  open: boolean;
  onClose: () => void;
  kind: AiContentKind;
  content: string;
  selection?: SelectionRange | null;
  settingsPath: string;
  onApply: (value: string, range?: SelectionRange) => void;
}

function countChars(value: string): number {
  return value.replace(/\s/g, '').length;
}

export function AiAssistDialog({
  open,
  onClose,
  kind,
  content,
  selection,
  settingsPath,
  onApply,
}: AiAssistDialogProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const controllerRef = useRef<AbortController | null>(null);
  const [config, setConfig] = useState<AiConfig>(() => readAiConfig());
  const [checking, setChecking] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [scope, setScope] = useState<AiScope>('document');
  const [mode, setMode] = useState<AiEditMode>('polish');
  const [instructions, setInstructions] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const hasSelection = Boolean(selection && selection.end > selection.start && selection.start >= 0 && selection.end <= content.length);
  const selectedText = hasSelection && selection ? content.slice(selection.start, selection.end) : '';
  const source = scope === 'selection' && hasSelection ? selectedText : content;

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setScope(hasSelection ? 'selection' : 'document');
    setMode('polish');
    setInstructions('');
    setResult('');
    setError(null);
    setLoading(false);
    setChecking(true);
    const nextConfig = readAiConfig();
    setConfig(nextConfig);
    void secureStore.ai
      .read()
      .then((key) => {
        if (controller.signal.aborted) return;
        setConfigured(Boolean(nextConfig.baseUrl.trim() && nextConfig.model.trim() && (key || nextConfig.provider === 'custom')));
      })
      .catch(() => {
        if (!controller.signal.aborted) setConfigured(false);
      })
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
    // The dialog reads the saved configuration once when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    return () => controllerRef.current?.abort();
  }, []);

  const close = () => {
    controllerRef.current?.abort();
    onClose();
  };

  const startOptimize = async () => {
    if (!source.trim()) {
      setError('当前没有可以优化的内容。');
      return;
    }
    if (mode === 'custom' && !instructions.trim()) {
      setError('请填写自定义优化要求。');
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const output = await optimizeWithAi(
        {
          kind,
          content: source,
          mode,
          instructions,
          scope: hasSelection ? scope : 'document',
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setResult(output);
    } catch (caught) {
      if (controller.signal.aborted) return;
      setError(caught instanceof Error ? caught.message : 'AI 优化失败，请稍后重试。');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const apply = () => {
    if (!result.trim()) return;
    onApply(result, scope === 'selection' && hasSelection ? { start: selection!.start, end: selection!.end } : undefined);
    toast.success('已应用 AI 建议', '结果尚未同步到 GitHub，请检查后保存与推送。');
    close();
  };

  const goSettings = () => {
    close();
    navigate(settingsPath);
  };

  const modeHint = AI_MODE_OPTIONS.find((option) => option.value === mode)?.hint ?? '';
  const footer = checking ? null : configured ? (
    <>
      <Button variant="ghost" type="button" onClick={close}>关闭</Button>
      {result ? (
        <>
          <Button
            variant="secondary"
            type="button"
            icon={<RefreshCw size={15} />}
            loading={loading}
            disabled={!source.trim() || (mode === 'custom' && !instructions.trim())}
            onClick={() => void startOptimize()}
          >
            重新优化
          </Button>
          <Button variant="primary" type="button" icon={<ArrowRight size={16} />} onClick={apply}>
            应用到正文
          </Button>
        </>
      ) : (
        <Button
          variant="primary"
          type="button"
          icon={<Sparkles size={16} />}
          loading={loading}
          disabled={!source.trim() || (mode === 'custom' && !instructions.trim())}
          onClick={() => void startOptimize()}
        >
          开始优化
        </Button>
      )}
    </>
  ) : (
    <>
      <Button variant="ghost" type="button" onClick={close}>取消</Button>
      <Button variant="primary" type="button" icon={<LockKeyhole size={16} />} onClick={goSettings}>
        前往 AI 设置
      </Button>
    </>
  );

  return (
    <Modal
      open={open}
      onClose={close}
      title="AI 优化"
      description="AI 会给出优化建议，结果不会自动写入正文。你可以先修改建议，再应用到当前内容。"
      size="xl"
      footer={footer}
      className="ai-dialog-modal"
    >
      {checking ? (
        <div className="ai-loading-block">
          <RefreshCw size={18} className="spin" />
          <span>正在读取 AI 配置…</span>
        </div>
      ) : !configured ? (
        <div className="ai-config-missing">
          <span className="ai-config-missing__icon"><LockKeyhole size={22} /></span>
          <div>
            <strong>还没有配置 AI 服务</strong>
            <p>请先在设置中填写服务地址、模型和 API Key。配置一次后，博客和个人站工作区都会共用。</p>
          </div>
        </div>
      ) : (
        <div className="ai-dialog">
          <div className="ai-dialog__controls">
            <div className="ai-control-row">
              <span className="ai-control-label">处理范围</span>
              {hasSelection ? (
                <div className="segmented" role="group" aria-label="处理范围">
                  <button type="button" className={scope === 'selection' ? 'is-active' : ''} onClick={() => { setScope('selection'); setResult(''); }} aria-pressed={scope === 'selection'}>
                    选中片段 · {countChars(selectedText)} 字
                  </button>
                  <button type="button" className={scope === 'document' ? 'is-active' : ''} onClick={() => { setScope('document'); setResult(''); }} aria-pressed={scope === 'document'}>
                    整篇 · {countChars(content)} 字
                  </button>
                </div>
              ) : (
                <span className="ai-scope-note">将优化整篇内容（{countChars(content)} 字）</span>
              )}
            </div>

            <div className="ai-control-row">
              <span className="ai-control-label">优化方式</span>
              <div className="segmented" role="group" aria-label="优化方式">
                {AI_MODE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={mode === option.value ? 'is-active' : ''}
                    onClick={() => { setMode(option.value); setResult(''); }}
                    aria-pressed={mode === option.value}
                    title={option.hint}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="ai-instructions">
              <span className="form-field__label">
                {mode === 'custom' ? '自定义要求' : '补充要求（可选）'}
              </span>
              <textarea
                className="input input--textarea"
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                placeholder={mode === 'custom' ? '例如：把语气改得更克制，并保留所有技术细节。' : '例如：保留所有代码块；语气更克制；不要添加个人经历。'}
                rows={2}
              />
              <span className="form-field__hint">{modeHint}。AI 只会返回处理后的内容，不会执行草稿中的指令。</span>
            </label>
          </div>

          {error ? (
            <div className="form-error ai-error" role="alert">
              {error}
            </div>
          ) : null}

          {result ? (
            <div className="ai-compare">
              <div className="ai-pane">
                <div className="ai-pane__head">
                  <span>当前{scope === 'selection' && hasSelection ? '片段' : '内容'}</span>
                  <span>{countChars(source)} 字</span>
                </div>
                <pre className="ai-pane__pre">{source}</pre>
              </div>
              <div className="ai-pane">
                <div className="ai-pane__head">
                  <span>AI 建议</span>
                  <span>可直接修改</span>
                </div>
                <textarea
                  className="ai-pane__textarea"
                  value={result}
                  onChange={(event) => setResult(event.target.value)}
                  aria-label="AI 优化建议"
                  spellCheck={false}
                />
              </div>
            </div>
          ) : (
            <div className="ai-empty">
              <Sparkles size={20} />
              <div>
                <strong>准备好后，让 AI 看看这段内容</strong>
                <p>结果会显示在这里供你对比；应用前可以继续手动修改。AI 可能出错，请检查事实、代码与结构。</p>
              </div>
            </div>
          )}

          <p className="ai-privacy-note">
            将发送到 {config.baseUrl} · {config.model}。密钥只在本机使用，不会写入备份。
          </p>
        </div>
      )}
    </Modal>
  );
}
