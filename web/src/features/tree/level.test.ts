import { describe, expect, it } from 'vitest';
import type { TreeNode } from '../../api/client';
import { levelLabel, relativeLevel } from './level';

function node(id: string, parentId: string | null): TreeNode {
  return {
    id,
    parentId,
    orderIndex: 0,
    isRoot: parentId === null,
    nickname: id,
    rank: '',
    rankName: '',
    rankColor: '#000000',
    state: 'normal',
    descendants: 0,
  };
}

// root -> a -> v -> c -> d
const nodes: TreeNode[] = [
  node('root', null),
  node('a', 'root'),
  node('v', 'a'),
  node('c', 'v'),
  node('d', 'c'),
];

describe('relativeLevel', () => {
  it('counts up and down from the viewer', () => {
    expect(relativeLevel(nodes, 'v', 'v')).toEqual({ level: 0, direction: 'self' });
    expect(relativeLevel(nodes, 'v', 'a')).toEqual({ level: 1, direction: 'up' });
    expect(relativeLevel(nodes, 'v', 'root')).toEqual({ level: 2, direction: 'up' });
    expect(relativeLevel(nodes, 'v', 'c')).toEqual({ level: 1, direction: 'down' });
    expect(relativeLevel(nodes, 'v', 'd')).toEqual({ level: 2, direction: 'down' });
  });

  it('returns null for nodes outside the visible set', () => {
    expect(relativeLevel(nodes, 'v', 'missing')).toBeNull();
  });

  it('formats labels', () => {
    expect(levelLabel({ level: 0, direction: 'self' })).toBe('0 层（我）');
    expect(levelLabel({ level: 3, direction: 'up' })).toBe('3 层（上级）');
    expect(levelLabel({ level: 2, direction: 'down' })).toBe('2 层（下级）');
    expect(levelLabel(null)).toBe('—');
  });
});
