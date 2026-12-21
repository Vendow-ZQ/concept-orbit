// 右栏面板 / 抽屉宿主：≥1281px 三栏内联，≤1280px 变抽屉（role="dialog"，Esc 关闭并恢复焦点）

import { useEffect, useRef, useState } from 'react';
import { usePanel } from '../../contracts';

function useWideLayout(): boolean {
  const getMatch = () => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(min-width: 1281px)').matches;
  };
  const [isWide, setIsWide] = useState(getMatch);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(min-width: 1281px)');
    const onChange = () => setIsWide(query.matches);
    onChange();
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    }
    query.addListener(onChange);
    return () => query.removeListener(onChange);
  }, []);

  return isWide;
}

export function PanelHost() {
  const { panel, closePanel } = usePanel();
  const isWide = useWideLayout();
  const panelRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<Element | null>(null);

  useEffect(() => {
    if (!panel) return;
    previousFocusRef.current = document.activeElement;

    if (isWide) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePanel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    panelRef.current?.focus();

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      const previous = previousFocusRef.current;
      if (previous instanceof HTMLElement && document.contains(previous)) {
        previous.focus();
      }
    };
  }, [panel, isWide, closePanel]);

  if (!panel) return null;

  const aside = (
    <aside
      ref={panelRef}
      className={`panel-host ${isWide ? 'panel-host--inline' : 'panel-host--drawer'}`}
      role={isWide ? 'complementary' : 'dialog'}
      aria-modal={isWide ? undefined : true}
      aria-label={panel.title}
      tabIndex={-1}
    >
      <header className="panel-header">
        <h2>{panel.title}</h2>
        <button type="button" className="icon-btn" onClick={closePanel} aria-label="关闭旁证">
          ×
        </button>
      </header>
      <div className="panel-body">{panel.content}</div>
    </aside>
  );

  if (isWide) return aside;

  return (
    <div className="panel-drawer-layer">
      <div className="panel-backdrop" onClick={closePanel} aria-hidden="true" />
      {aside}
    </div>
  );
}
