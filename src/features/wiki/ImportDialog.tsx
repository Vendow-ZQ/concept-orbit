// 导入资料弹窗：拖入 Markdown / 粘贴摘录，填写标题、来源链接与可选章节/页码，
// 保存后写入 Source 与 SourceSegment（store.putSource），再交给上层打开 ImportPreview。

import { useRef, useState, type DragEvent } from 'react';
import type { Source, Store } from '../../contracts';
import { createImportSource } from './importSource';
import { WikiStoreBoundary, useWikiStore } from './storeBridge';

export interface ImportDialogProps {
  store?: Store;
  ready?: boolean;
  onClose: () => void;
  onSaved: (source: Source) => void;
  initialContent?: string;
  initialTitle?: string;
}

function deriveTitle(content: string, fallback: string): string {
  const heading = content.match(/^\s*#{1,6}\s+(.+)$/mu);
  if (heading) return heading[1].trim();
  const firstLine = content
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .find(Boolean);
  if (firstLine) return firstLine.replace(/^#+\s*/u, '').slice(0, 40);
  return fallback;
}

function ImportDialogInner(props: ImportDialogProps) {
  const { store, ready } = useWikiStore();
  const [title, setTitle] = useState(props.initialTitle ?? '');
  const [content, setContent] = useState(props.initialContent ?? '');
  const [url, setUrl] = useState('');
  const [section, setSection] = useState('');
  const [page, setPage] = useState('');
  const [course, setCourse] = useState('');
  const [fileName, setFileName] = useState('');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFile = async (file: File): Promise<void> => {
    try {
      const text = await file.text();
      setContent(text);
      setFileName(file.name);
      if (!title.trim()) {
        const fallback = file.name.replace(/\.(md|markdown|txt)$/iu, '');
        setTitle(deriveTitle(text, fallback));
      }
      setError(null);
    } catch {
      setError('读取文件失败，请直接粘贴摘录内容');
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void loadFile(file);
      return;
    }
    const text = event.dataTransfer.getData('text/plain');
    if (text) {
      setContent(text);
      if (!title.trim()) setTitle(deriveTitle(text, '导入摘录'));
    }
  };

  const onDragOver = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragging(true);
  };

  const onSubmit = async (): Promise<void> => {
    const trimmedContent = content.trim();
    const resolvedTitle = title.trim() || deriveTitle(trimmedContent, '未命名导入');
    if (!trimmedContent) {
      setError('请拖入 Markdown 文件或粘贴摘录内容');
      return;
    }
    if (!resolvedTitle) {
      setError('请填写标题');
      return;
    }
    if (!ready) {
      setError('存储尚未就绪，请稍后再试');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const source = createImportSource({
        title: resolvedTitle,
        content: trimmedContent,
        url,
        section,
        page,
        course,
      });
      await store.putSource(source);
      props.onSaved(source);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '保存原文失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="wiki-modal-layer">
      <div
        className="wiki-modal-backdrop"
        onClick={() => {
          if (!saving) props.onClose();
        }}
        aria-hidden="true"
      />
      <section
        className="wiki-modal wiki-import-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="导入资料"
      >
        <header className="wiki-modal__header">
          <div>
            <h2>导入资料</h2>
            <p className="wiki-muted">
              保存原文到资料库，再确认概念关联；只有确认后才会写入 Wiki 与知识关系。
            </p>
          </div>
          <button
            type="button"
            className="wiki-icon-btn"
            aria-label="关闭导入"
            onClick={props.onClose}
            disabled={saving}
          >
            ×
          </button>
        </header>

        <div className="wiki-modal__body">
          <div
            className={`wiki-dropzone${dragging ? ' wiki-dropzone--active' : ''}`}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={() => setDragging(false)}
            data-testid="import-dropzone"
          >
            <p className="wiki-dropzone__title">拖入 Markdown 文件，或粘贴摘录</p>
            <p className="wiki-muted">
              {fileName ? `已载入文件：${fileName}` : '支持 .md / .markdown / .txt；原文会保存为来源与片段。'}
            </p>
            <div className="wiki-dropzone__actions">
              <button
                type="button"
                className="wiki-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                选择文件
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                className="wiki-visually-hidden"
                aria-label="选择 Markdown 文件"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void loadFile(file);
                  event.target.value = '';
                }}
              />
            </div>
          </div>

          <label className="wiki-field">
            <span>摘录内容</span>
            <textarea
              className="wiki-textarea"
              rows={7}
              value={content}
              placeholder="粘贴一段课程、论文或笔记摘录…"
              onChange={(event) => setContent(event.target.value)}
            />
          </label>

          <div className="wiki-field-grid">
            <label className="wiki-field">
              <span>标题</span>
              <input
                className="wiki-input"
                type="text"
                value={title}
                placeholder="如：温度采样：让分布变尖或变平"
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label className="wiki-field">
              <span>来源链接（可选）</span>
              <input
                className="wiki-input"
                type="url"
                value={url}
                placeholder="https://…"
                onChange={(event) => setUrl(event.target.value)}
              />
            </label>
            <label className="wiki-field">
              <span>章节（可选）</span>
              <input
                className="wiki-input"
                type="text"
                value={section}
                placeholder="如：L02 · 1.3 Temperature"
                onChange={(event) => setSection(event.target.value)}
              />
            </label>
            <label className="wiki-field">
              <span>页码 / 时间段（可选）</span>
              <input
                className="wiki-input"
                type="text"
                value={page}
                placeholder="如：p. 12 或 08:30–09:10"
                onChange={(event) => setPage(event.target.value)}
              />
            </label>
            <label className="wiki-field">
              <span>课程 / 标签（可选）</span>
              <input
                className="wiki-input"
                type="text"
                value={course}
                placeholder="默认：导入资料"
                onChange={(event) => setCourse(event.target.value)}
              />
            </label>
          </div>

          {error ? (
            <p className="wiki-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <footer className="wiki-modal__footer">
          <button type="button" className="wiki-btn" onClick={props.onClose} disabled={saving}>
            取消
          </button>
          <button
            type="button"
            className="wiki-btn wiki-btn--primary"
            onClick={() => void onSubmit()}
            disabled={saving}
          >
            {saving ? '保存中…' : '保存原文并预览关联'}
          </button>
        </footer>
      </section>
    </div>
  );
}

export function ImportDialog(props: ImportDialogProps) {
  return (
    <WikiStoreBoundary store={props.store} ready={props.ready}>
      <ImportDialogInner {...props} />
    </WikiStoreBoundary>
  );
}
