// 知识问答：把一个问题整理成一组知识卡片，并可保存为知识库词条。

import type {
  Concept,
  ConceptGroup,
  ConceptResource,
  Id,
  Relation,
  RelationKind,
  WikiBlock,
  WikiSection,
} from '../../contracts';

export interface AskCodeCell {
  language: 'javascript' | 'python';
  code: string;
  title: string;
  runnable?: boolean;
  caption?: string;
}

export interface AskDocItem {
  title: string;
  href: string;
  meta?: string;
  description?: string;
}

export interface AskGraphNode {
  id: string;
  label: string;
  existing?: boolean;
  center?: boolean;
}

export interface AskGraphEdge {
  from: string;
  to: string;
  label: string;
}

export interface AskSystemBranch {
  label: string;
  items: string[];
  highlight?: string;
}

export type AskCard =
  | { id: string; kind: 'definition'; text: string }
  | { id: string; kind: 'image'; src: string; alt: string; caption?: string }
  | { id: string; kind: 'code'; title: string; cells: AskCodeCell[] }
  | { id: string; kind: 'formula'; latex: string; caption?: string }
  | {
      id: string;
      kind: 'video';
      videoId: string;
      title: string;
      channel?: string;
      url?: string;
      caption?: string;
    }
  | { id: string; kind: 'doc'; title: string; items: AskDocItem[] }
  | { id: string; kind: 'github'; repo: string; href: string; meta?: string; description?: string }
  | { id: string; kind: 'graph'; title: string; nodes: AskGraphNode[]; edges: AskGraphEdge[] }
  | { id: string; kind: 'system'; title: string; root: string; branches: AskSystemBranch[] };

export interface AskAnswer {
  topic: string;
  conceptId: Id;
  name: string;
  existingConcept: boolean;
  cards: AskCard[];
  concept: Concept;
  relations: Relation[];
}

const RELATION_LABEL: Record<RelationKind, string> = {
  prereq: '前置',
  applies: '应用',
  related: '相关',
};

