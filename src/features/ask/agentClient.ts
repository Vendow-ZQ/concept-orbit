// 知识问答 Agent 客户端：优先调用本地服务端中间件，静态部署可用浏览器运行时配置直连模型

import type { Concept } from '../../contracts';
import {
  buildAgentSystemPrompt,
  extractChatContent,
  normalizeChatEndpoint,
  parseAgentJsonContent,
  type AgentConceptSummary,
} from './agentPrompt';

export interface RuntimeAgentConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ServerAgentStatus {
  configured: boolean;
  model?: string | null;
  baseUrl?: string | null;
}

export type AgentRequestResult = { answer: unknown } | { error: string };

const STORAGE_KEY = 'concept-orbit:agent-config:v1';

export function readRuntimeAgentConfig(): RuntimeAgentConfig | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RuntimeAgentConfig>;
    const baseUrl = typeof parsed.baseUrl === 'string' ? parsed.baseUrl.trim() : '';
    const apiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
    const model = typeof parsed.model === 'string' ? parsed.model.trim() : '';
    if (!baseUrl || !apiKey || !model) return null;
    return { baseUrl, apiKey, model };
  } catch {
    return null;
  }
}

export function writeRuntimeAgentConfig(config: RuntimeAgentConfig | null): void {
  try {
    if (!config) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // localStorage 不可用时忽略
  }
}

function summarizeConcepts(concepts: Concept[]): AgentConceptSummary[] {
  return concepts.map((concept) => ({
    id: concept.id,
    name: concept.name,
    aliases: concept.aliases,
    group: concept.group,
  }));
}

export async function fetchServerAgentStatus(): Promise<ServerAgentStatus | null> {
  try {
    const response = await fetch('/api/agent/status');
    const contentType = response.headers.get('content-type') ?? '';
    if (!response.ok || !contentType.includes('application/json')) return null;
    const data = (await response.json()) as Partial<ServerAgentStatus>;
    return {
      configured: Boolean(data.configured),
      model: typeof data.model === 'string' ? data.model : null,
      baseUrl: typeof data.baseUrl === 'string' ? data.baseUrl : null,
    };
  } catch {
    return null;
  }
}

export async function requestServerAgent(
  question: string,
  concepts: Concept[],
  signal?: AbortSignal
): Promise<AgentRequestResult> {
  try {
    const response = await fetch('/api/agent/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, concepts: summarizeConcepts(concepts) }),
      signal,
    });
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return { error: '当前站点没有启用服务端 Agent 接口' };
    }
    const payload = (await response.json()) as {
      answer?: unknown;
      error?: string;
      message?: string;
      detail?: string;
    };
    if (response.ok && payload.answer) return { answer: payload.answer };
    return {
      error: payload.message || payload.detail || payload.error || `HTTP ${response.status}`,
    };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

export async function requestRuntimeAgent(
  question: string,
  concepts: Concept[],
  config: RuntimeAgentConfig,
  signal?: AbortSignal
): Promise<AgentRequestResult> {
  const endpoint = normalizeChatEndpoint(config.baseUrl);
  const messages = [
    { role: 'system', content: buildAgentSystemPrompt(summarizeConcepts(concepts)) },
    { role: 'user', content: question },
  ];
  const call = (withJsonMode: boolean): Promise<Response> =>
    fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.4,
        ...(withJsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal,
    });

  try {
    let response = await call(true);
    if (!response.ok && response.status === 400) {
      const text = await response.text();
      if (/response_format|json_object|unsupported/i.test(text)) {
        response = await call(false);
      } else {
        return { error: `HTTP 400: ${text.slice(0, 200)}` };
      }
    }
    if (!response.ok) {
      const text = await response.text();
      return { error: `HTTP ${response.status}: ${text.slice(0, 200)}` };
    }
    const data = (await response.json()) as {
      choices?: { message?: { content?: unknown } }[];
    };
    const content = extractChatContent(data.choices?.[0]?.message?.content);
    const parsed = parseAgentJsonContent(content);
    if (!parsed) return { error: '模型返回内容不是合法 JSON' };
    return { answer: parsed };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    return { error: error instanceof Error ? error.message : String(error) };
  }
}
