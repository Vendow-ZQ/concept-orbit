// 图谱与图板的左右侧栏宽度：左栏从左侧展开、右栏从右侧展开，最大均不超过屏幕 1/3，可拖拽调宽。
import { useResizableWidth, type ResizableWidthOptions } from '../shell/useResizableWidth';

const MAX_PANEL_WIDTH = (): number => Math.floor(window.innerWidth / 3);

type PanelResize = Pick<ReturnType<typeof useResizableWidth>, 'width' | 'dragging' | 'resizerProps'>;

export interface SidePanels {
  left: PanelResize;
  right: PanelResize;
}

export function useSidePanels(scope: string): SidePanels {
  const leftOptions: ResizableWidthOptions = {
    storageKey: `concept-orbit:${scope}-left-width`,
    defaultWidth: 232,
    min: 160,
    max: MAX_PANEL_WIDTH,
    edge: 'right',
  };
  const rightOptions: ResizableWidthOptions = {
    storageKey: `concept-orbit:${scope}-right-width`,
    defaultWidth: 264,
    min: 160,
    max: MAX_PANEL_WIDTH,
    edge: 'left',
  };
  const left = useResizableWidth(leftOptions);
  const right = useResizableWidth(rightOptions);
  return { left, right };
}
