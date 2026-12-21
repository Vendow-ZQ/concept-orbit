import { describe, expect, it } from 'vitest';
import { seedConcepts, seedRelations } from '../../../seed';
import { buildAnswerFromAgent } from '../answers';
import { normalizeChatEndpoint, parseAgentJsonContent } from '../agentPrompt';

describe('agent prompt helpers', () => {
  it('解析带代码块包裹的 JSON 响应', () => {
    const parsed = parseAgentJsonContent('```json\n{"name":"RAG","cards":[]}\n```');
    expect(parsed).toEqual({ name: 'RAG', cards: [] });
  });

  it('兼容基础地址与完整 chat/completions 地址', () => {
    expect(normalizeChatEndpoint('https://api.deepseek.com/v1')).toBe(
      'https://api.deepseek.com/v1/chat/completions'
    );
    expect(normalizeChatEndpoint('https://api.openai.com/v1/chat/completions/')).toBe(
      'https://api.openai.com/v1/chat/completions'
    );
  });
});

describe('buildAnswerFromAgent', () => {
  it('规范化模型返回的卡片、补齐缺失类型并生成概念与关系', () => {
    const answer = buildAnswerFromAgent(
      {
        topic: 'RAG',
        name: 'RAG',
        aliases: ['检索增强生成'],
        group: 'generation',
        icon: 'RG',
        definition: 'RAG 先检索再生成，降低幻觉并支持私有知识。',
        cards: [
          { kind: 'definition', text: 'RAG 先检索再生成，降低幻觉并支持私有知识。' },
          { kind: 'image', alt: 'RAG 流程', caption: '查询 → 检索 → 生成' },
          {
            kind: 'code',
            title: 'RAG 示例',
            cells: [
              {
                language: 'javascript',
                code: 'console.log("rag")',
                title: '检索示例',
                runnable: true,
              },
            ],
          },
          { kind: 'formula', latex: '$$p(y|x) = \\sum_d p(d|x)p(y|x,d)$$', caption: '组合分布' },
          {
            kind: 'graph',
            title: '关系图谱',
            nodes: [
              { id: 'rag', label: 'RAG', center: true },
              { id: 'transformer', label: 'Transformer', existing: true },
              { id: 'unknown-node', label: '未知概念', existing: true },
            ],
            edges: [
              { from: 'rag', to: 'transformer', label: '基础架构' },
              { from: 'rag', to: 'unknown-node', label: '相关' },
            ],
          },
        ],
      },
      seedConcepts,
      seedRelations
    );

    expect(answer.name).toBe('RAG');
    expect(answer.conceptId).toBe('rag');
    expect(answer.cards.map((card) => card.kind)).toEqual([
      'definition',
      'image',
      'code',
      'formula',
      'video',
      'doc',
      'github',
      'graph',
      'system',
    ]);
    const image = answer.cards.find((card) => card.kind === 'image');
    expect(image && image.kind === 'image' && image.src.startsWith('data:image/svg+xml')).toBe(true);
    const formula = answer.cards.find((card) => card.kind === 'formula');
    expect(formula && formula.kind === 'formula' && formula.latex).toBe(
      'p(y|x) = \\sum_d p(d|x)p(y|x,d)'
    );

    const graph = answer.cards.find((card) => card.kind === 'graph');
    expect(graph && graph.kind === 'graph').toBeTruthy();
    if (graph && graph.kind === 'graph') {
      const center = graph.nodes.find((node) => node.center);
      expect(center?.id).toBe('rag');
      expect(graph.nodes.find((node) => node.id === 'unknown-node')?.existing).toBe(false);
      expect(graph.edges).toHaveLength(2);
    }

    // 只保留指向已有概念的关系，且不重复已有关系
    expect(answer.relations).toHaveLength(1);
    expect(answer.relations[0]).toMatchObject({
      from: 'transformer',
      to: 'rag',
      kind: 'prereq',
    });

    expect(answer.concept.wiki.summary).toContain('RAG');
    expect(answer.concept.wiki.sections.some((section) => section.heading === '核心代码')).toBe(true);
    expect(answer.concept.wiki.resources?.some((resource) => resource.kind === 'github')).toBe(true);
  });

  it('拒绝非对象响应', () => {
    expect(() => buildAnswerFromAgent('bad', seedConcepts, seedRelations)).toThrow();
  });
});
