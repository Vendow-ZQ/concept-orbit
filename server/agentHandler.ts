import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  buildAgentSystemPrompt,
  extractChatContent,
  normalizeChatEndpoint,
  parseAgentJsonContent,
  type AgentConceptSummary,
} from '../src/features/ask/agentPrompt.ts';

type AgentEnv = Record<string, string | undefined>;

const MAX_BODY_BYTES = 512 * 1024;

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('body_too_large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', (error: Error) => reject(error));
  });
}

export function createAgentHandler(env: AgentEnv) {
  const apiKey = (env.LLM_API_KEY || env.OPENAI_API_KEY || '').trim();
  const rawBaseUrl = (env.LLM_BASE_URL || env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim();
  const endpoint = normalizeChatEndpoint(rawBaseUrl);
  const model = (env.LLM_MODEL || 'gpt-4o-mini').trim();
  const timeoutMs = Number(env.LLM_TIMEOUT_MS || 60000);

  const callModel = async (
    messages: { role: string; content: string }[],
    withJsonMode: boolean
  ): Promise<Response> => {
    const body: Record<string, unknown> = {
      model,
      messages,
      temperature: 0.4,
    };
    if (withJsonMode) body.response_format = { type: 'json_object' };
    return fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  };

  // 上游偶发断连/限流时重试，避免直接回退本地模板
  const callModelWithRetry = async (
    messages: { role: string; content: string }[],
    withJsonMode: boolean
  ): Promise<Response> => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await callModel(messages, withJsonMode);
        if ((response.status >= 500 || response.status === 429) && attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
          continue;
        }
        return response;
      } catch (error: unknown) {
        if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
          throw error;
        }
        lastError = error;
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  };

  return async function handleAgentRequest(
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<boolean> {
    const url = req.url ?? '';
    if (!url.startsWith('/api/agent/')) return false;

    if (url.startsWith('/api/agent/status')) {
      sendJson(res, 200, {
        configured: Boolean(apiKey),
        model: apiKey ? model : null,
        baseUrl: apiKey ? endpoint : null,
      });
      return true;
    }
    if (!url.startsWith('/api/agent/ask')) {
      sendJson(res, 404, { error: 'not_found' });
      return true;
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'method_not_allowed' });
      return true;
    }
    if (!apiKey) {
      sendJson(res, 503, {
        error: 'not_configured',
        message: '请在 .env.local 中配置 LLM_API_KEY 与 LLM_BASE_URL（可选 LLM_MODEL）',
      });
      return true;
    }

    let payload: { question?: unknown; concepts?: unknown };
    try {
      payload = JSON.parse(await readBody(req)) as { question?: unknown; concepts?: unknown };
    } catch {
      sendJson(res, 400, { error: 'invalid_body' });
      return true;
    }
    const question = typeof payload.question === 'string' ? payload.question.trim() : '';
    if (!question) {
      sendJson(res, 400, { error: 'empty_question' });
      return true;
    }
    const concepts: AgentConceptSummary[] = Array.isArray(payload.concepts)
      ? payload.concepts
          .filter(
            (item): item is AgentConceptSummary =>
              Boolean(item) &&
              typeof item === 'object' &&
              typeof (item as AgentConceptSummary).id === 'string' &&
              typeof (item as AgentConceptSummary).name === 'string'
          )
          .map((item) => ({
            id: item.id,
            name: item.name,
            aliases: Array.isArray(item.aliases)
              ? item.aliases.filter((alias): alias is string => typeof alias === 'string')
              : [],
            group: typeof item.group === 'string' ? item.group : undefined,
          }))
      : [];

    const messages = [
      { role: 'system', content: buildAgentSystemPrompt(concepts) },
      { role: 'user', content: question },
    ];

    try {
      let response = await callModelWithRetry(messages, true);
      if (!response.ok && response.status === 400) {
        const text = await response.text();
        if (/response_format|json_object|unsupported/i.test(text)) {
          response = await callModelWithRetry(messages, false);
        } else {
          sendJson(res, 502, {
            error: 'upstream_error',
            status: response.status,
            detail: text.slice(0, 600),
          });
          return true;
        }
      }
      if (!response.ok) {
        const text = await response.text();
        sendJson(res, 502, {
          error: 'upstream_error',
          status: response.status,
          detail: text.slice(0, 600),
        });
        return true;
      }
      const data = (await response.json()) as {
        choices?: { message?: { content?: unknown } }[];
      };
      const content = extractChatContent(data.choices?.[0]?.message?.content);
      const parsed = parseAgentJsonContent(content);
      if (!parsed) {
        sendJson(res, 502, { error: 'invalid_json', detail: content.slice(0, 400) });
        return true;
      }
      sendJson(res, 200, { answer: parsed, meta: { model } });
    } catch (error: unknown) {
      const aborted =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      sendJson(res, aborted ? 504 : 502, {
        error: aborted ? 'timeout' : 'upstream_failed',
        detail: error instanceof Error ? error.message : String(error),
      });
    }
    return true;
  };
}
