// 研究页主视图：正文阅读 + 选区动作 + 页底提问 + 运行中块 + 旁证/概念预览挂载 + 返回位置恢复

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  STORE_CHANGED_EVENT,
  usePanel,
  type Block,
  type Concept,
  type Evidence,
  type ExperimentParams,
  type GenerationAction,
  type GenerationSource,
  type Id,
  type InteractionState,
  type ParagraphBlock,
  type ResearchPage,
  type RuntimeBlock,
  type SessionState,
  type Source,
  type Store,
} from '../../contracts';
import { useNavigation } from '../shell/NavigationProvider';
import {
  applyKeptBlock,
  buildGenerationContext,
  mergeKeptBlock,
  resolveActionFromQuestion,
  runtimeBlockToBlock,
} from './actions';
import { AskBox } from './AskBox';
import { ConceptPreview } from './ConceptPreview';
import { resolveLocalGenerationSource, useResearchBlockStream } from './dynamicBridge';
import { EvidencePanel } from './EvidencePanel';
import { readPageLocation, savePageLocation } from './locationMemory';
import { Reader, type TextSelectionPayload } from './Reader';
import { SelectionToolbar } from './SelectionToolbar';
import { useResolvedStore } from './storeBridge';
import './research.css';

export interface ResearchViewProps {
  pageId: Id;
  /** 测试/装配可注入；默认使用共享存储上下文 */
  store?: Store;
  /** 测试可注入本地生成源；默认使用 features/dynamic 的 localScripts */
  generationSource?: GenerationSource;
}

