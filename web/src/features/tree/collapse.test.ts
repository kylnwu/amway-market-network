import { describe, expect, it } from 'vitest';
import type { TreeNode } from '../../api/client';
import {
  computeCollapse,
  hiddenAncestorCount,
  visibleAncestors,
  DEFAULT_DEPTH_BUDGET,
  type ExpandState,
} from './collapse';

function node(id: string, parentId: string | null, orderIndex: number, isRoot = false): TreeNode {
  return {
    id,
    parentId,
    orderIndex,
    isRoot,
    nickname: id,
    rank: '',
    rankName: '',
    rankColor: '#000000',
    state: 'normal',
    descendants: 0,
  };
}

function state(overrides: Partial<ExpandState> = {}): ExpandState {
  return { branchBudget: {}, widthCount: {}, ancestorBudget: DEFAULT_DEPTH_BUDGET, ...overrides };
}

describe('computeCollapse', () => {
  it('shows 30 layers below a branch root and expands by 10', () => {
    const nodes: TreeNode[] = [node('v', null, 0, true)];
    for (let i = 1; i <= 35; i += 1) {
      nodes.push(node(`n${i}`, i === 1 ? 'v' : `n${i - 1}`, 0));
    }
    const initial = computeCollapse(nodes, 'v', state());
    expect(initial.visible.has('n30')).toBe(true);
    expect(initial.visible.has('n31')).toBe(false);
    expect(initial.descendantCollapsed.has('n30')).toBe(true);

    const expanded = computeCollapse(nodes, 'v', state({ branchBudget: { n1: 40 } }));
    expect(expanded.visible.has('n35')).toBe(true);
    expect(expanded.descendantCollapsed.size).toBe(0);
  });

  it('shows 10 direct children and expands one at a time', () => {
    const nodes: TreeNode[] = [node('v', null, 0, true)];
    for (let i = 1; i <= 12; i += 1) nodes.push(node(`c${i}`, 'v', i - 1));

    const initial = computeCollapse(nodes, 'v', state());
    expect(initial.visible.has('c10')).toBe(true);
    expect(initial.visible.has('c11')).toBe(false);
    expect(initial.widthCollapsed.get('v')).toBe(2);

    const one = computeCollapse(nodes, 'v', state({ widthCount: { v: 11 } }));
    expect(one.visible.has('c11')).toBe(true);
    expect(one.visible.has('c12')).toBe(false);
    expect(one.widthCollapsed.get('v')).toBe(1);

    const two = computeCollapse(nodes, 'v', state({ widthCount: { v: 12 } }));
    expect(two.visible.has('c12')).toBe(true);
    expect(two.widthCollapsed.get('v')).toBe(0);
  });
});

describe('ancestor folding', () => {
  it('keeps the nearest 30 ancestors and reports the hidden count', () => {
    const nodes: TreeNode[] = [];
    for (let i = 0; i < 40; i += 1) {
      nodes.push(node(`a${i}`, i === 0 ? null : `a${i - 1}`, 0, i === 0));
    }
    const viewer = node('v', 'a39', 0);
    nodes.push(viewer);

    expect(visibleAncestors(nodes, 'v', 30).length).toBe(30);
    expect(visibleAncestors(nodes, 'v', 30)[0].id).toBe('a39');
    expect(hiddenAncestorCount(nodes, 'v', 30)).toBe(10);
    expect(hiddenAncestorCount(nodes, 'v', 40)).toBe(0);
  });
});
