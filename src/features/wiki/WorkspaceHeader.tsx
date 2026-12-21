// 概念图板、知识问答、知识图谱共用的顶部标题栏：左导航、中标题、右动作。
import type { ReactNode } from 'react';
import './workspace.css';

export interface WorkspaceHeaderProps {
  title: string;
  titleExtra?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  /** 左右侧栏收起时对称留白，避免边缘展开标签遮挡标题栏 */
  leftClosed?: boolean;
  rightClosed?: boolean;
}

export function WorkspaceHeader({
  title,
  titleExtra,
  left,
  right,
  leftClosed = false,
  rightClosed = false,
}: WorkspaceHeaderProps) {
  const classes = [
    'ws-head',
    leftClosed ? 'ws-head--left-closed' : '',
    rightClosed ? 'ws-head--right-closed' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <header className={classes}>
      <div className="ws-head__side ws-head__side--left">{left}</div>
      <div className="ws-head__title">
        <h1>{title}</h1>
        {titleExtra}
      </div>
      <div className="ws-head__side ws-head__side--right">{right}</div>
    </header>
  );
}