export function ResearchView({ pageId, store: storeOverride, generationSource }: ResearchViewProps) {
  const { store, ready, error: storeInitError } = useResolvedStore(storeOverride);
  const { evidenceRequest, openEvidence, openConcept, openResearch, closePanel } = useNavigation();
  const { openPanel, panel } = usePanel();
  const stream = useResearchBlockStream();
  const { start: startStream, cancel: cancelStream, setTemperature, removeBlock } = stream;

  const [page, setPage] = useState<ResearchPage | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [session, setSession] = useState<SessionState | undefined>(undefined);
  const [sources, setSources] = useState<Source[]>([]);
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [evidences, setEvidences] = useState<Evidence[]>([]);

  const [activeBlockId, setActiveBlockId] = useState<Id | null>(null);
  const [activeParagraphId, setActiveParagraphId] = useState<Id | null>(null);
  const [selection, setSelection] = useState<TextSelectionPayload | null>(null);

  const [runAnchorBlockId, setRunAnchorBlockId] = useState<Id | null>(null);
  const [runtimeOrigin, setRuntimeOrigin] = useState<'local' | 'model' | null>(null);
  const [dismissedRuntimeIds, setDismissedRuntimeIds] = useState<Id[]>([]);
  const [runCancelled, setRunCancelled] = useState(false);
  const [runInFlight, setRunInFlight] = useState(false);

  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const source = useMemo(
    () => generationSource ?? resolveLocalGenerationSource(),
    [generationSource]
  );

  const pageRef = useRef<ResearchPage | undefined>(page);
  pageRef.current = page;
  const sessionRef = useRef<SessionState | undefined>(session);
  sessionRef.current = session;
  const activeBlockRef = useRef<Id | null>(activeBlockId);
  activeBlockRef.current = activeBlockId;
  const streamBlocksRef = useRef<Record<Id, RuntimeBlock>>(stream.blocks);
  streamBlocksRef.current = stream.blocks;
  const streamInteractionsRef = useRef<InteractionState>(stream.interactions);
  streamInteractionsRef.current = stream.interactions;
  const runAnchorRef = useRef<Id | null>(runAnchorBlockId);
  runAnchorRef.current = runAnchorBlockId;

  const restoredPageRef = useRef<Id | null>(null);
  const scrollBeforePanelRef = useRef<number | null>(null);

  // 页面切换时清理本地状态并停止旧请求
  useEffect(() => {
    setPage(undefined);
    setLoaded(false);
    setLoadError(null);
    setActiveBlockId(null);
    setActiveParagraphId(null);
    setSelection(null);
    setRunAnchorBlockId(null);
    setRuntimeOrigin(null);
    setDismissedRuntimeIds([]);
    setRunCancelled(false);
    setRunInFlight(false);
    setSaveError(null);
    setNotice(null);
    restoredPageRef.current = null;
  }, [pageId]);

  useEffect(() => {
    return () => {
      cancelStream();
    };
  }, [pageId, cancelStream]);

  // 读取页面、会话、资料与概念；监听存储变化刷新
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;

    const load = async () => {
      try {
        const [nextPage, nextSession, nextSources, nextConcepts, nextEvidences] =
          await Promise.all([
            store.getPage(pageId),
            store.getSession(),
            store.getSources(),
            store.getConcepts(),
            store.getEvidence(),
          ]);
        if (cancelled) return;
        setPage(nextPage);
        setSession(nextSession);
        setSources(nextSources);
        setConcepts(nextConcepts);
        setEvidences(nextEvidences);
        setLoadError(null);
        setLoaded(true);
      } catch (error) {
        if (cancelled) return;
        setLoadError(error instanceof Error ? error.message : String(error));
        setLoaded(true);
      }
    };

    void load();
    const onChange = () => {
      void load();
    };
    window.addEventListener(STORE_CHANGED_EVENT, onChange);
    return () => {
      cancelled = true;
      window.removeEventListener(STORE_CHANGED_EVENT, onChange);
    };
  }, [store, ready, pageId]);

  // 旁证请求 → 右栏 EvidencePanel
  useEffect(() => {
    if (!evidenceRequest) return;
    if (scrollBeforePanelRef.current === null) {
      scrollBeforePanelRef.current = window.scrollY;
    }
    openPanel({
      title: '旁证',
      content: (
        <EvidencePanel
          evidenceId={evidenceRequest.evidenceId}
          store={store}
          onReturn={closePanel}
        />
      ),
    });
  }, [evidenceRequest, openPanel, closePanel, store]);

  // 关闭右栏后回到原阅读位置
  useEffect(() => {
    if (panel) return;
    const savedY = scrollBeforePanelRef.current;
    if (savedY === null) return;
    scrollBeforePanelRef.current = null;
    try {
      window.scrollTo(0, savedY);
    } catch {
      // 测试或受限环境忽略滚动恢复
    }
  }, [panel]);

  // 页面内滚动位置与选中块记录
  const currentPageId = page?.id;
  useEffect(() => {
    if (!loaded || !currentPageId) return;
    const onScroll = () => {
      savePageLocation(currentPageId, {
        scrollY: window.scrollY,
        blockId: activeBlockRef.current ?? undefined,
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [loaded, currentPageId]);

  useEffect(() => {
    return () => {
      const current = pageRef.current;
      if (current) {
        savePageLocation(current.id, {
          scrollY: window.scrollY,
          blockId: activeBlockRef.current ?? undefined,
        });
      }
    };
  }, []);

  // 进入页面后恢复上次滚动位置与选中块（配合返回栈）
  useEffect(() => {
    if (!loaded || !page) return;
    if (restoredPageRef.current === page.id) return;
    restoredPageRef.current = page.id;
    const memory = readPageLocation(page.id);
    if (!memory) return;
    const timer = window.setTimeout(() => {
      try {
        window.scrollTo(0, memory.scrollY);
      } catch {
        // 忽略滚动恢复失败
      }
      if (memory.blockId) {
        const candidates = Array.from(document.querySelectorAll<HTMLElement>('[data-block-id]'));
        const target = candidates.find((el) => el.dataset.blockId === memory.blockId);
        if (target) {
          if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
          target.focus({ preventScroll: true });
          setActiveBlockId(memory.blockId);
        }
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loaded, page]);

  // 运行结束检测（不依赖具体 stream 实现是否暴露 activeRequestId）
  useEffect(() => {
    if (!runInFlight) return;
    if (runCancelled || stream.error) {
      setRunInFlight(false);
      return;
    }
    const blocks = Object.values(stream.blocks);
    if (blocks.length > 0 && blocks.every((block) => block.status === 'done')) {
      setRunInFlight(false);
    }
  }, [runInFlight, runCancelled, stream.error, stream.blocks]);

  const paragraphs = useMemo(
    () => (page ? page.blocks.filter((block): block is ParagraphBlock => block.kind === 'paragraph') : []),
    [page]
  );
  const currentParagraph =
    paragraphs.find((paragraph) => paragraph.id === activeParagraphId) ?? paragraphs[0];

  const evidenceById = useMemo(
    () => new Map(evidences.map((evidence) => [evidence.id, evidence])),
    [evidences]
  );

  const selectedSourceIds = session?.selectedSourceIds ?? [];

  const handleActiveBlockChange = useCallback((blockId: Id) => {
    setActiveBlockId(blockId);
    const current = pageRef.current;
    if (!current) return;
    const block = current.blocks.find((item) => item.id === blockId);
    if (block?.kind === 'paragraph') setActiveParagraphId(blockId);
    savePageLocation(current.id, { scrollY: window.scrollY, blockId });
  }, []);

  const handleSelection = useCallback((payload: TextSelectionPayload) => {
    setSelection(payload);
  }, []);

  const updateSelectedSources = useCallback(
    async (nextIds: Id[]) => {
      const base: SessionState = sessionRef.current ?? {
        activePageId: pageId,
        selectedSourceIds: [],
        savedAt: new Date().toISOString(),
      };
      const next: SessionState = {
        ...base,
        activePageId: pageId,
        selectedSourceIds: nextIds,
        savedAt: new Date().toISOString(),
      };
      setSession(next);
      try {
        await store.putSession(next);
        setSaveError(null);
      } catch (error) {
        setSaveError(
          `本轮资料保存失败：${error instanceof Error ? error.message : String(error)}`
        );
      }
    },
    [pageId, store]
  );

  const handleRemoveSource = useCallback(
    (sourceId: Id) => {
      const currentIds = sessionRef.current?.selectedSourceIds ?? [];
      void updateSelectedSources(currentIds.filter((id) => id !== sourceId));
    },
    [updateSelectedSources]
  );

  const startGeneration = useCallback(
    (action: GenerationAction, options?: { selectionText?: string; paragraph?: ParagraphBlock }) => {
      const current = pageRef.current;
      if (!current) return;
      const paragraph = options?.paragraph ?? currentParagraph;
      if (!paragraph) {
        setNotice('请先在正文选择一个段落，再发起生成。');
        return;
      }
      const selectedSourceIds = sessionRef.current?.selectedSourceIds ?? [];
      const evidencePool = evidences
        .filter((evidence) => selectedSourceIds.includes(evidence.sourceId))
        .map((evidence) => evidence.id);
      const ctx = buildGenerationContext({
        paragraph,
        selectionText: options?.selectionText,
        selectedSourceIds,
        evidencePool,
      });
      setRunAnchorBlockId(paragraph.id);
      setRuntimeOrigin(source.origin);
      setDismissedRuntimeIds([]);
      setRunCancelled(false);
      setRunInFlight(true);
      setSaveError(null);
      setNotice(null);
      setSelection(null);
      try {
        window.getSelection()?.removeAllRanges();
      } catch {
        // 忽略选区清理失败
      }
      startStream(source, action, ctx);
    },
    [currentParagraph, evidences, source, startStream]
  );

  const handleQuickAction = useCallback(
    (action: GenerationAction) => {
      if (!currentParagraph) {
        setNotice('请先在正文选择一个段落，再发起生成。');
        return;
      }
      startGeneration(action, { paragraph: currentParagraph });
    },
    [currentParagraph, startGeneration]
  );

  const handleAsk = useCallback(
    (question: string): boolean => {
      const action = resolveActionFromQuestion(question);
      if (!action) {
        setNotice('本地示例暂不支持这条自由提问，可以试试：解释、用其他来源对照、试一下温度。');
        return false;
      }
      if (!currentParagraph) {
        setNotice('请先在正文选择一个段落，再发起生成。');
        return false;
      }
      startGeneration(action, { paragraph: currentParagraph });
      return true;
    },
    [currentParagraph, startGeneration]
  );

  const handleSelectionAction = useCallback(
    (action: GenerationAction) => {
      if (!selection) return;
      const current = pageRef.current;
      const paragraph =
        current?.blocks.find(
          (block): block is ParagraphBlock =>
            block.kind === 'paragraph' && block.id === selection.blockId
        ) ?? currentParagraph;
      startGeneration(action, { paragraph, selectionText: selection.text });
    },
    [selection, currentParagraph, startGeneration]
  );

  const handleCancelRun = useCallback(() => {
    cancelStream();
    setRunCancelled(true);
    setRunInFlight(false);
  }, [cancelStream]);

  const handleKeep = useCallback(
    async (
      block: Block,
      keepInfo: { params?: ExperimentParams; observation?: string }
    ) => {
      const current = pageRef.current;
      if (!current) return;
      const runtimeBlock = streamBlocksRef.current[block.id];
      let persistent: Block;
      let anchor: Id | undefined;

      if (runtimeBlock) {
        const interactionTemperature = streamInteractionsRef.current[block.id]?.temperature;
        const params =
          keepInfo.params ??
          (block.kind === 'experiment'
            ? {
                ...block.params,
                temperature: interactionTemperature ?? block.params.temperature,
              }
            : undefined);
        const observation =
          keepInfo.observation ??
          (block.kind === 'experiment' ? block.observation : undefined);
        persistent = runtimeBlockToBlock(runtimeBlock, { params, observation });
        // 对照块的「说明」由 BlockRenderer 放在 caption / observation 里，保留时写回块说明
        if (runtimeBlock.kind === 'compare' && block.kind === 'compare') {
          const caption = block.caption ?? keepInfo.observation?.trim();
          if (caption) persistent = { ...persistent, caption };
        }
        if (block.evidenceIds.length > 0) {
          const merged = Array.from(
            new Set([...persistent.evidenceIds, ...block.evidenceIds])
          );
          persistent = { ...persistent, evidenceIds: merged };
        }
        anchor = runAnchorRef.current ?? undefined;
      } else {
        persistent = mergeKeptBlock(block, keepInfo);
      }

      try {
        const nextPage = applyKeptBlock(current, persistent, anchor);
        await store.putPage(nextPage);
        setPage(nextPage);
        if (runtimeBlock) {
          setDismissedRuntimeIds((prev) =>
            prev.includes(block.id) ? prev : [...prev, block.id]
          );
          if (removeBlock) removeBlock(block.id);
        }
        setSaveError(null);
        setNotice('已保留到本页');
      } catch (error) {
        setSaveError(`保存失败：${error instanceof Error ? error.message : String(error)}`);
      }
    },
    [store, removeBlock]
  );

  const handleEditText = useCallback(
    async (blockId: Id, text: string) => {
      const current = pageRef.current;
      if (!current) return;
      const blocks = current.blocks.map((item) => {
        if (item.id !== blockId) return item;
        if (item.kind === 'paragraph' || item.kind === 'note') return { ...item, text };
        return item;
      });
      const nextPage = { ...current, blocks, updatedAt: new Date().toISOString() };
      try {
        await store.putPage(nextPage);
        setPage(nextPage);
        setSaveError(null);
      } catch (error) {
        setSaveError(`保存失败：${error instanceof Error ? error.message : String(error)}`);
      }
    },
    [store]
  );

  const handleInteractionChange = useCallback(
    (blockId: Id, patch: { temperature?: number }) => {
      if (patch.temperature !== undefined) setTemperature(blockId, patch.temperature);
    },
    [setTemperature]
  );

  const handleOpenConcept = useCallback(
    (conceptId: Id) => {
      if (scrollBeforePanelRef.current === null) {
        scrollBeforePanelRef.current = window.scrollY;
      }
      openPanel({
        title: '概念预览',
        content: (
          <ConceptPreview
            key={conceptId}
            conceptId={conceptId}
            store={store}
            onOpenEvidence={(evidenceId) => openEvidence(evidenceId, 'research')}
            onOpenConceptPage={(id) => {
              closePanel();
              openConcept(id);
            }}
            onOpenResearch={(id) => {
              closePanel();
              openResearch(id);
            }}
            onReturn={closePanel}
          />
        ),
      });
    },
    [openPanel, store, openEvidence, openConcept, openResearch, closePanel]
  );

  const handleOpenEvidence = useCallback(
    (evidenceId: Id) => {
      openEvidence(evidenceId, 'research');
    },
    [openEvidence]
  );

  const visibleRuntimeBlocks = useMemo(() => {
    if (!runtimeOrigin) return [];
    return Object.values(stream.blocks).filter(
      (block) => !dismissedRuntimeIds.includes(block.blockId)
    );
  }, [runtimeOrigin, stream.blocks, dismissedRuntimeIds]);

  const runtimeActive = !runCancelled && (runInFlight || stream.activeRequestId !== null);

  if (!loaded) {
    return (
      <div className="research-view research-view--loading" role="status">
        <p className="muted">加载中…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="research-view">
        <p className="error-text" role="alert">
          加载研究页失败：{loadError}
        </p>
      </div>
    );
  }

  if (!page) {
    return (
      <div className="research-view research-view--missing">
        <h1>未找到研究页</h1>
        <p className="muted">
          页面 ID：<span className="mono">{pageId}</span>
        </p>
        <p>
          <a className="btn btn--primary" href="#/research/softmax-where-used">
            打开种子研究页
          </a>
        </p>
      </div>
    );
  }

  const pageHasCitations = page.blocks.some(
    (block) =>
      block.evidenceIds.length > 0 ||
      (block.kind === 'compare' && block.rows.some((row) => row.evidenceIds.length > 0))
  );

  return (
    <article
      className="research-view"
      data-page-id={page.id}
      style={{ maxWidth: 'var(--reading-width)' }}
    >
      <header className="research-view__header">
        <p className="muted research-view__eyebrow">研究页</p>
        <h1>{page.title}</h1>
        <p className="muted research-view__meta">
          本轮资料 {selectedSourceIds.length} 份 · 正文 {page.blocks.length} 块
        </p>
      </header>

      {storeInitError ? (
        <p className="error-text research-alert" role="alert">
          存储不可用：{storeInitError}
        </p>
      ) : null}
      {saveError ? (
        <p className="error-text research-alert" role="alert">
          {saveError}
        </p>
      ) : null}
      {notice ? (
        <p className="research-notice" role="status">
          {notice}
        </p>
      ) : null}
      {!pageHasCitations ? (
        <p className="research-notice muted" role="status">
          本页暂无引文，可在「资料」补充来源，或选中正文生成对照。
        </p>
      ) : null}
      {page.blocks.length === 0 ? (
        <p className="research-notice muted" role="status">
          本页暂无内容，试试从页底提问开始。
        </p>
      ) : null}

      <Reader
        page={page}
        concepts={concepts}
        sources={sources}
        evidenceById={evidenceById}
        interactions={stream.interactions}
        runtimeBlocks={visibleRuntimeBlocks}
        runtimeOrigin={runtimeOrigin}
        runtimeActive={runtimeActive}
        runtimeCancelled={runCancelled}
        runtimeError={stream.error}
        runtimeAnchorBlockId={runAnchorBlockId}
        activeBlockId={activeBlockId}
        onActiveBlockChange={handleActiveBlockChange}
        onSelection={handleSelection}
        onOpenConcept={handleOpenConcept}
        onOpenEvidence={handleOpenEvidence}
        onInteractionChange={handleInteractionChange}
        onKeep={handleKeep}
        onEditText={handleEditText}
        onCancelRun={handleCancelRun}
      />

      <AskBox
        paragraph={currentParagraph}
        sources={sources}
        selectedSourceIds={selectedSourceIds}
        onRemoveSource={handleRemoveSource}
        onAsk={handleAsk}
        onQuickAction={handleQuickAction}
        generating={runtimeActive}
      />

      {selection ? (
        <SelectionToolbar
          text={selection.text}
          rect={selection.rect}
          onAction={handleSelectionAction}
          onDismiss={() => setSelection(null)}
        />
      ) : null}
    </article>
  );
}
