// 关系类别文案与类别色常量（SVG 属性无法稳定读取 CSS 变量，故用类别色常量）。

import type { RelationKind } from '../../contracts';
import type { RelationFilter } from './types';

export const RELATION_KIND_LABEL: Record<RelationKind, string> = {
  prereq: '前置',
  applies: '应用',
  related: '相关',
};

export const RELATION_COLORS: Record<RelationKind, string> = {
  prereq: '#0a5f68', // 与 --accent-strong 一致：青蓝
  applies: '#b45309', // 琥珀：应用
  related: '#6d5bd0', // 紫：相关
};

export const RELATION_FILTERS: Array<{ value: RelationFilter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'prereq', label: '前置' },
  { value: 'applies', label: '应用' },
  { value: 'related', label: '相关' },
];
