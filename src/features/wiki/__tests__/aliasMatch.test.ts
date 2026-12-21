import { describe, expect, it } from 'vitest';
import type { Concept } from '../../../contracts';
import {
  findMentions,
  highlightMentions,
  matchConcepts,
  normalizeTerm,
  suggestNewConcepts,
} from '../aliasMatch';

const concepts: Concept[] = [
  {
    id: 'softmax',
    name: 'Softmax',
    aliases: ['Softmax 归一化', '归一化指数函数'],
    wiki: { summary: '', sections: [], revision: 1, updatedAt: '', updatedBy: 'seed' },
  },
  {
    id: 'temperature-sampling',
    name: '温度采样',
    aliases: ['Temperature Sampling', 'Temperature', '温度缩放'],
    wiki: { summary: '', sections: [], revision: 1, updatedAt: '', updatedBy: 'seed' },
  },
];

describe('normalizeTerm', () => {
  it('归一化大小写、空白与全半角', () => {
    expect(normalizeTerm('  Ｓｏｆｔｍａｘ　 归一化 ')).toBe('softmax归一化');
    expect(normalizeTerm('Temperature\t Sampling')).toBe('temperaturesampling');
    expect(normalizeTerm('温度 采样')).toBe('温度采样');
  });
});

describe('findMentions / matchConcepts', () => {
  it('匹配名称与别名，并返回原文中的准确位置', () => {
    const text = '温度采样在 Softmax 之前缩放 logits；Temperature Sampling 也常写作温度缩放。';
    const result = matchConcepts({ title: '温度采样：让分布变尖或变平', text }, concepts);

    const temperature = result.matches.find((m) => m.conceptId === 'temperature-sampling');
    expect(temperature).toBeDefined();
    expect(temperature?.matchType).toBe('exact');
    expect(temperature?.inTitle).toBe(true);
    expect(temperature?.mentions.map((m) => m.matchedText)).toEqual([
      '温度采样',
      'Temperature Sampling',
      '温度缩放',
    ]);
    const softmax = result.matches.find((m) => m.conceptId === 'softmax');
    expect(softmax?.mentions[0]?.matchedText).toBe('Softmax');

    for (const mention of result.mentions) {
      expect(text.slice(mention.start, mention.end)).toBe(mention.matchedText);
    }
    expect(result.mentions.every((m) => m.start < m.end)).toBe(true);
  });

  it('大小写、空白与全半角归一化后仍可命中别名', () => {
    const text = '使用 ＴＥＭＰＥＲＡＴＵＲＥ　ｓａｍｐｌｉｎｇ 与 softmax归一化 做实验。';
    const result = matchConcepts({ text }, concepts);

    const temperature = result.matches.find((m) => m.conceptId === 'temperature-sampling');
    expect(temperature?.matchType).toBe('alias');
    expect(temperature?.mentions[0]?.matchedText).toBe('ＴＥＭＰＥＲＡＴＵＲＥ　ｓａｍｐｌｉｎｇ');

    const softmax = result.matches.find((m) => m.conceptId === 'softmax');
    expect(softmax?.matchType).toBe('alias');
    expect(softmax?.mentions[0]?.matchedText).toBe('softmax归一化');
  });

  it('重叠提及优先更长匹配，且不重复重叠', () => {
    const text = 'Softmax 归一化 与 Softmax 不同。';
    const mentions = findMentions(text, concepts);
    expect(mentions.map((m) => m.matchedText)).toEqual(['Softmax 归一化', 'Softmax']);
    for (let i = 1; i < mentions.length; i += 1) {
      expect(mentions[i].start).toBeGreaterThanOrEqual(mentions[i - 1].end);
    }
  });

  it('返回未匹配的标题片段与新概念候选', () => {
    const result = matchConcepts(
      { title: '温度采样：分布形状调节', text: '温度采样经常与 Top-p 采样一起使用。' },
      concepts
    );
    expect(result.unmatched).not.toContain('温度采样');
    expect(result.unmatched).toContain('分布形状调节');

    const suggestions = suggestNewConcepts(
      { title: '温度采样：让分布变尖或变平', text: '温度采样经常与 Top-p 采样一起使用。' },
      concepts
    );
    expect(suggestions).toContain('Top-p 采样');
    expect(suggestions).not.toContain('温度采样');
  });

  it('highlightMentions 按位置切分原文', () => {
    const text = '先做温度采样，再做 Softmax。';
    const mentions = findMentions(text, concepts);
    const parts = highlightMentions(text, mentions);
    expect(parts.map((part) => part.text).join('')).toBe(text);
    expect(parts.filter((part) => part.mention).map((part) => part.text)).toEqual([
      '温度采样',
      'Softmax',
    ]);
  });
});
