// 轻量力导向模拟：斥力、连线弹簧、向心力与碰撞；支持拖动节点后重新升温。
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Id, RelationKind } from '../../contracts';

export interface ForceSettings {
  centerForce: number;
  repulsion: number;
  linkDistance: number;
  linkForce: number;
}

export interface ForceLink {
  from: Id;
  to: Id;
  kind: RelationKind;
}

export interface SimNode {
  id: Id;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export function useForceGraph(ids: Id[], links: ForceLink[], settings: ForceSettings) {
  const nodesRef = useRef<Map<Id, SimNode>>(new Map());
  const linksRef = useRef<ForceLink[]>(links);
  const settingsRef = useRef<ForceSettings>(settings);
  const alphaRef = useRef(1);
  const dragRef = useRef<Id | null>(null);
  const [, setVersion] = useState(0);

  linksRef.current = links;
  settingsRef.current = settings;

  // 同步节点集合：保留已有坐标，新节点沿黄金角螺旋放入
  const idsRef = useRef(ids);
  idsRef.current = ids;
  const idsKey = ids.join('|');
  useEffect(() => {
    const currentIds = idsRef.current;
    const map = nodesRef.current;
    const wanted = new Set(currentIds);
    for (const id of Array.from(map.keys())) {
      if (!wanted.has(id)) map.delete(id);
    }
    currentIds.forEach((id, index) => {
      if (map.has(id)) return;
      const angle = index * GOLDEN_ANGLE;
      const radius = 70 + Math.sqrt(index + 1) * 42;
      map.set(id, {
        id,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
      });
    });
    alphaRef.current = Math.max(alphaRef.current, 0.9);
    setVersion((value) => value + 1);
  }, [idsKey]);

  // 参数变化时重新升温，让图平滑过渡到新平衡
  useEffect(() => {
    alphaRef.current = Math.max(alphaRef.current, 0.35);
  }, [settings.centerForce, settings.repulsion, settings.linkDistance, settings.linkForce]);

  useEffect(() => {
    let frame = 0;
    let last = typeof performance !== 'undefined' ? performance.now() : 0;

    const step = (now: number): void => {
      const delta = Math.min(32, Math.max(4, now - last)) / 16.67;
      last = now;
      const nodes = Array.from(nodesRef.current.values());
      const alpha = alphaRef.current;
      const config = settingsRef.current;

      if (nodes.length > 0 && alpha > 0.008) {
        const forces = new Map<Id, { x: number; y: number }>();
        for (const node of nodes) forces.set(node.id, { x: 0, y: 0 });
        const add = (id: Id, x: number, y: number): void => {
          const f = forces.get(id);
          if (!f) return;
          f.x += x;
          f.y += y;
        };

        // 斥力 + 碰撞
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i];
            const b = nodes[j];
            let dx = a.x - b.x;
            let dy = a.y - b.y;
            let dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 0.5) {
              dx = (i % 2 === 0 ? 1 : -1) * 0.5;
              dy = (j % 2 === 0 ? 1 : -1) * 0.5;
              dist = 0.7;
            }
            const ux = dx / dist;
            const uy = dy / dist;
            const repel = (config.repulsion * 60) / (dist * dist);
            add(a.id, ux * repel, uy * repel);
            add(b.id, -ux * repel, -uy * repel);
            if (dist < 34) {
              const overlap = (34 - dist) * 0.6;
              add(a.id, ux * overlap, uy * overlap);
              add(b.id, -ux * overlap, -uy * overlap);
            }
          }
        }

        // 连线弹簧
        for (const link of linksRef.current) {
          const a = nodesRef.current.get(link.from);
          const b = nodesRef.current.get(link.to);
          if (!a || !b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
          const target = config.linkDistance * (link.kind === 'related' ? 1.12 : 1);
          const spring = (dist - target) * config.linkForce;
          const ux = dx / dist;
          const uy = dy / dist;
          add(a.id, ux * spring, uy * spring);
          add(b.id, -ux * spring, -uy * spring);
        }

        // 向心力 + 积分
        for (const node of nodes) {
          const force = forces.get(node.id) ?? { x: 0, y: 0 };
          const center = config.centerForce * 0.018;
          force.x -= node.x * center;
          force.y -= node.y * center;
          if (dragRef.current === node.id) {
            node.vx = 0;
            node.vy = 0;
            continue;
          }
          node.vx = (node.vx + force.x) * 0.58;
          node.vy = (node.vy + force.y) * 0.58;
          const speed = Math.sqrt(node.vx * node.vx + node.vy * node.vy);
          if (speed > 28) {
            node.vx = (node.vx / speed) * 28;
            node.vy = (node.vy / speed) * 28;
          }
          node.x += node.vx * delta;
          node.y += node.vy * delta;
        }

        alphaRef.current = dragRef.current ? Math.max(alpha, 0.4) : alpha * 0.982;
        setVersion((value) => value + 1);
      }
      frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  const reheat = useCallback((value = 0.6) => {
    alphaRef.current = Math.max(alphaRef.current, value);
  }, []);

  const startDrag = useCallback(
    (id: Id) => {
      dragRef.current = id;
      alphaRef.current = Math.max(alphaRef.current, 0.5);
    },
    []
  );

  const dragTo = useCallback((id: Id, x: number, y: number) => {
    const node = nodesRef.current.get(id);
    if (!node) return;
    node.x = x;
    node.y = y;
    node.vx = 0;
    node.vy = 0;
    alphaRef.current = Math.max(alphaRef.current, 0.5);
    setVersion((value) => value + 1);
  }, []);

  const endDrag = useCallback((id: Id) => {
    dragRef.current = null;
    const node = nodesRef.current.get(id);
    if (node) {
      node.vx = 0;
      node.vy = 0;
    }
    alphaRef.current = Math.max(alphaRef.current, 0.45);
  }, []);

  // 每帧 setVersion 触发重渲染，这里直接读取被原地更新的节点对象
  const nodes = Array.from(nodesRef.current.values());

  return { nodes, reheat, startDrag, dragTo, endDrag };
}
