import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, LockKeyhole, PlugZap, RefreshCw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { Button } from './Button';
import { FormField } from './Form';
import { useToast } from './Toast';
import { secureStore } from '../lib/secureStore';
import {
  AI_PRESETS,
  AI_PROVIDER_LABELS,
  normalizeAiEndpoint,
  providerConfig,
  readAiConfig,
  testAiConnection,
  writeAiConfig,
  type AiConfig,
  type AiProvider,
} from '../lib/ai';
import { openExternal, platformName } from '../lib/native';

export function AiSettingsPanel() {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const sectionRef = useRef<HTMLElement>(null);
  const [config, setConfig] = useState<AiConfig>(() => readAiConfig());
  const [keyInput, setKeyInput] = useState('');
  const [keySaved, setKeySaved] = useState(false);
  const [keyVisible, setKeyVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    let active = true;
    void secureStore.ai
      .read()
      .then((value) => {
        if (active) setKeySaved(Boolean(value));
      })
      .catch(() => {
        if (active) toast.error('无法读取 AI 密钥', '当前系统的安全存储不可用。');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  useEffect(() => {
    if (searchParams.get('focus') !== 'ai') return;
    const timer = window.setTimeout(() => {
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [searchParams]);

  const configured = Boolean(
    config.baseUrl.trim() &&
      config.model.trim() &&
      !loading &&
      (keySaved || config.provider === 'custom'),
  );

  const validate = (): string | null => {
    if (!config.baseUrl.trim()) return '请填写 AI 服务地址。';
    if (!config.model.trim()) return '请填写模型名称。';
    try {
      normalizeAiEndpoint(config.baseUrl);
    } catch (error) {
      return error instanceof Error ? error.message : 'AI 服务地址无效。';
    }
    return null;
  };

  const persist = async (notify = true): Promise<boolean> => {
    const error = validate();
    if (error) {
      toast.error('无法保存 AI 设置', error);
      return false;
    }
    const nextKey = keyInput.trim();
    if (config.provider !== 'custom' && !keySaved && !nextKey) {
      toast.error('无法保存 AI 设置', '请填写 API Key，或先在服务商处创建一个。');
      return false;
    }
    setSaving(true);
    try {
      writeAiConfig({
        provider: config.provider,
        baseUrl: config.baseUrl.trim().replace(/\/+$/, ''),
        model: config.model.trim(),
      });
      if (nextKey) {
        await secureStore.ai.write(nextKey);
        setKeySaved(true);
        setKeyInput('');
      }
      if (notify) toast.success('AI 设置已保存', '现在可以在编辑器中调用 AI 优化，也可以从本地文件或文件夹生成内容。');
      return true;
    } catch (error) {
      toast.error('无法保存 AI 设置', error instanceof Error ? error.message : '请稍后重试。');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    await persist();
  };

  const handleTest = async () => {
    if (!(await persist(false))) return;
    setTesting(true);
    try {
      const reply = await testAiConnection();
      toast.success('AI 连接正常', reply ? `服务回复：${reply.slice(0, 40)}` : '服务已响应。');
    } catch (error) {
      toast.error('AI 连接失败', error instanceof Error ? error.message : '请检查服务地址、模型与 API Key。');
    } finally {
      setTesting(false);
    }
  };

  const removeKey = async () => {
    try {
      await secureStore.ai.remove();
      setKeySaved(false);
      toast.success('已移除 AI 密钥', 'AI 配置仍然保留，但需要重新填写密钥后才能调用预设服务。');
    } catch (error) {
      toast.error('无法移除 AI 密钥', error instanceof Error ? error.message : '请稍后重试。');
    }
  };

  const changeProvider = (value: AiProvider) => {
    if (value === 'custom') {
      setConfig((current) => ({ ...current, provider: 'custom' }));
      return;
    }
    setConfig(providerConfig(value));
  };

  return (
    <section className="panel settings-section" id="ai" ref={sectionRef}>
      <div className="settings-head">
        <span className="settings-head__icon" aria-hidden="true"><Sparkles size={20} /></span>
        <div>
          <div className="eyebrow">AI ASSISTANT</div>
          <h2>AI 辅助</h2>
          <p>在编辑器中审阅草稿后，可让 AI 润色、精简、校对或按你的要求优化；也可以在「本地文件生成」中上传文件或文件夹，让 AI 解析并生成初稿。AI 结果不会自动覆盖正文，必须审阅后保存或应用。</p>
        </div>
      </div>

      <div className="token-status-row ai-status-row">
        <div className={`token-status ${configured ? 'is-set' : ''}`}>
          <span className="token-status__icon">
            {configured ? <ShieldCheck size={20} /> : <LockKeyhole size={20} />}
          </span>
          <div>
            <strong>{configured ? 'AI 服务已配置' : 'AI 服务尚未配置'}</strong>
            <span>
              {configured
                ? `${AI_PROVIDER_LABELS[config.provider]} · ${config.model || '未填写模型'}`
                : '填写兼容 OpenAI Chat Completions 的服务地址、模型和 API Key 后即可使用。'}
            </span>
          </div>
        </div>
        {keySaved ? (
          <div className="token-actions">
            <Button variant="ghost" size="sm" icon={<Trash2 size={14} />} onClick={() => void removeKey()}>
              移除 API Key
            </Button>
          </div>
        ) : null}
      </div>

      <form
        className="settings-form ai-settings-form"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
      >
        <div className="form-grid form-grid--2">
          <FormField label="服务预设" htmlFor="ai-provider" hint="选择服务商会自动填入兼容地址与常用模型。">
            <select
              id="ai-provider"
              className="input"
              value={config.provider}
              onChange={(event) => changeProvider(event.target.value as AiProvider)}
            >
              <option value="deepseek">{AI_PRESETS.deepseek.label}</option>
              <option value="openai">{AI_PRESETS.openai.label}</option>
              <option value="custom">自定义 OpenAI 兼容服务</option>
            </select>
          </FormField>
          <FormField label="模型" htmlFor="ai-model" hint="例如 deepseek-chat、gpt-4o-mini 或你自建服务的模型名。">
            <input
              id="ai-model"
              className="input"
              value={config.model}
              onChange={(event) => setConfig((current) => ({ ...current, model: event.target.value }))}
              placeholder="deepseek-chat"
              spellCheck={false}
            />
          </FormField>
        </div>

        <FormField label="API Base URL" htmlFor="ai-base-url" hint="使用 HTTPS；请求会拼接为 /chat/completions。所配置的服务需要允许浏览器跨域请求（CORS）。">
          <input
            id="ai-base-url"
            className="input"
            type="url"
            value={config.baseUrl}
            onChange={(event) => setConfig((current) => ({ ...current, baseUrl: event.target.value }))}
            placeholder="https://api.deepseek.com/v1"
            spellCheck={false}
          />
        </FormField>

        <FormField
          label="API Key"
          htmlFor="ai-api-key"
          hint={`密钥保存在本机的${platformName() === 'android' ? ' Android Keystore' : platformName() === 'windows' ? ' Windows 安全存储' : '浏览器本地存储'}中，不会写入备份文件。`}
        >
          <div className="input-with-action">
            <input
              id="ai-api-key"
              className="input"
              type={keyVisible ? 'text' : 'password'}
              value={keyInput}
              onChange={(event) => setKeyInput(event.target.value)}
              placeholder={keySaved ? '已安全保存，留空则保持不变；输入可替换' : 'sk-…'}
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="button"
              className="input-with-action__button"
              onClick={() => setKeyVisible((visible) => !visible)}
              aria-label={keyVisible ? '隐藏 AI API Key' : '显示 AI API Key'}
            >
              {keyVisible ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </FormField>

        <div className="settings-actions">
          <Button variant="ghost" type="button" icon={<PlugZap size={15} />} loading={testing} disabled={saving || testing} onClick={() => void handleTest()}>
            保存并测试
          </Button>
          <Button variant="primary" type="submit" icon={<KeyRound size={16} />} loading={saving} disabled={testing}>
            保存 AI 设置
          </Button>
        </div>
      </form>

      <div className="settings-note settings-note--quiet">
        <Sparkles size={15} aria-hidden="true" />
        <p>
          AI 请求会把你选择的草稿内容发送到上面配置的服务。结果只会在你点击「应用」后写入正文；AI 也可能出错，
          请在应用前检查事实、代码块与 HTML 结构。DeepSeek 为默认预设；OpenAI 与自定义服务同样使用 Chat Completions。
          {' '}
          <button
            type="button"
            className="text-link text-link--button"
            onClick={() => openExternal('https://platform.deepseek.com/api_keys')}
          >
            获取 DeepSeek API Key
          </button>
        </p>
      </div>

      {testing ? (
        <p className="settings-saving">
          <RefreshCw size={13} className="spin" /> 正在连接 AI 服务…
        </p>
      ) : null}
    </section>
  );
}
