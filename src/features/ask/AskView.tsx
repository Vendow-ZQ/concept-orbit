// 知识问答：提问一个概念 → 流式生成一组知识卡片 → 整理 / 保存到知识图谱与词条图板

import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import type {
  ChangeSet,
  Concept,
  Evidence,
  Relation,
  ResearchPage,
  Source,
} from '../../contracts';
import { useNavigation } from '../shell/NavigationProvider';
import { readLastConceptId } from '../shell/lastConcept';
import { ConceptReferencePanel } from '../wiki/ConceptReferencePanel';
import { ConceptTree } from '../wiki/ConceptTree';
import { Latex } from '../wiki/rich/Latex';
import { NotebookCell } from '../wiki/rich/NotebookCell';
import { YouTubeEmbed } from '../wiki/rich/YouTubeEmbed';
import { WikiStoreBoundary, useWikiStore } from '../wiki/storeBridge';
import { useSidePanels } from '../wiki/useSidePanels';
import { useStoreQuery } from '../wiki/useStoreQuery';
import { WorkspaceHeader } from '../wiki/WorkspaceHeader';
import {
  fetchServerAgentStatus,
  readRuntimeAgentConfig,
  requestRuntimeAgent,
  requestServerAgent,
  writeRuntimeAgentConfig,
  type AgentRequestResult,
  type RuntimeAgentConfig,
  type ServerAgentStatus,
} from './agentClient';
import {
  buildAnswer,
  buildAnswerFromAgent,
  type AskAnswer,
  type AskCard,
  type AskGraphNode,
} from './answers';
import '../wiki/wiki.css';
import '../wiki/board.css';
import './ask.css';

const EXAMPLES = ['什么是 SGLang？', '什么是 KV Cache？', '什么是 Attention？'];

const LEFT_KEY = 'concept-orbit:ask-left';
const RIGHT_KEY = 'concept-orbit:ask-right';

function readOpen(key: string, fallback: boolean): boolean {
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : value === '1';
  } catch {
    return fallback;
  }
}

function writeOpen(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // 忽略隐私模式写入失败
  }
}

interface GraphLayout {
  positions: Map<string, { x: number; y: number }>;
}

function layoutGraph(nodes: AskGraphNode[]): GraphLayout {
  const positions = new Map<string, { x: number; y: number }>();
  const center = nodes.find((node) => node.center) ?? nodes[0];
  if (!center) return { positions };
  positions.set(center.id, { x: 210, y: 150 });
  const others = nodes.filter((node) => node.id !== center.id);
  const radiusX = others.length > 4 ? 152 : 140;
  const radiusY = others.length > 4 ? 104 : 96;
  others.forEach((node, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / Math.max(others.length, 1);
    positions.set(node.id, {
      x: 210 + Math.cos(angle) * radiusX,
      y: 150 + Math.sin(angle) * radiusY,
    });
  });
  return { positions };
}

