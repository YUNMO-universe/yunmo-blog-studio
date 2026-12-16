import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AI_CONFIG_KEY,
  buildAiMessages,
  defaultAiConfig,
  normalizeAiEndpoint,
  providerConfig,
  readAiConfig,
  stripAiFences,
  writeAiConfig,
} from '../src/lib/ai';

function createWindow() {
  const values = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  vi.stubGlobal('window', { localStorage });
  return localStorage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AI configuration', () => {
  it('falls back to DeepSeek and persists an OpenAI-compatible configuration', () => {
    const storage = createWindow();
    expect(readAiConfig()).toEqual(defaultAiConfig());
    writeAiConfig({ provider: 'custom', baseUrl: 'https://ai.example.test/v1', model: 'demo-model' });
    expect(JSON.parse(storage.getItem(AI_CONFIG_KEY) || '{}')).toMatchObject({ provider: 'custom' });
    expect(readAiConfig()).toEqual({ provider: 'custom', baseUrl: 'https://ai.example.test/v1', model: 'demo-model' });
  });

  it('provides provider presets', () => {
    expect(providerConfig('deepseek')).toMatchObject({ baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' });
    expect(providerConfig('openai')).toMatchObject({ baseUrl: 'https://api.openai.com/v1' });
    expect(providerConfig('custom')).toEqual({ provider: 'custom', baseUrl: '', model: '' });
  });
});

describe('normalizeAiEndpoint', () => {
  it('appends the chat completions path and keeps an explicit endpoint', () => {
    expect(normalizeAiEndpoint('https://api.deepseek.com/v1/')).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(normalizeAiEndpoint('https://api.deepseek.com/v1/chat/completions')).toBe('https://api.deepseek.com/v1/chat/completions');
  });

  it('rejects insecure and malformed URLs', () => {
    expect(() => normalizeAiEndpoint('http://api.deepseek.com/v1')).toThrow(/https/);
    expect(() => normalizeAiEndpoint('not a url')).toThrow(/有效/);
  });
});

describe('buildAiMessages', () => {
  it('keeps Markdown structure constraints and treats the draft as data', () => {
    const messages = buildAiMessages({
      kind: 'markdown',
      content: '## 标题\n\n正文',
      mode: 'polish',
      instructions: '保留代码块',
      scope: 'document',
    });
    expect(messages).toHaveLength(2);
    expect(messages[0].content).toContain('只是待优化的草稿');
    expect(messages[0].content).toContain('不要使用 Markdown 代码围栏');
    expect(messages[1].content).toContain('内容类型：Markdown 正文');
    expect(messages[1].content).toContain('处理范围：整篇内容');
    expect(messages[1].content).toContain('保留代码块');
  });

  it('protects HTML structure and selected fragments', () => {
    const messages = buildAiMessages({
      kind: 'html',
      content: '<main><p>一段话</p></main>',
      mode: 'custom',
      instructions: '只改文案',
      scope: 'selection',
    });
    expect(messages[1].content).toContain('内容类型：个人站 HTML 页面源码');
    expect(messages[1].content).toContain('处理范围：选中的片段');
    expect(messages[1].content).toContain('保留全部 HTML 结构');
  });
});

describe('stripAiFences', () => {
  it('removes a complete model code fence while leaving plain content alone', () => {
    expect(stripAiFences('```markdown\n优化后的正文。\n```', 'markdown')).toBe('优化后的正文。');
    expect(stripAiFences('优化后的正文。', 'markdown')).toBe('优化后的正文。');
  });
});
