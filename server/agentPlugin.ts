import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

type AgentEnv = Record<string, string | undefined>;

interface AgentConceptSummary {
  id: string;
  name: string;
  aliases?: string[];
  group?: string;
}

const MAX_BODY_BYTES = 512 * 1024;

const CARD_SCHEMA = `只输出一个 JSON 对象，不要输出 Markdown 代码块或任何解释。JSON 结构如下：
{
  "topic": "概念名",
  "name": "规范名称",
  "aliases": ["别名1", "别名2"],
  "group": "foundation | attention | architecture | generation | training 之一",
  "icon": "1-2 个字符",
  "definition": "一句话定义，80-160 字",
  "cards": [卡片数组]
}

卡片类型（每张卡片必须有 kind，按顺序输出，没有的类型可省略）：
1. {"kind":"definition","text":"一句话定义"}
2. {"kind":"image","alt":"图片说明","caption":"图注"}  // 不要填写 src，前端会自动生成概念结构图
3. {"kind":"code","title":"卡片标题","cells":[{"language":"python|javascript","code":"代码","title":"单元格标题","runnable":false,"caption":"说明"}]}
   - 真实框架/库调用示例用 python 且 runnable=false；纯 JavaScript 可运行演示用 javascript 且 runnable=true
4. {"kind":"formula","latex":"LaTeX 公式（不带 $$）","caption":"公式说明"}  // 只有存在合适公式时才输出
5. {"kind":"video","videoId":"YouTube 视频 ID","title":"视频标题","channel":"频道","url":"https://www.youtube.com/watch?v=...","caption":"说明"}
   - 优先使用真实相关的教学视频；不确定时使用 lVynu4bo1rY（Stanford CS336）并如实描述为基础教学
6. {"kind":"doc","title":"教学文档","items":[{"title":"文档标题","href":"https://...","meta":"来源","description":"简介"}]}
   - 2-4 条真实权威链接（官方文档、论文、教程）
7. {"kind":"github","repo":"owner/repo","href":"https://github.com/...","meta":"补充信息","description":"简介"}
   - 不确定真实仓库时用 https://github.com/search?q=<关键词>&type=repositories
8. {"kind":"graph","title":"关系图谱","nodes":[{"id":"节点id","label":"名称","existing":true,"center":true}],"edges":[{"from":"节点id","to":"节点id","label":"前置|应用|相关|..."}]}
   - 中心节点是当前概念，必须有一个 center=true 的节点；尽可能关联下面列出的已有概念，必须使用其 id 并设置 existing=true
9. {"kind":"system","title":"知识体系","root":"所属学科或体系","branches":[{"label":"分支","items":["条目1","条目2"],"highlight":"当前概念名"}]}

要求：
- 卡片顺序固定为 definition、image、code、formula、video、doc、github、graph、system（不适用的类型可省略，但 definition、image、video、doc、github、graph、system 应尽量给出）。
- 内容准确、具体、简洁，全部使用中文；不要写“请拖动”“AI 生成”之类的套话。
- graph 节点尽量与已有概念建立准确关系；edges 的 from/to 必须是 nodes 中存在的 id。
- 仅输出合法 JSON。`;

function buildSystemPrompt(concepts: AgentConceptSummary[]): string {
  const list = concepts
    .slice(0, 80)
    .map((concept) => ({
      id: concept.id,
      name: concept.name,
      aliases: concept.aliases ?? [],
      group: concept.group,
    }));
  return `你是「知引 Concept Orbit」的知识工程 Agent，负责把用户的问题整理成一组结构化知识卡片，用于知识库、知识图谱与词条图板。

${CARD_SCHEMA}

当前知识库已有概念（用于 graph 关联；id 必须原样使用）：
${JSON.stringify(list)}`;
}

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

function extractContent(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && 'text' in part) {
          const text = (part as { text?: unknown }).text;
          return typeof text === 'string' ? text : '';
        }
        return '';
      })
      .join('');
  }
  return '';
}

function parseJsonContent(content: string): unknown | null {
  const trimmed = content.trim();
  if (!trimmed) return null;
  const candidates = [trimmed];
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) candidates.push(trimmed.slice(start, end + 1));
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch {
      // try next candidate
    }
  }
  return null;
}

export function agentPlugin(env: AgentEnv): Plugin {
  const apiKey = (env.LLM_API_KEY || env.OPENAI_API_KEY || '').trim();
  const baseUrl = (env.LLM_BASE_URL || env.OPENAI_BASE_URL || 'https://api.openai.com/v1')
    .trim()
    .replace(/\/+$/, '');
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
    return fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  };

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = req.url ?? '';
    if (url.startsWith('/api/agent/status')) {
      sendJson(res, 200, {
        configured: Boolean(apiKey),
        model: apiKey ? model : null,
        baseUrl: apiKey ? baseUrl : null,
      });
      return;
    }
    if (!url.startsWith('/api/agent/ask')) {
      sendJson(res, 404, { error: 'not_found' });
      return;
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'method_not_allowed' });
      return;
    }
    if (!apiKey) {
      sendJson(res, 503, {
        error: 'not_configured',
        message: '请在 .env.local 中配置 LLM_API_KEY 与 LLM_BASE_URL（可选 LLM_MODEL）',
      });
      return;
    }

    let payload: { question?: unknown; concepts?: unknown };
    try {
      payload = JSON.parse(await readBody(req)) as { question?: unknown; concepts?: unknown };
    } catch {
      sendJson(res, 400, { error: 'invalid_body' });
      return;
    }
    const question = typeof payload.question === 'string' ? payload.question.trim() : '';
    if (!question) {
      sendJson(res, 400, { error: 'empty_question' });
      return;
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
      { role: 'system', content: buildSystemPrompt(concepts) },
      { role: 'user', content: question },
    ];

    try {
      let response = await callModel(messages, true);
      if (!response.ok && response.status === 400) {
        const text = await response.text();
        if (/response_format|json_object|unsupported/i.test(text)) {
          response = await callModel(messages, false);
        } else {
          sendJson(res, 502, { error: 'upstream_error', status: response.status, detail: text.slice(0, 600) });
          return;
        }
      }
      if (!response.ok) {
        const text = await response.text();
        sendJson(res, 502, { error: 'upstream_error', status: response.status, detail: text.slice(0, 600) });
        return;
      }
      const data = (await response.json()) as {
        choices?: { message?: { content?: unknown } }[];
      };
      const content = extractContent(data.choices?.[0]?.message?.content);
      const parsed = parseJsonContent(content);
      if (!parsed) {
        sendJson(res, 502, { error: 'invalid_json', detail: content.slice(0, 400) });
        return;
      }
      sendJson(res, 200, { answer: parsed, meta: { model } });
    } catch (error: unknown) {
      const aborted = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      sendJson(res, aborted ? 504 : 502, {
        error: aborted ? 'timeout' : 'upstream_failed',
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    if (!(req.url ?? '').startsWith('/api/agent/')) {
      next();
      return;
    }
    void handle(req, res);
  };

  return {
    name: 'concept-orbit-agent',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
