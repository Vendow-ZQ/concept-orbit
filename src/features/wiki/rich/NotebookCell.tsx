// Jupyter 风格代码单元格：JavaScript 在沙箱 iframe 中离线运行；Python 按需加载 Pyodide。
import { useCallback, useEffect, useRef, useState } from 'react';

export interface NotebookCellProps {
  language: 'javascript' | 'python';
  code: string;
  title?: string;
  caption?: string;
  runnable?: boolean;
}

interface OutputLine {
  stream: 'stdout' | 'stderr' | 'result' | 'info';
  text: string;
}

interface PyodideLike {
  runPythonAsync(code: string): Promise<unknown>;
  setStdout(options: { batched: (text: string) => void }): void;
  setStderr(options: { batched: (text: string) => void }): void;
}

declare global {
  interface Window {
    loadPyodide?: (options: { indexURL: string }) => Promise<PyodideLike>;
  }
}

const PYODIDE_VERSION = '0.26.4';
const PYODIDE_BASE = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
let pyodidePromise: Promise<PyodideLike> | null = null;

function loadPyodideOnce(): Promise<PyodideLike> {
  if (pyodidePromise) return pyodidePromise;
  pyodidePromise = new Promise<PyodideLike>((resolve, reject) => {
    const boot = async (): Promise<PyodideLike> => {
      if (!window.loadPyodide) {
        await new Promise<void>((res, rej) => {
          const existing = document.querySelector<HTMLScriptElement>('script[data-pyodide]');
          if (existing) {
            existing.addEventListener('load', () => res(), { once: true });
            existing.addEventListener('error', () => rej(new Error('Pyodide 脚本加载失败')), {
              once: true,
            });
            return;
          }
          const script = document.createElement('script');
          script.src = `${PYODIDE_BASE}pyodide.js`;
          script.async = true;
          script.dataset.pyodide = 'true';
          script.onload = () => res();
          script.onerror = () => rej(new Error('Pyodide 脚本加载失败（可能处于离线环境）'));
          document.head.appendChild(script);
        });
      }
      if (!window.loadPyodide) throw new Error('Pyodide 未就绪');
      return window.loadPyodide({ indexURL: PYODIDE_BASE });
    };
    boot().then(resolve, (err: unknown) => {
      pyodidePromise = null;
      reject(err instanceof Error ? err : new Error(String(err)));
    });
  });
  return pyodidePromise;
}

function formatArgs(args: unknown[]): string {
  return args
    .map((value) => {
      if (typeof value === 'string') return value;
      if (typeof value === 'undefined') return 'undefined';
      try {
        return JSON.stringify(value, null, 2);
      } catch {
        return String(value);
      }
    })
    .join(' ');
}

function buildRunnerSrcdoc(): string {
  return `<!doctype html><html><head><meta charset="utf-8"></head><body><script>
(function () {
  function fmt(value) {
    if (typeof value === 'string') return value;
    if (typeof value === 'undefined') return 'undefined';
    if (typeof value === 'function') return String(value);
    try { return JSON.stringify(value, null, 2); } catch (e) { return String(value); }
  }
  window.addEventListener('message', async function (event) {
    var data = event.data;
    if (!data || data.type !== 'zhiyin-run') return;
    var id = data.id;
    function send(stream, text) {
      parent.postMessage({ type: 'zhiyin-output', id: id, stream: stream, text: String(text) }, '*');
    }
    console.log = function () { send('stdout', Array.prototype.map.call(arguments, fmt).join(' ')); };
    console.info = console.log;
    console.warn = function () { send('stdout', Array.prototype.map.call(arguments, fmt).join(' ')); };
    console.error = function () { send('stderr', Array.prototype.map.call(arguments, fmt).join(' ')); };
    try {
      var fn = new Function('"use strict"; return (async function () {\\n' + data.code + '\\n})();');
      var result = await fn();
      if (typeof result !== 'undefined') send('result', fmt(result));
      parent.postMessage({ type: 'zhiyin-done', id: id, ok: true }, '*');
    } catch (error) {
      send('stderr', (error && error.stack) ? error.stack : String(error));
      parent.postMessage({ type: 'zhiyin-done', id: id, ok: false }, '*');
    }
  });
})();
</script></body></html>`;
}

