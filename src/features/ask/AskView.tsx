// 知识问答：提问一个概念 → 流式生成一组知识卡片 → 整理 / 保存到知识图谱与词条图板

import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import type { Concept, Relation } from '../../contracts';
import { useNavigation } from '../shell/NavigationProvider';
import { Latex } from '../wiki/rich/Latex';
import { NotebookCell } from '../wiki/rich/NotebookCell';
import { YouTubeEmbed } from '../wiki/rich/YouTubeEmbed';
import { WikiStoreBoundary, useWikiStore } from '../wiki/storeBridge';
import { useStoreQuery } from '../wiki/useStoreQuery';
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
import './ask.css';

const EXAMPLES = ['什么是 SGLang？', '什么是 KV Cache？', '什么是 Attention？'];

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
  const query = useStoreQuery<{ concepts: Concept[]; relations: Relation[] }>(
    async () => {
      const [concepts, relations] = await Promise.all([store.getConcepts(), store.getRelations()]);
      return { concepts, relations };
    },
    [store],
    { concepts: [] as Concept[], relations: [] as Relation[] }
  );
  const { concepts, relations } = query.data;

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
      setDraftBaseUrl(runtimeConfig?.baseUrl ?? serverAgent?.baseUrl ?? 'https://api.openai.com/v1');
      setDraftKey('');
      setDraftModel(runtimeConfig?.model ?? serverAgent?.model ?? 'gpt-4o-mini');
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

  return (
    <div className="ask-page">
      <header className="ask-head">
        <div className="ask-head__left">
          <a className="ask-back" href="#/graph" aria-label="返回知识图谱" title="返回知识图谱">
            ←
          </a>
          <h1>知识问答</h1>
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
        </div>
        <div className="ask-head__actions">
          <button
            type="button"
            className="ask-btn"
            onClick={handleArrange}
            disabled={!answer || answer.cards.length === 0}
          >
            整理
          </button>
          {saved && answer ? (
            <button
              type="button"
              className="ask-btn ask-btn--primary"
              onClick={() => openConcept(answer.conceptId)}
            >
              打开词条
            </button>
          ) : (
            <button
              type="button"
              className="ask-btn ask-btn--primary"
              onClick={() => void handleSave()}
              disabled={!answer || generating || saving || !ready}
            >
              {saving ? '保存中…' : '保存'}
            </button>
          )}
        </div>
        {agentOpen ? (
          <div className="ask-agent-panel" role="dialog" aria-label="LLM Agent 配置">
            <h3>LLM Agent 配置</h3>
            <p className="ask-agent-panel__hint">
              本地 dev / preview 优先读取 .env.local 中的 LLM_API_KEY、LLM_BASE_URL、LLM_MODEL；静态部署可在这里填写，配置只保存在当前浏览器。
            </p>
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
                placeholder="gpt-4o-mini"
                autoComplete="off"
              />
            </label>
            <label>
              API Key
              <input
                type="password"
                value={draftKey}
                onChange={(event) => setDraftKey(event.target.value)}
                placeholder={runtimeConfig ? '已保存，留空保持不变' : 'sk-...'}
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
      </header>

      <div className="ask-scroll">
        {answer ? (
          <>
            <div className="ask-answer-head">
              <div>
                <span className="ask-answer-head__eyebrow">问题</span>
                <h2>{question}</h2>
              </div>
              <div className="ask-answer-head__meta">
                {generating ? (
                  <span className="ask-thinking">
                    正在生成知识卡片 <b>{visibleCards.length}</b> / {answer.cards.length}
                  </span>
                ) : (
                  <span>
                    已生成 {answer.cards.length} 张卡片
                    {saved ? ' · 已保存到知识库' : ''}
                  </span>
                )}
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
            {saved && answer ? (
              <div className="ask-saved" role="status">
                <span>
                  「{answer.name}」已保存到知识库与知识图谱，可在图谱或词条列表中打开。
                </span>
                <button type="button" onClick={() => openConcept(answer.conceptId)}>
                  打开词条图板 →
                </button>
              </div>
            ) : null}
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