const CS336_VIDEO = {
  videoId: 'lVynu4bo1rY',
  title: '教学视频 · Transformer 架构与推理基础',
  channel: 'Stanford Online · CS336',
  url: 'https://www.youtube.com/watch?v=lVynu4bo1rY',
  caption: '先理解 Attention、KV Cache 与推理过程，再学习具体框架与优化方法。',
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function conceptMapDataUri(topic: string): string {
  const label = escapeXml(topic.length > 14 ? `${topic.slice(0, 14)}…` : topic);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 640">
  <rect width="1200" height="640" rx="24" fill="#fbfaf7"/>
  <circle cx="600" cy="320" r="120" fill="#eaf5f6" stroke="#0f7b8a" stroke-width="2"/>
  <text x="600" y="328" text-anchor="middle" font-family="-apple-system, 'PingFang SC', sans-serif" font-size="30" font-weight="700" fill="#0b5f6b">${label}</text>
  ${[
    ['定义', 600, 120],
    ['原理', 930, 240],
    ['代码', 930, 440],
    ['应用', 600, 540],
    ['资料', 270, 440],
    ['关联', 270, 240],
  ]
    .map(
      ([text, x, y]) => `
  <line x1="600" y1="320" x2="${x}" y2="${y}" stroke="#b9c3cf" stroke-width="1.6" stroke-dasharray="6 6"/>
  <circle cx="${x}" cy="${y}" r="54" fill="#ffffff" stroke="#d9dee6" stroke-width="1.6"/>
  <text x="${x}" y="${Number(y) + 6}" text-anchor="middle" font-family="-apple-system, 'PingFang SC', sans-serif" font-size="20" fill="#4b5563">${text}</text>`
    )
    .join('')}
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function notebookBlock(cell: AskCodeCell): WikiBlock {
  return {
    kind: 'notebook',
    language: cell.language,
    code: cell.code,
    title: cell.title,
    runnable: cell.runnable ?? true,
    caption: cell.caption,
  };
}

function conceptFromCards(params: {
  id: Id;
  name: string;
  aliases: string[];
  group: ConceptGroup;
  icon: string;
  definition: string;
  cards: AskCard[];
}): Concept {
  const { id, name, aliases, group, icon, definition, cards } = params;
  const sections: WikiSection[] = [];
  const resources: ConceptResource[] = [];

  for (const card of cards) {
    if (card.kind === 'image') {
      sections.push({
        heading: '',
        body: '',
        blocks: [{ kind: 'image', src: card.src, alt: card.alt, caption: card.caption }],
      });
    } else if (card.kind === 'code') {
      sections.push({
        heading: '核心代码',
        body: card.title,
        blocks: card.cells.map(notebookBlock),
      });
    } else if (card.kind === 'formula') {
      sections.push({
        heading: '数学形式',
        body: '',
        blocks: [{ kind: 'formula', latex: card.latex, caption: card.caption }],
      });
    } else if (card.kind === 'video') {
      sections.push({
        heading: '',
        body: '',
        blocks: [
          {
            kind: 'youtube',
            videoId: card.videoId,
            title: card.title,
            channel: card.channel,
            url: card.url,
            caption: card.caption,
          },
        ],
      });
      resources.push({
        id: `${id}-video`,
        kind: 'youtube',
        title: card.title,
        href: card.url ?? `https://www.youtube.com/watch?v=${card.videoId}`,
        meta: card.channel,
        description: card.caption,
      });
    } else if (card.kind === 'doc') {
      sections.push({
        heading: '教学文档',
        body: '官方文档、论文与延伸阅读。',
        blocks: [
          {
            kind: 'list',
            items: card.items.map((item) => `${item.title}${item.meta ? ` · ${item.meta}` : ''}`),
          },
        ],
      });
      card.items.forEach((item, index) => {
        resources.push({
          id: `${id}-doc-${index}`,
          kind: item.href.includes('arxiv.org') ? 'paper' : 'web',
          title: item.title,
          href: item.href,
          meta: item.meta,
          description: item.description,
        });
      });
    } else if (card.kind === 'github') {
      sections.push({
        heading: '开源实现',
        body: card.description ?? '',
        blocks: [
          {
            kind: 'callout',
            variant: 'tip',
            title: card.repo,
            text: card.description ?? card.href,
          },
        ],
      });
      resources.push({
        id: `${id}-github`,
        kind: 'github',
        title: card.repo,
        href: card.href,
        meta: card.meta,
        description: card.description,
      });
    } else if (card.kind === 'graph') {
      sections.push({
        heading: '关系图谱',
        body: '',
        blocks: [
          {
            kind: 'conceptLinks',
            title: '相关概念',
            conceptIds: card.nodes
              .filter((node) => node.existing && node.id !== id)
              .map((node) => node.id),
          },
        ],
      });
    } else if (card.kind === 'system') {
      sections.push({
        heading: '知识体系',
        body: '',
        blocks: [
          {
            kind: 'list',
            items: card.branches.map((branch) => `${branch.label}：${branch.items.join(' / ')}`),
          },
        ],
      });
    }
  }

  return {
    id,
    name,
    aliases,
    group,
    icon,
    wiki: {
      summary: definition,
      sections,
      revision: 1,
      updatedAt: new Date().toISOString(),
      updatedBy: 'model',
      resources,
    },
  };
}

function buildSystemCard(name: string, group: ConceptGroup): AskCard {
  const branches: AskSystemBranch[] = [
    {
      label: '模型基础',
      items: ['Transformer', 'Attention', 'Embedding', '位置编码'],
      highlight: name,
    },
    {
      label: '推理与服务',
      items: ['KV Cache', '连续批处理', 'RadixAttention 前缀缓存', '结构化输出'],
      highlight: name,
    },
    {
      label: '生成与解码',
      items: ['Logits', 'Softmax', '温度采样', 'Top-k 采样'],
      highlight: name,
    },
    {
      label: '训练目标',
      items: ['交叉熵损失', '语言模型', '自回归生成'],
      highlight: name,
    },
  ];
  // 把当前概念放进它所属分组
  const groupBranch: Record<ConceptGroup, string> = {
    foundation: '模型基础',
    attention: '模型基础',
    architecture: '模型基础',
    generation: '生成与解码',
    training: '训练目标',
    numerics: '模型基础',
    hardware: '模型基础',
  };
  const targetLabel = groupBranch[group];
  const branch = branches.find((item) => item.label === targetLabel);
  if (branch && !branch.items.includes(name)) {
    branch.items = [...branch.items, name];
  }
  for (const item of branches) {
    if (item.label === targetLabel) item.highlight = name;
  }
  return {
    id: 'system',
    kind: 'system',
    title: '知识体系',
    root: '大语言模型工程体系',
    branches,
  };
}

function buildExistingAnswer(
  concept: Concept,
  concepts: Concept[],
  relations: Relation[]
): AskAnswer {
  const cards: AskCard[] = [];
  cards.push({ id: 'definition', kind: 'definition', text: concept.wiki.summary });

  const blocks = concept.wiki.sections.flatMap((section) => section.blocks ?? []);
  const imageBlock = blocks.find(
    (block): block is Extract<WikiBlock, { kind: 'image' }> => block.kind === 'image'
  );
  if (imageBlock) {
    cards.push({
      id: 'image',
      kind: 'image',
      src: imageBlock.src,
      alt: imageBlock.alt,
      caption: imageBlock.caption,
    });
  } else {
    cards.push({
      id: 'image',
      kind: 'image',
      src: conceptMapDataUri(concept.name),
      alt: `${concept.name} 概念结构图`,
      caption: '概念结构示意：定义、原理、代码、应用与关联资料。',
    });
  }

  const notebookBlocks = blocks
    .filter((block): block is Extract<WikiBlock, { kind: 'notebook' }> => block.kind === 'notebook')
    .slice(0, 2);
  if (notebookBlocks.length > 0) {
    cards.push({
      id: 'code',
      kind: 'code',
      title: `${concept.name} · 核心代码示例`,
      cells: notebookBlocks.map((block) => ({
        language: block.language,
        code: block.code,
        title: block.title ?? `${concept.name} 示例`,
        runnable: block.runnable ?? true,
        caption: block.caption,
      })),
    });
  }

  const formulaBlock = blocks.find(
    (block): block is Extract<WikiBlock, { kind: 'formula' }> => block.kind === 'formula'
  );
  if (formulaBlock) {
    cards.push({
      id: 'formula',
      kind: 'formula',
      latex: formulaBlock.latex,
      caption: formulaBlock.caption,
    });
  }

  const youtubeBlock = blocks.find(
    (block): block is Extract<WikiBlock, { kind: 'youtube' }> => block.kind === 'youtube'
  );
  if (youtubeBlock) {
    cards.push({
      id: 'video',
      kind: 'video',
      videoId: youtubeBlock.videoId,
      title: youtubeBlock.title,
      channel: youtubeBlock.channel,
      url: youtubeBlock.url,
      caption: youtubeBlock.caption,
    });
  } else {
    cards.push({ id: 'video', kind: 'video', ...CS336_VIDEO });
  }

  const resources = concept.wiki.resources ?? [];
  const docs = resources
    .filter((resource) => resource.kind === 'web' || resource.kind === 'paper' || resource.kind === 'local')
    .slice(0, 4);
  cards.push({
    id: 'doc',
    kind: 'doc',
    title: '教学文档',
    items:
      docs.length > 0
        ? docs.map((resource) => ({
            title: resource.title,
            href: resource.href ?? '#',
            meta: resource.meta,
            description: resource.description,
          }))
        : [
            {
              title: `${concept.name} · 维基百科`,
              href: `https://zh.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(concept.name)}`,
              meta: 'Wikipedia',
              description: '查阅概念的定义、历史与延伸阅读。',
            },
          ],
  });

  const github = resources.find((resource) => resource.kind === 'github');
  cards.push(
    github
      ? {
          id: 'github',
          kind: 'github',
          repo: github.title,
          href: github.href ?? `https://github.com/search?q=${encodeURIComponent(concept.name)}`,
          meta: github.meta,
          description: github.description,
        }
      : {
          id: 'github',
          kind: 'github',
          repo: `${concept.name} · GitHub 仓库`,
          href: `https://github.com/search?q=${encodeURIComponent(concept.name)}&type=repositories`,
          meta: 'GitHub Search',
          description: '在 GitHub 查找相关开源实现与示例。',
        }
  );

  const related: { id: Id; label: string; kind: RelationKind }[] = [];
  for (const relation of relations) {
    if (relation.from !== concept.id && relation.to !== concept.id) continue;
    const otherId = relation.from === concept.id ? relation.to : relation.from;
    const other = concepts.find((item) => item.id === otherId);
    if (!other || related.some((item) => item.id === otherId)) continue;
    related.push({ id: otherId, label: other.name, kind: relation.kind });
  }
  const graphNodes: AskGraphNode[] = [
    { id: concept.id, label: concept.name, existing: true, center: true },
    ...related.slice(0, 6).map((item) => ({ id: item.id, label: item.label, existing: true })),
  ];
  const graphEdges: AskGraphEdge[] = related.slice(0, 6).map((item) => ({
    from: concept.id,
    to: item.id,
    label: RELATION_LABEL[item.kind],
  }));
  if (graphNodes.length === 1) {
    const fallbacks = ['transformer', 'attention', 'language-model'];
    for (const fallbackId of fallbacks) {
      const other = concepts.find((item) => item.id === fallbackId);
      if (other && other.id !== concept.id) {
        graphNodes.push({ id: other.id, label: other.name, existing: true });
        graphEdges.push({ from: concept.id, to: other.id, label: '相关' });
      }
    }
  }
  cards.push({
    id: 'graph',
    kind: 'graph',
    title: '关系图谱',
    nodes: graphNodes,
    edges: graphEdges,
  });

  cards.push(buildSystemCard(concept.name, concept.group ?? 'foundation'));

  return {
    topic: concept.name,
    conceptId: concept.id,
    name: concept.name,
    existingConcept: true,
    cards,
    concept,
    relations: [],
  };
}

function buildSglangAnswer(): AskAnswer {
  const definition =
    'SGLang 是一个面向大语言模型的高性能推理与服务框架：它通过 RadixAttention 在请求之间复用前缀 KV Cache，结合连续批处理与结构化输出约束，显著降低首 Token 延迟并提升多轮对话、Agent 程序的吞吐。';

  const cards: AskCard[] = [
    { id: 'definition', kind: 'definition', text: definition },
    {
      id: 'image',
      kind: 'image',
      src: '/media/sglang-radix-cache.svg',
      alt: 'SGLang RadixAttention 前缀缓存与连续批处理示意图',
      caption: '图：多轮请求共享 system 与历史前缀，RadixAttention 只计算新增后缀，再经连续批处理与结构化输出返回结果。',
    },
    {
      id: 'code',
      kind: 'code',
      title: 'SGLang 调用与 RadixAttention 前缀复用',
      cells: [
        {
          language: 'python',
          title: 'SGLang 最小服务与调用 · Python',
          runnable: false,
          code: `import sglang as sgl

@sgl.function
def qa(s, question):
    s += sgl.system("你是一个简洁的助手。")
    s += sgl.user(question)
    s += sgl.assistant(sgl.gen("answer", max_new_tokens=128))

runtime = sgl.Runtime(model_path="meta-llama/Llama-3.1-8B-Instruct")
sgl.set_default_backend(runtime)

state = qa.run(question="什么是前缀缓存？")
print(state["answer"])
runtime.shutdown()`,
          caption: '用 @sgl.function 描述生成流程，Runtime 自动复用公共前缀的 KV Cache。',
        },
        {
          language: 'javascript',
          title: 'RadixAttention 前缀复用模拟 · JavaScript',
          runnable: true,
          code: `// 用一棵简化的前缀缓存模拟 RadixAttention 的命中效果
class PrefixCache {
  constructor() {
    this.cache = new Map();
  }
  query(prompt) {
    let hit = 0;
    for (const [prefix, tokens] of this.cache) {
      if (prompt.startsWith(prefix)) hit = Math.max(hit, tokens);
    }
    this.cache.set(prompt, prompt.length);
    return { hit, total: prompt.length, rate: hit / prompt.length };
  }
}

const cache = new PrefixCache();
cache.cache.set("system:你是助手", 12);

const prompts = [
  "system:你是助手|user:解释 Transformer",
  "system:你是助手|user:什么是 KV Cache？",
  "system:你是助手|user:写一个 JSON 输出",
];
for (const prompt of prompts) {
  const result = cache.query(prompt);
  console.log(prompt, "前缀命中率 =", (result.rate * 100).toFixed(0) + "%");
}`,
          caption: '运行后可看到共享 system 前缀的请求复用同一段 KV，避免重复计算。',
        },
      ],
    },
    {
      id: 'formula',
      kind: 'formula',
      latex:
        'h_{\\text{prefix}} = \\frac{\\sum_{i} |P_i \\cap P_{\\text{cache}}|}{\\sum_{i} |P_i|}, \\qquad \\mathrm{TTFT}_{\\text{cached}} \\approx (1 - h_{\\text{prefix}})\\,\\mathrm{TTFT}_{\\text{full}}',
      caption:
        '前缀命中率 h_prefix 越高，首 Token 延迟 TTFT 越低；RadixAttention 让多轮对话与 Agent 请求共享公共前缀的 KV。',
    },
    {
      id: 'video',
      kind: 'video',
      ...CS336_VIDEO,
      title: '教学视频 · Transformer 推理与 KV Cache 基础',
      caption: '先理解 Attention、KV Cache 与自回归解码，再进入 SGLang 的推理优化。',
    },
    {
      id: 'doc',
      kind: 'doc',
      title: '教学文档',
      items: [
        {
          title: 'SGLang 官方文档',
          href: 'https://docs.sglang.ai/',
          meta: 'docs.sglang.ai',
          description: '快速上手、RadixAttention、结构化输出与多 GPU 部署指南。',
        },
        {
          title: 'SGLang 发布博客：RadixAttention 与前端 DSL',
          href: 'https://lmsys.org/blog/2024-01-17-sglang/',
          meta: 'LMSYS Org · 2024',
          description: '解释 SGLang 如何用基数树复用前缀 KV Cache，并设计结构化生成前端。',
        },
        {
          title: 'SGLang 论文：Efficient Execution of Structured Language Model Programs',
          href: 'https://arxiv.org/abs/2312.07104',
          meta: 'arXiv:2312.07104',
          description: 'RadixAttention、压缩有限状态机与前端语言的设计与评测。',
        },
      ],
    },
    {
      id: 'github',
      kind: 'github',
      repo: 'sgl-project/sglang',
      href: 'https://github.com/sgl-project/sglang',
      meta: 'GitHub · 开源推理引擎',
      description: 'SGLang 官方仓库：高性能推理运行时、RadixAttention 前缀缓存、连续批处理与结构化输出。',
    },
    {
      id: 'graph',
      kind: 'graph',
      title: '关系图谱',
      nodes: [
        { id: 'sglang', label: 'SGLang', existing: true, center: true },
        { id: 'kv-cache', label: 'KV Cache', existing: true },
        { id: 'transformer', label: 'Transformer', existing: true },
        { id: 'attention', label: 'Attention', existing: true },
        { id: 'decoding-strategy', label: '解码策略', existing: true },
        { id: 'radix-attention', label: 'RadixAttention' },
        { id: 'structured-output', label: '结构化输出' },
      ],
      edges: [
        { from: 'sglang', to: 'kv-cache', label: '复用前缀' },
        { from: 'sglang', to: 'transformer', label: '基础架构' },
        { from: 'sglang', to: 'attention', label: '注意力基础' },
        { from: 'sglang', to: 'decoding-strategy', label: '服务调度' },
        { from: 'sglang', to: 'radix-attention', label: '核心机制' },
        { from: 'sglang', to: 'structured-output', label: '约束解码' },
      ],
    },
    buildSystemCard('SGLang', 'generation'),
  ];

  const concept = conceptFromCards({
    id: 'sglang',
    name: 'SGLang',
    aliases: ['SG Long', 'SGLang', '结构化生成语言', 'RadixAttention 推理引擎'],
    group: 'generation',
    icon: 'SG',
    definition,
    cards,
  });

  const relations: Relation[] = [
    {
      id: 'rel-transformer-prereq-sglang',
      from: 'transformer',
      to: 'sglang',
      kind: 'prereq',
      evidenceIds: [],
      manualReason: 'SGLang 是构建在 Transformer 推理之上的服务框架。',
      origin: 'user',
    },
    {
      id: 'rel-kv-cache-prereq-sglang',
      from: 'kv-cache',
      to: 'sglang',
      kind: 'prereq',
      evidenceIds: [],
      manualReason: 'RadixAttention 通过复用 KV Cache 前缀降低重复计算。',
      origin: 'user',
    },
    {
      id: 'rel-attention-related-sglang',
      from: 'attention',
      to: 'sglang',
      kind: 'related',
      evidenceIds: [],
      manualReason: 'RadixAttention 建立在注意力计算与 KV Cache 之上。',
      origin: 'user',
    },
    {
      id: 'rel-sglang-applies-decoding-strategy',
      from: 'sglang',
      to: 'decoding-strategy',
      kind: 'applies',
      evidenceIds: [],
      manualReason: 'SGLang 在服务端调度多种解码与采样策略。',
      origin: 'user',
    },
  ];

  return {
    topic: 'SGLang',
    conceptId: 'sglang',
    name: 'SGLang',
    existingConcept: false,
    cards,
    concept,
    relations,
  };
}

function extractTopic(question: string): string {
  let topic = question.trim();
  topic = topic.replace(/[?？。.!！]+$/g, '').trim();
  topic = topic.replace(/^(请问|请|帮我|我想知道|什么是|什么叫|介绍一下|介绍|解释一下|解释|讲讲|说说|what\s+is|who\s+is)\s*/i, '');
  topic = topic.replace(/^[「“"'《]+|[」”"'》]+$/g, '').trim();
  return topic || question.trim();
}

function slugify(topic: string): string {
  const slug = topic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `qa-${Date.now().toString(36)}`;
}

function buildGenericAnswer(topic: string, concepts: Concept[]): AskAnswer {
  const definition = `「${topic}」是一个值得建立独立词条的概念。这里先用一句话概括它，再用图解、代码、视频与延伸资料把它拆成可学习、可检索的知识卡片。`;

  const fallbackRelated = ['transformer', 'attention', 'language-model']
    .map((id) => concepts.find((concept) => concept.id === id))
    .filter((concept): concept is Concept => Boolean(concept));

  const cards: AskCard[] = [
    { id: 'definition', kind: 'definition', text: definition },
    {
      id: 'image',
      kind: 'image',
      src: conceptMapDataUri(topic),
      alt: `${topic} 概念结构图`,
      caption: `围绕「${topic}」的概念地图：定义、原理、代码、应用与资料。`,
    },
    {
      id: 'code',
      kind: 'code',
      title: `${topic} · 最小代码示例`,
      cells: [
        {
          language: 'javascript',
          title: `${topic} 最小示例 · JavaScript`,
          runnable: true,
          code: `// 用最小结构承载「${topic}」：输入、处理与可验证输出
function explain(input) {
  return {
    topic: ${JSON.stringify(topic)},
    input,
    steps: ["明确输入", "应用概念", "验证输出"],
    ready: true,
  };
}
console.log(explain("hello"));`,
          caption: '可运行的最小示例，后续可在词条图板中继续补充真实代码。',
        },
      ],
    },
    { id: 'video', kind: 'video', ...CS336_VIDEO },
    {
      id: 'doc',
      kind: 'doc',
      title: '教学文档',
      items: [
        {
          title: `${topic} · 维基百科`,
          href: `https://zh.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(topic)}`,
          meta: 'Wikipedia',
          description: '查阅定义、背景与延伸阅读。',
        },
        {
          title: `${topic} · arXiv 论文`,
          href: `https://arxiv.org/search/?query=${encodeURIComponent(topic)}&searchtype=all`,
          meta: 'arXiv',
          description: '搜索相关论文与最新研究。',
        },
      ],
    },
    {
      id: 'github',
      kind: 'github',
      repo: `${topic} · GitHub 仓库`,
      href: `https://github.com/search?q=${encodeURIComponent(topic)}&type=repositories`,
      meta: 'GitHub Search',
      description: '查找相关开源实现、示例与工具。',
    },
    {
      id: 'graph',
      kind: 'graph',
      title: '关系图谱',
      nodes: [
        { id: slugify(topic), label: topic, existing: false, center: true },
        ...fallbackRelated.map((concept) => ({
          id: concept.id,
          label: concept.name,
          existing: true,
        })),
      ],
      edges: fallbackRelated.map((concept) => ({
        from: slugify(topic),
        to: concept.id,
        label: '相关',
      })),
    },
    buildSystemCard(topic, 'foundation'),
  ];

  const baseId = slugify(topic);
  const conceptId = concepts.some((concept) => concept.id === baseId) ? `${baseId}-qa` : baseId;
  const concept = conceptFromCards({
    id: conceptId,
    name: topic,
    aliases: [topic],
    group: 'foundation',
    icon: topic.slice(0, 2).toUpperCase(),
    definition,
    cards,
  });
  // 让关系图谱中的中心节点 id 与保存后的词条 id 一致
  const graphCard = cards.find((card): card is Extract<AskCard, { kind: 'graph' }> => card.kind === 'graph');
  if (graphCard) {
    for (const node of graphCard.nodes) {
      if (node.center) node.id = conceptId;
    }
    for (const edge of graphCard.edges) {
      if (edge.from === baseId) edge.from = conceptId;
    }
  }
  const relations: Relation[] = fallbackRelated.map((conceptItem) => ({
    id: `rel-${conceptItem.id}-related-${conceptId}`,
    from: conceptItem.id,
    to: conceptId,
    kind: 'related',
    evidenceIds: [],
    manualReason: `知识问答生成的关联：${topic} 与 ${conceptItem.name}。`,
    origin: 'user',
  }));

  return {
    topic,
    conceptId,
    name: topic,
    existingConcept: false,
    cards,
    concept,
    relations,
  };
}

export function buildAnswer(
  question: string,
  concepts: Concept[],
  relations: Relation[]
): AskAnswer {
  const trimmed = question.trim();
  const lower = trimmed.toLowerCase();
  const topic = extractTopic(trimmed);

  // 1. 优先复用知识库中已有词条（含别名）
  const matched = concepts
    .filter((concept) =>
      [concept.name, ...concept.aliases].some((name) => {
        const normalized = name.trim().toLowerCase();
        return normalized.length >= 2 && lower.includes(normalized);
      })
    )
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (matched) return buildExistingAnswer(matched, concepts, relations);

  // 2. 内置 SGLang 示例
  if (
    lower.includes('sglang') ||
    lower.includes('sg long') ||
    lower.includes('sgl ang') ||
    trimmed.includes('结构化生成语言')
  ) {
    return buildSglangAnswer();
  }

  // 3. 通用模板
  return buildGenericAnswer(topic, concepts);
}

const VALID_GROUPS: ConceptGroup[] = [
  'foundation',
  'attention',
  'architecture',
  'generation',
  'training',
  'numerics',
  'hardware',
];

const CARD_ORDER: Record<AskCard['kind'], number> = {
  definition: 0,
  image: 1,
  code: 2,
  formula: 3,
  video: 4,
  doc: 5,
  github: 6,
  graph: 7,
  system: 8,
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim());
}

function inferRelationKind(label: string): RelationKind {
  if (/前置|基础|依赖|基于|prereq|foundation/i.test(label)) return 'prereq';
  if (/应用|使用|调度|applies|use/i.test(label)) return 'applies';
  return 'related';
}

// 把 LLM Agent 返回的原始 JSON 规范化成页面与知识库可直接使用的 AskAnswer
export function buildAnswerFromAgent(
  raw: unknown,
  concepts: Concept[],
  relations: Relation[]
): AskAnswer {
  const root = asRecord(raw);
  if (!root) throw new Error('Agent 返回格式不正确');
  const existingIds = new Set(concepts.map((concept) => concept.id));
  const name = asString(root.name) || asString(root.topic) || '未命名概念';
  const topic = asString(root.topic) || name;
  const baseId = slugify(name);
  const conceptId = existingIds.has(baseId) ? `${baseId}-qa` : baseId;
  const rawGroup = asString(root.group);
  const group = (VALID_GROUPS as string[]).includes(rawGroup)
    ? (rawGroup as ConceptGroup)
    : 'foundation';
  const icon = asString(root.icon, name.slice(0, 2).toUpperCase()).slice(0, 2);
  const aliases = Array.from(new Set([name, topic, ...asStringList(root.aliases)].filter(Boolean)));
  let definition = asString(root.definition);

  const cards: AskCard[] = [];
  let graphCard: Extract<AskCard, { kind: 'graph' }> | null = null;

  for (const rawCard of Array.isArray(root.cards) ? root.cards : []) {
    const item = asRecord(rawCard);
    if (!item) continue;
    const kind = asString(item.kind);
    const id = `${kind}-${cards.length}`;

    if (kind === 'definition') {
      const text = asString(item.text, definition);
      if (text) {
        if (!definition) definition = text;
        cards.push({ id, kind: 'definition', text });
      }
    } else if (kind === 'image') {
      const src = asString(item.src);
      const validSrc = src.startsWith('/') || src.startsWith('data:image/');
      cards.push({
        id,
        kind: 'image',
        src: validSrc ? src : conceptMapDataUri(name),
        alt: asString(item.alt, `${name} 概念结构图`),
        caption: asString(item.caption) || undefined,
      });
    } else if (kind === 'code') {
      const cells: AskCodeCell[] = [];
      for (const rawCell of Array.isArray(item.cells) ? item.cells : []) {
        const cell = asRecord(rawCell);
        if (!cell) continue;
        const code = asString(cell.code);
        if (!code) continue;
        const language = asString(cell.language) === 'python' ? 'python' : 'javascript';
        cells.push({
          language,
          code,
          title: asString(cell.title, `${name} 示例`),
          runnable:
            typeof cell.runnable === 'boolean' ? cell.runnable : language === 'javascript',
          caption: asString(cell.caption) || undefined,
        });
      }
      if (cells.length > 0) {
        cards.push({
          id,
          kind: 'code',
          title: asString(item.title, `${name} · 核心代码`),
          cells,
        });
      }
    } else if (kind === 'formula') {
      const latex = asString(item.latex);
      if (latex) {
        cards.push({
          id,
          kind: 'formula',
          latex: latex.replace(/^\$\$?|\$\$?$/g, '').trim(),
          caption: asString(item.caption) || undefined,
        });
      }
    } else if (kind === 'video') {
      const videoId = asString(item.videoId);
      if (videoId) {
        cards.push({
          id,
          kind: 'video',
          videoId,
          title: asString(item.title, `${name} · 教学视频`),
          channel: asString(item.channel) || undefined,
          url: asString(item.url, `https://www.youtube.com/watch?v=${videoId}`),
          caption: asString(item.caption) || undefined,
        });
      }
    } else if (kind === 'doc') {
      const docs: AskDocItem[] = [];
      for (const rawDoc of Array.isArray(item.items) ? item.items : []) {
        const doc = asRecord(rawDoc);
        if (!doc) continue;
        const title = asString(doc.title);
        const href = asString(doc.href);
        if (!title || !/^https?:\/\//i.test(href)) continue;
        docs.push({
          title,
          href,
          meta: asString(doc.meta) || undefined,
          description: asString(doc.description) || undefined,
        });
      }
      if (docs.length > 0) {
        cards.push({
          id,
          kind: 'doc',
          title: asString(item.title, '教学文档'),
          items: docs,
        });
      }
    } else if (kind === 'github') {
      const repo = asString(item.repo, name);
      const rawHref = asString(item.href);
      cards.push({
        id,
        kind: 'github',
        repo,
        href: /^https?:\/\//i.test(rawHref)
          ? rawHref
          : `https://github.com/search?q=${encodeURIComponent(repo)}&type=repositories`,
        meta: asString(item.meta) || undefined,
        description: asString(item.description) || undefined,
      });
    } else if (kind === 'graph') {
      const idMap = new Map<string, string>();
      const nodeIds = new Set<string>();
      const nodes: AskGraphNode[] = [];
      for (const rawNode of Array.isArray(item.nodes) ? item.nodes : []) {
        const node = asRecord(rawNode);
        if (!node) continue;
        const label = asString(node.label);
        if (!label) continue;
        const rawId = asString(node.id) || slugify(label);
        const center = Boolean(node.center);
        const nodeId = center ? conceptId : rawId;
        if (nodeIds.has(nodeId)) continue;
        idMap.set(rawId, nodeId);
        nodeIds.add(nodeId);
        nodes.push({
          id: nodeId,
          label,
          existing: center ? true : Boolean(node.existing) && existingIds.has(rawId),
          center,
        });
      }
      if (!nodes.some((node) => node.center)) {
        nodes.unshift({ id: conceptId, label: name, existing: true, center: true });
        nodeIds.add(conceptId);
      }
      const edges: AskGraphEdge[] = [];
      for (const rawEdge of Array.isArray(item.edges) ? item.edges : []) {
        const edge = asRecord(rawEdge);
        if (!edge) continue;
        const rawFrom = asString(edge.from);
        const rawTo = asString(edge.to);
        const from = idMap.get(rawFrom) ?? rawFrom;
        const to = idMap.get(rawTo) ?? rawTo;
        if (!from || !to || from === to || !nodeIds.has(from) || !nodeIds.has(to)) continue;
        edges.push({ from, to, label: asString(edge.label, '相关') });
      }
      graphCard = {
        id,
        kind: 'graph',
        title: asString(item.title, '关系图谱'),
        nodes,
        edges,
      };
      cards.push(graphCard);
    } else if (kind === 'system') {
      const branches: AskSystemBranch[] = [];
      for (const rawBranch of Array.isArray(item.branches) ? item.branches : []) {
        const branch = asRecord(rawBranch);
        if (!branch) continue;
        const label = asString(branch.label);
        const items = asStringList(branch.items);
        if (!label || items.length === 0) continue;
        branches.push({
          label,
          items,
          highlight: asString(branch.highlight) || undefined,
        });
      }
      if (branches.length > 0) {
        cards.push({
          id,
          kind: 'system',
          title: asString(item.title, '知识体系'),
          root: asString(item.root, '知识体系'),
          branches,
        });
      }
    }
  }

  if (!definition) {
    const definitionCard = cards.find(
      (card): card is Extract<AskCard, { kind: 'definition' }> => card.kind === 'definition'
    );
    definition = definitionCard?.text ?? `「${name}」是一个值得建立独立词条的概念。`;
  }
  if (!cards.some((card) => card.kind === 'definition')) {
    cards.unshift({ id: 'definition-fallback', kind: 'definition', text: definition });
  }
  if (!cards.some((card) => card.kind === 'image')) {
    cards.push({
      id: 'image-fallback',
      kind: 'image',
      src: conceptMapDataUri(name),
      alt: `${name} 概念结构图`,
      caption: `围绕「${name}」的概念地图：定义、原理、代码、应用与资料。`,
    });
  }
  if (!cards.some((card) => card.kind === 'video')) {
    cards.push({ id: 'video-fallback', kind: 'video', ...CS336_VIDEO });
  }
  if (!cards.some((card) => card.kind === 'doc')) {
    cards.push({
      id: 'doc-fallback',
      kind: 'doc',
      title: '教学文档',
      items: [
        {
          title: `${name} · 维基百科`,
          href: `https://zh.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(name)}`,
          meta: 'Wikipedia',
          description: '查阅定义、背景与延伸阅读。',
        },
        {
          title: `${name} · arXiv 论文`,
          href: `https://arxiv.org/search/?query=${encodeURIComponent(name)}&searchtype=all`,
          meta: 'arXiv',
          description: '搜索相关论文与最新研究。',
        },
      ],
    });
  }
  if (!cards.some((card) => card.kind === 'github')) {
    cards.push({
      id: 'github-fallback',
      kind: 'github',
      repo: `${name} · GitHub 仓库`,
      href: `https://github.com/search?q=${encodeURIComponent(name)}&type=repositories`,
      meta: 'GitHub Search',
      description: '查找相关开源实现、示例与工具。',
    });
  }
  if (!graphCard) {
    const related = ['transformer', 'attention', 'language-model']
      .map((id) => concepts.find((concept) => concept.id === id))
      .filter((concept): concept is Concept => Boolean(concept));
    graphCard = {
      id: 'graph-fallback',
      kind: 'graph',
      title: '关系图谱',
      nodes: [
        { id: conceptId, label: name, existing: true, center: true },
        ...related.map((concept) => ({ id: concept.id, label: concept.name, existing: true })),
      ],
      edges: related.map((concept) => ({ from: conceptId, to: concept.id, label: '相关' })),
    };
    cards.push(graphCard);
  }
  if (!cards.some((card) => card.kind === 'system')) {
    cards.push({ ...buildSystemCard(name, group), id: 'system-fallback' });
  }

  cards.sort((a, b) => CARD_ORDER[a.kind] - CARD_ORDER[b.kind]);

  const relationList: Relation[] = [];
  const relationIds = new Set<string>();
  for (const edge of graphCard.edges) {
    const otherId =
      edge.from === conceptId ? edge.to : edge.to === conceptId ? edge.from : null;
    if (!otherId || otherId === conceptId || !existingIds.has(otherId)) continue;
    const kind = inferRelationKind(edge.label);
    let from = conceptId;
    let to = otherId;
    if (kind === 'prereq') {
      from = otherId;
      to = conceptId;
    } else if (kind === 'applies') {
      from = conceptId;
      to = otherId;
    } else {
      from = otherId;
      to = conceptId;
    }
    const id = `rel-${from}-${kind}-${to}`;
    if (relationIds.has(id) || relations.some((relation) => relation.id === id)) continue;
    relationIds.add(id);
    relationList.push({
      id,
      from,
      to,
      kind,
      evidenceIds: [],
      manualReason: `知识问答 Agent 生成的关联：${name}（${edge.label}）。`,
      origin: 'user',
    });
  }

  const concept = conceptFromCards({
    id: conceptId,
    name,
    aliases,
    group,
    icon,
    definition,
    cards,
  });

  return {
    topic,
    conceptId,
    name,
    existingConcept: false,
    cards,
    concept,
    relations: relationList,
  };
}