export function NotebookCell({ language, code, title, caption, runnable = true }: NotebookCellProps) {
  const [lines, setLines] = useState<OutputLine[]>([]);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const runIdRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);

  const cleanupIframe = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (iframeRef.current) {
      iframeRef.current.remove();
      iframeRef.current = null;
    }
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent): void => {
      const frame = iframeRef.current;
      if (!frame || event.source !== frame.contentWindow) return;
      const data = event.data as
        | { type?: string; id?: number; stream?: OutputLine['stream']; text?: string; ok?: boolean }
        | undefined;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'zhiyin-output' && data.id === runIdRef.current) {
        setLines((previous) => [
          ...previous,
          { stream: data.stream ?? 'stdout', text: data.text ?? '' },
        ]);
      } else if (data.type === 'zhiyin-done' && data.id === runIdRef.current) {
        setRunning(false);
        setElapsed(Date.now() - startedAtRef.current);
        cleanupIframe();
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      cleanupIframe();
    };
  }, [cleanupIframe]);

  const runJavaScript = useCallback(() => {
    cleanupIframe();
    const id = ++runIdRef.current;
    setLines([{ stream: 'info', text: '正在沙箱中运行 JavaScript…' }]);
    setRunning(true);
    setElapsed(null);
    startedAtRef.current = Date.now();

    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.style.display = 'none';
    iframe.srcdoc = buildRunnerSrcdoc();
    iframeRef.current = iframe;
    document.body.appendChild(iframe);

    iframe.addEventListener('load', () => {
      iframe.contentWindow?.postMessage({ type: 'zhiyin-run', id, code }, '*');
    });

    timerRef.current = window.setTimeout(() => {
      if (runIdRef.current !== id) return;
      setLines((previous) => [
        ...previous,
        { stream: 'stderr', text: '运行超时（4 秒），已终止本次执行。' },
      ]);
      setRunning(false);
      setElapsed(Date.now() - startedAtRef.current);
      cleanupIframe();
    }, 4000);
  }, [cleanupIframe, code]);

  const runPython = useCallback(async () => {
    const id = ++runIdRef.current;
    setLines([{ stream: 'info', text: '正在加载浏览器内 Python 运行时（Pyodide）…' }]);
    setRunning(true);
    setElapsed(null);
    startedAtRef.current = Date.now();
    try {
      const pyodide = await loadPyodideOnce();
      const collected: OutputLine[] = [];
      pyodide.setStdout({ batched: (text) => collected.push({ stream: 'stdout', text }) });
      pyodide.setStderr({ batched: (text) => collected.push({ stream: 'stderr', text }) });
      const result = await pyodide.runPythonAsync(code);
      if (runIdRef.current !== id) return;
      if (typeof result !== 'undefined' && result !== null) {
        collected.push({ stream: 'result', text: formatArgs([result]) });
      }
      setLines(collected.length > 0 ? collected : [{ stream: 'info', text: '（没有输出）' }]);
    } catch (error: unknown) {
      if (runIdRef.current !== id) return;
      const message = error instanceof Error ? error.message : String(error);
      setLines([
        {
          stream: 'stderr',
          text: `Python 运行失败：${message}\n离线时可运行本页的 JavaScript 单元格；Python 需要联网加载 Pyodide。`,
        },
      ]);
    } finally {
      if (runIdRef.current === id) {
        setRunning(false);
        setElapsed(Date.now() - startedAtRef.current);
      }
    }
  }, [code]);

  const runCell = (): void => {
    if (running || !runnable) return;
    if (language === 'javascript') runJavaScript();
    else void runPython();
  };

  const copyCode = async (): Promise<void> => {
    try {
      await navigator.clipboard?.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const codeLines = code.split('\n');

  return (
    <figure className="wiki-notebook">
      <div className="wiki-notebook__bar">
        <div className="wiki-notebook__title">
          <span className={`wiki-lang-badge wiki-lang-badge--${language}`}>
            {language === 'javascript' ? 'JavaScript' : 'Python'}
          </span>
          <span>{title ?? 'Notebook 单元格'}</span>
        </div>
        <div className="wiki-notebook__actions">
          <button type="button" className="wiki-btn wiki-btn--small" onClick={() => void copyCode()}>
            {copied ? '已复制' : '复制'}
          </button>
          <button
            type="button"
            className="wiki-btn wiki-btn--small"
            onClick={() => {
              setLines([]);
              setElapsed(null);
            }}
            disabled={running || lines.length === 0}
          >
            清空输出
          </button>
          <button
            type="button"
            className="wiki-btn wiki-btn--small wiki-btn--primary wiki-notebook__run"
            onClick={runCell}
            disabled={running || !runnable}
          >
            {running ? '运行中…' : '运行单元格'}
          </button>
        </div>
      </div>
      <pre className="wiki-notebook__code" tabIndex={0} aria-label="代码内容">
        <code>
          {codeLines.map((line, index) => (
            <span key={index} className="wiki-notebook__line">
              <span className="wiki-notebook__ln" aria-hidden="true">
                {index + 1}
              </span>
              <span>{line || ' '}</span>
            </span>
          ))}
        </code>
      </pre>
      <div className="wiki-notebook__output" aria-live="polite">
        <div className="wiki-notebook__output-head">
          <span>输出</span>
          {elapsed !== null ? <span className="mono">{elapsed} ms</span> : null}
        </div>
        {lines.length === 0 ? (
          <p className="wiki-muted wiki-small">
            {runnable
              ? '点击「运行单元格」查看输出。'
              : '该单元格为只读展示，未启用运行。'}
          </p>
        ) : (
          lines.map((line, index) => (
            <pre key={index} className={`wiki-notebook__line-out wiki-notebook__line-out--${line.stream}`}>
              {line.text}
            </pre>
          ))
        )}
      </div>
      {caption ? <figcaption className="wiki-figcaption">{caption}</figcaption> : null}
    </figure>
  );
}
