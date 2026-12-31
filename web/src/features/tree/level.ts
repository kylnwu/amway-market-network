import type { TreeNode } from '../../api/client';

export interface LevelInfo {
  level: number;
  direction: 'self' | 'up' | 'down';
}

/**
 * Level relative to the current viewer.
 * Viewer is 0; each step up or down adds one. Direction tells which side.
 */
export function relativeLevel(
  nodes: TreeNode[],
  viewerId: string,
  targetId: string,
): LevelInfo | null {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  if (!byId.has(viewerId) || !byId.has(targetId)) return null;

  const depth = new Map<string, number>();

  const depthOf = (id: string): number => {
    const cached = depth.get(id);
    if (cached !== undefined) return cached;
    const node = byId.get(id);
    if (!node || !node.parentId || !byId.has(node.parentId)) {
      depth.set(id, 0);
      return 0;
    }
    const value = depthOf(node.parentId) + 1;
    depth.set(id, value);
    return value;
  };

  const diff = depthOf(targetId) - depthOf(viewerId);
  return {
    level: Math.abs(diff),
    direction: diff === 0 ? 'self' : diff < 0 ? 'up' : 'down',
  };
}

export function levelLabel(info: LevelInfo | null): string {
  if (!info) return '—';
  if (info.direction === 'self') return '0 层（我）';
  return `${info.level} 层（${info.direction === 'up' ? '上级' : '下级'}）`;
}