function AskViewInner() {
  const { store, ready } = useWikiStore();
  const { openConcept, openGraph } = useNavigation();
  const query = useStoreQuery<{
    concepts: Concept[];
    relations: Relation[];
    evidences: Evidence[];
    sources: Source[];
    changeSets: ChangeSet[];
    pages: ResearchPage[];
  }>(
    async () => {
      const [concepts, relations, evidences, sources, changeSets, pages] = await Promise.all([
        store.getConcepts(),
        store.getRelations(),
        store.getEvidence(),
        store.getSources(),
        store.getChangeSets(),
        store.getPages(),
      ]);
      return { concepts, relations, evidences, sources, changeSets, pages };
    },
    [store],
    {
      concepts: [] as Concept[],
      relations: [] as Relation[],
      evidences: [] as Evidence[],
      sources: [] as Source[],
      changeSets: [] as ChangeSet[],
      pages: [] as ResearchPage[],
    }
  );
  const { concepts, relations, evidences, sources, changeSets, pages } = query.data;

  const [leftOpen, setLeftOpen] = useState(() => readOpen(LEFT_KEY, true));
  const [rightOpen, setRightOpen] = useState(() => readOpen(RIGHT_KEY, true));
  const panels = useSidePanels('ask');

  const toggleLeft = (value: boolean): void => {
    setLeftOpen(value);
    writeOpen(LEFT_KEY, value);
  };

  const toggleRight = (value: boolean): void => {
    setRightOpen(value);
    writeOpen(RIGHT_KEY, value);
  };

  const [input, setInput] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AskAnswer | null>(null);
  const [visibleCount, setVisibleCount] = useState(0);
  const [typedCount, setTypedCount] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [layoutMode, setLayoutMode] = useState<'single' | 'double'>('single');
  const [settling, setSettling] = useState(false);
  const [serverAgent, setServerAgent] = useState<ServerAgentStatus | null>(null);
  const [runtimeConfig, setRuntimeConfig] = useState<RuntimeAgentConfig | null>(() =>
    readRuntimeAgentConfig()
  );
  const [agentOpen, setAgentOpen] = useState(false);
  const [draftBaseUrl, setDraftBaseUrl] = useState('');
  const [draftKey, setDraftKey] = useState('');
  const [draftModel, setDraftModel] = useState('');
  const [agentFormError, setAgentFormError] = useState<string | null>(null);
  const [agentNotice, setAgentNotice] = useState<string | null>(null);

  const timersRef = useRef<number[]>([]);
  const typeTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const agentAbortRef = useRef<AbortController | null>(null);

  const clearTimers = (): void => {
    for (const timer of timersRef.current) window.clearTimeout(timer);
    timersRef.current = [];
    if (typeTimerRef.current !== null) {
      window.clearInterval(typeTimerRef.current);
      typeTimerRef.current = null;
    }
  };

  useEffect(() => {
    let active = true;
    void fetchServerAgentStatus().then((status) => {
      if (active) setServerAgent(status);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      agentAbortRef.current?.abort();
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const revealAnswer = (next: AskAnswer): void => {
    clearTimers();
    setAnswer(next);
    setSaved(next.existingConcept);
    setVisibleCount(1);
    setTypedCount(0);
    setGenerating(true);

    const definition = next.cards[0];
    const fullLength = definition && definition.kind === 'definition' ? definition.text.length : 0;
    if (fullLength > 0) {
      typeTimerRef.current = window.setInterval(() => {
        setTypedCount((count) => {
          const nextCount = Math.min(fullLength, count + 4);
          if (nextCount >= fullLength && typeTimerRef.current !== null) {
            window.clearInterval(typeTimerRef.current);
            typeTimerRef.current = null;
          }
          return nextCount;
        });
      }, 26);
    } else {
      setTypedCount(0);
    }

    const startDelay = Math.min(1200, Math.max(350, fullLength * 6));
    next.cards.slice(1).forEach((_, index) => {
      const timer = window.setTimeout(() => {
        setVisibleCount(Math.max(index + 2, 1));
        if (index === next.cards.length - 2) {
          setGenerating(false);
        }
      }, startDelay + index * 380);
      timersRef.current.push(timer);
    });
    if (next.cards.length <= 1) {
      setGenerating(false);
    }
  };

  const runQuestion = (raw: string): void => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    clearTimers();
    agentAbortRef.current?.abort();
    setQuestion(trimmed);
    setInput(trimmed);
    setError(null);
    setSaving(false);
    setLayoutMode('single');
    setSettling(false);
    setAnswer(null);
    setSaved(false);
    setVisibleCount(0);
    setTypedCount(0);
    setGenerating(true);
    setAgentNotice(null);

    const local = buildAnswer(trimmed, concepts, relations);
    if (local.existingConcept) {
      revealAnswer(local);
      return;
    }

    const controller = new AbortController();
    agentAbortRef.current = controller;
    const attempts: (() => Promise<AgentRequestResult>)[] = [];
    if (serverAgent?.configured) {
      attempts.push(() => requestServerAgent(trimmed, concepts, controller.signal));
    }
    if (runtimeConfig) {
      attempts.push(() => requestRuntimeAgent(trimmed, concepts, runtimeConfig, controller.signal));
    }
    if (attempts.length === 0) {
      revealAnswer(local);
      return;
    }

    void (async () => {
      let next: AskAnswer | null = null;
      let notice: string | null = null;
      for (const attempt of attempts) {
        try {
          const result = await attempt();
          if ('answer' in result) {
            next = buildAnswerFromAgent(result.answer, concepts, relations);
            notice = null;
            break;
          }
          notice = `Agent 调用失败，已回退本地生成：${result.error}`;
        } catch (err: unknown) {
          if (err instanceof Error && err.name === 'AbortError') return;
          notice = `Agent 调用失败，已回退本地生成：${err instanceof Error ? err.message : String(err)}`;
        }
      }
      if (controller.signal.aborted) return;
      setAgentNotice(notice);
      revealAnswer(next ?? local);
    })();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    runQuestion(input);
  };

  const agentOnline = Boolean(serverAgent?.configured || runtimeConfig);
  const agentLabel = serverAgent?.configured
    ? `Agent · ${serverAgent.model ?? 'LLM'}`
    : runtimeConfig
      ? `Agent · ${runtimeConfig.model}`
      : '本地生成';

  const toggleAgentPanel = (): void => {
    if (!agentOpen) {
      setDraftBaseUrl('');
      setDraftKey('');
      setDraftModel('');
      setAgentFormError(null);
    }
    setAgentOpen((open) => !open);
  };

  const handleSaveAgentConfig = (): void => {
    const baseUrl = draftBaseUrl.trim();
    const model = draftModel.trim();
    const apiKey = draftKey.trim() || runtimeConfig?.apiKey || '';
    if (!baseUrl || !model || !apiKey) {
      setAgentFormError('请填写接口地址、模型名称和 API Key');
      return;
    }
    const config: RuntimeAgentConfig = { baseUrl, apiKey, model };
    writeRuntimeAgentConfig(config);
    setRuntimeConfig(config);
    setDraftKey('');
    setAgentFormError(null);
    setAgentOpen(false);
  };

  const handleClearAgentConfig = (): void => {
    writeRuntimeAgentConfig(null);
    setRuntimeConfig(null);
    setDraftKey('');
    setAgentFormError(null);
    setAgentOpen(false);
  };

  const handleArrange = (): void => {
    if (!answer) return;
    setLayoutMode((mode) => (mode === 'single' ? 'double' : 'single'));
    setSettling(true);
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => {
      setSettling(false);
      settleTimerRef.current = null;
    }, 900);
  };

  const handleSave = async (): Promise<void> => {
    if (!answer || saving) return;
    if (answer.existingConcept) {
      setSaved(true);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const existing = concepts.find((concept) => concept.id === answer.conceptId);
      const nextConcept: Concept = existing
        ? {
            ...answer.concept,
            wiki: {
              ...answer.concept.wiki,
              revision: existing.wiki.revision + 1,
              updatedAt: new Date().toISOString(),
            },
          }
        : answer.concept;
      await store.putConcept(nextConcept);
      const existingRelationIds = new Set(relations.map((relation) => relation.id));
      for (const relation of answer.relations) {
        if (!existingRelationIds.has(relation.id)) {
          await store.putRelation(relation);
        }
      }
      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const visibleCards = useMemo(
    () => (answer ? answer.cards.slice(0, visibleCount) : []),
    [answer, visibleCount]
  );

  const existingConceptIds = useMemo(() => new Set(concepts.map((concept) => concept.id)), [concepts]);

  const renderCard = (card: AskCard, index: number) => {
    const style = { '--ask-index': index } as CSSProperties;
    if (card.kind === 'definition') {
      const full = card.text;
      const shown = generating && typedCount < full.length ? full.slice(0, typedCount) : full;
      return (
        <article key={card.id} className="ask-card ask-card--definition" style={style}>
          <span className="ask-card__tag">一句话定义</span>
          <p className="ask-card__definition">
            {shown}
            {generating && typedCount < full.length ? <span className="ask-caret" /> : null}
          </p>
        </article>
      );
    }
    if (card.kind === 'image') {
      return (
        <article key={card.id} className="ask-card ask-card--image" style={style}>
          <span className="ask-card__tag">图解</span>
          <img className="ask-card__image" src={card.src} alt={card.alt} />
          {card.caption ? <p className="ask-card__caption">{card.caption}</p> : null}
        </article>
      );
    }
    if (card.kind === 'code') {
      return (
        <article key={card.id} className="ask-card ask-card--code" style={style}>
          <span className="ask-card__tag">代码</span>
          <h3 className="ask-card__title">{card.title}</h3>
          <div className="ask-code-stack">
            {card.cells.map((cell, cellIndex) => (
              <NotebookCell
                key={`${card.id}-${cellIndex}`}
                language={cell.language}
                code={cell.code}
                title={cell.title}
                runnable={cell.runnable ?? true}
                caption={cell.caption}
              />
            ))}
          </div>
        </article>
      );
    }
    if (card.kind === 'formula') {
      return (
        <article key={card.id} className="ask-card ask-card--formula" style={style}>
          <span className="ask-card__tag">LaTeX 公式</span>
          <div className="ask-formula">
            <Latex latex={card.latex} display />
          </div>
          {card.caption ? <p className="ask-card__caption">{card.caption}</p> : null}
        </article>
      );
    }
    if (card.kind === 'video') {
      return (
        <article key={card.id} className="ask-card ask-card--video" style={style}>
          <span className="ask-card__tag">教学视频</span>
          <YouTubeEmbed
            videoId={card.videoId}
            title={card.title}
            channel={card.channel}
            url={card.url}
            caption={card.caption}
          />
        </article>
      );
    }
    if (card.kind === 'doc') {
      return (
        <article key={card.id} className="ask-card ask-card--doc" style={style}>
          <span className="ask-card__tag">教学文档</span>
          <h3 className="ask-card__title">{card.title}</h3>
          <ul className="ask-doc-list">
            {card.items.map((item) => (
              <li key={item.href}>
                <a href={item.href} target="_blank" rel="noreferrer">
                  <strong>{item.title}</strong>
                  {item.meta ? <span>{item.meta}</span> : null}
                </a>
                {item.description ? <p>{item.description}</p> : null}
              </li>
            ))}
          </ul>
        </article>
      );
    }
    if (card.kind === 'github') {
      return (
        <article key={card.id} className="ask-card ask-card--github" style={style}>
          <span className="ask-card__tag">GitHub</span>
          <div className="ask-github">
            <div className="ask-github__mark" aria-hidden="true">
              ⌥
            </div>
            <div className="ask-github__body">
              <a href={card.href} target="_blank" rel="noreferrer" className="ask-github__repo">
                {card.repo}
              </a>
              {card.meta ? <span className="ask-github__meta">{card.meta}</span> : null}
              {card.description ? <p>{card.description}</p> : null}
            </div>
          </div>
        </article>
      );
    }
    if (card.kind === 'graph') {
      const { positions } = layoutGraph(card.nodes);
      const canOpen = (node: AskGraphNode): boolean =>
        Boolean(node.existing) && existingConceptIds.has(node.id);
      return (
        <article key={card.id} className="ask-card ask-card--graph" style={style}>
          <span className="ask-card__tag">知识图谱 · 关系图谱</span>
          <h3 className="ask-card__title">{card.title}</h3>
          <svg className="ask-graph" viewBox="0 0 420 300" role="img" aria-label={`${answer?.name ?? ''} 关系图谱`}>
            {card.edges.map((edge) => {
              const from = positions.get(edge.from);
              const to = positions.get(edge.to);
              if (!from || !to) return null;
              const dx = to.x - from.x;
              const dy = to.y - from.y;
              const length = Math.hypot(dx, dy) || 1;
              const px = from.x + dx * 0.46;
              const py = from.y + dy * 0.46;
              const ox = (-dy / length) * 9;
              const oy = (dx / length) * 9;
              return (
                <g key={`${edge.from}-${edge.to}`}>
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke="#b7c1cd"
                    strokeWidth="1.4"
                    strokeDasharray={edge.label === '相关' ? '5 5' : undefined}
                  />
                  <text x={px + ox} y={py + oy} textAnchor="middle" className="ask-graph__edge-label">
                    {edge.label}
                  </text>
                </g>
              );
            })}
            {card.nodes.map((node) => {
              const position = positions.get(node.id);
              if (!position) return null;
              const clickable = canOpen(node);
              return (
                <g
                  key={node.id}
                  className={`ask-graph__node${node.center ? ' ask-graph__node--center' : ''}${
                    clickable ? ' ask-graph__node--clickable' : ''
                  }`}
                  transform={`translate(${position.x} ${position.y})`}
                  onClick={clickable ? () => openConcept(node.id) : undefined}
                >
                  <circle r={node.center ? 30 : 20} />
                  <text
                    y={node.center ? 4 : 36}
                    textAnchor="middle"
                    className={`ask-graph__label${node.center ? ' ask-graph__label--center' : ''}`}
                  >
                    {node.label}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="ask-graph__footer">
            <span>{card.nodes.length} 个关联节点</span>
            <button type="button" onClick={() => openGraph()}>
              打开完整知识图谱 →
            </button>
          </div>
        </article>
      );
    }
    // system
    return (
      <article key={card.id} className="ask-card ask-card--system" style={style}>
        <span className="ask-card__tag">知识体系</span>
        <h3 className="ask-card__title">{card.title}</h3>
        <div className="ask-system">
          <div className="ask-system__root">{card.root}</div>
          <div className="ask-system__branches">
            {card.branches.map((branch) => (
              <div key={branch.label} className="ask-system__branch">
                <h4>{branch.label}</h4>
                <ul>
                  {branch.items.map((item) => (
                    <li
                      key={item}
                      className={item === branch.highlight ? 'is-highlight' : undefined}
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </article>
    );
  };

  const handleKeyExample = (example: string): void => {
    setInput(example);
    runQuestion(example);
  };

  const panelConcept = answer
    ? concepts.find((item) => item.id === answer.conceptId) ?? answer.concept
    : null;

  return (
    <div className="ask-page">
      <aside
        className={`side-panel side-panel--left${leftOpen ? '' : ' side-panel--closed'}${
          panels.left.dragging ? ' side-panel--resizing' : ''
        }`}
        style={leftOpen ? { width: panels.left.width, flexBasis: panels.left.width } : undefined}
      >
        <ConceptTree
          concepts={concepts}
          activeId={panelConcept?.id}
          onOpenConcept={(nextId) => openConcept(nextId)}
          onCollapse={() => toggleLeft(false)}
        />
        <div
          className="side-panel__resize"
          aria-label="调整概念栏宽度"
          {...panels.left.resizerProps}
        />
      </aside>
      {!leftOpen ? (
        <button
          type="button"
          className="side-tab side-tab--left"
          aria-label="展开概念栏"
          onClick={() => toggleLeft(true)}
        >
          ›
        </button>
      ) : null}

      <main className="ask-main">
        <WorkspaceHeader
          title="知识问答"
          titleExtra={
            <button
              type="button"
              className={`ask-agent-pill${agentOnline ? ' is-online' : ''}`}
              onClick={toggleAgentPanel}
              aria-expanded={agentOpen}
              title="配置知识问答 LLM Agent"
            >
              <span className="ask-agent-pill__dot" aria-hidden="true" />
              {agentLabel}
            </button>
          }
          leftClosed={!leftOpen}
          rightClosed={!rightOpen}
          left={
            <>
              <button
                type="button"
                className="ws-head__btn"
                onClick={() => openConcept(readLastConceptId())}
              >
                概念
              </button>
              <button type="button" className="ws-head__btn" onClick={() => openGraph()}>
                图谱
              </button>
            </>
          }
          right={
            <>
              <button
                type="button"
                className="ws-head__btn"
                onClick={handleArrange}
                disabled={!answer || answer.cards.length === 0}
              >
                整理
              </button>
              {saved && answer ? (
                <button
                  type="button"
                  className="ws-head__btn ws-head__btn--primary"
                  onClick={() => openConcept(answer.conceptId)}
                >
                  打开词条
                </button>
              ) : (
                <button
                  type="button"
                  className="ws-head__btn ws-head__btn--primary"
                  onClick={() => void handleSave()}
                  disabled={!answer || generating || saving || !ready}
                >
                  {saving ? '保存中…' : '保存'}
                </button>
              )}
            </>
          }
        />
        {agentOpen ? (
          <div className="ask-agent-panel" role="dialog" aria-label="LLM Agent 配置">
            <h3>LLM Agent 配置</h3>
            <label>
              接口地址
              <input
                type="text"
                value={draftBaseUrl}
                onChange={(event) => setDraftBaseUrl(event.target.value)}
                placeholder="https://api.openai.com/v1"
                autoComplete="off"
              />
            </label>
            <label>
              模型
              <input
                type="text"
                value={draftModel}
                onChange={(event) => setDraftModel(event.target.value)}
                placeholder="模型名称"
                autoComplete="off"
              />
            </label>
            <label>
              API Key
              <input
                type="password"
                value={draftKey}
                onChange={(event) => setDraftKey(event.target.value)}
                placeholder="sk-..."
                autoComplete="off"
              />
            </label>
            {agentFormError ? (
              <p className="ask-error" role="alert">
                {agentFormError}
              </p>
            ) : null}
            <div className="ask-agent-panel__actions">
              <button type="button" className="ask-btn ask-btn--primary" onClick={handleSaveAgentConfig}>
                保存配置
              </button>
              {runtimeConfig ? (
                <button type="button" className="ask-btn" onClick={handleClearAgentConfig}>
                  清除
                </button>
              ) : null}
              <button type="button" className="ask-btn" onClick={() => setAgentOpen(false)}>
                关闭
              </button>
            </div>
          </div>
        ) : null}

        <div className="ask-scroll">
        {answer ? (
          <>
            <div className={`ask-answer-head ask-answer-head--${layoutMode}`}>
              <div>
                <span className="ask-answer-head__eyebrow">问题</span>
                <h2>{question}</h2>
              </div>
            </div>
            {agentNotice ? (
              <p className="ask-agent-note" role="status">
                {agentNotice}
              </p>
            ) : null}
            <div
              className={`ask-stream ask-stream--${layoutMode}${settling ? ' is-settling' : ''}`}
            >
              {visibleCards.map((card, index) => renderCard(card, index))}
              {generating ? (
                <div className="ask-stream__pending" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
              ) : null}
            </div>
          </>
        ) : generating ? (
          <div className="ask-thinking-card">
            <span className="ask-card__tag">知识问答 Agent</span>
            <p>正在理解问题并整理知识卡片…</p>
            <div className="ask-stream__pending" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </div>
        ) : null}
      </div>

      <div className="ask-dock">
        <div className="ask-dock__inner">
          <div className="ask-examples">
            {EXAMPLES.map((example) => (
              <button key={example} type="button" onClick={() => handleKeyExample(example)}>
                {example}
              </button>
            ))}
          </div>
          <form className="ask-form" onSubmit={handleSubmit}>
            <span className="ask-form__glyph" aria-hidden="true">
              ✦
            </span>
            <input
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="问一个概念，例如：什么是 SGLang？"
              aria-label="知识问答问题"
            />
            <button type="submit" disabled={!input.trim() || generating}>
              {generating ? '生成中…' : '提问'}
            </button>
          </form>
          {error ? (
            <p className="ask-error" role="alert">
              保存失败：{error}
            </p>
          ) : null}
        </div>
      </div>
      </main>

      <aside
        className={`side-panel side-panel--right${rightOpen ? '' : ' side-panel--closed'}${
          panels.right.dragging ? ' side-panel--resizing' : ''
        }`}
        style={rightOpen ? { width: panels.right.width, flexBasis: panels.right.width } : undefined}
      >
        <ConceptReferencePanel
          concept={panelConcept}
          concepts={concepts}
          relations={relations}
          evidences={evidences}
          sources={sources}
          changeSets={changeSets}
          pages={pages}
          onCollapse={() => toggleRight(false)}
        />
        <div
          className="side-panel__resize"
          aria-label="调整引用栏宽度"
          {...panels.right.resizerProps}
        />
      </aside>
      {!rightOpen ? (
        <button
          type="button"
          className="side-tab side-tab--right"
          aria-label="展开引用栏"
          onClick={() => toggleRight(true)}
        >
          ‹
        </button>
      ) : null}
    </div>
  );
}

export function AskView() {
  return (
    <WikiStoreBoundary>
      <AskViewInner />
    </WikiStoreBoundary>
  );
}
