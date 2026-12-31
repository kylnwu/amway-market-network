import type { TreeNode } from '../../api/client';

export const DEFAULT_DEPTH_BUDGET = 30;
export const DEPTH_STEP = 10;
export const DEFAULT_WIDTH = 10;
export const WIDTH_STEP = 1;

export interface ExpandState {
  /** branch root id -> max visible depth below that branch root */
  branchBudget: Record<string, number>;
  /** node id -> visible direct children count */
  widthCount: Record<string, number>;
  /** visible ancestors above the viewer */
  ancestorBudget: number;
}

export const DEFAULT_EXPAND: ExpandState = {
  branchBudget: {},
  widthCount: {},
  ancestorBudget: DEFAULT_DEPTH_BUDGET,
};

export interface CollapseResult {
  visible: Set<string>;
  descendantCollapsed: Set<string>;
  widthCollapsed: Map<string, number>;
  branchOf: Map<string, string>;
  branchRoots: Set<string>;
}

function buildChildren(nodes: TreeNode[]): Map<string, TreeNode[]> {
  const map = new Map<string, TreeNode[]>();
  for (const node of nodes) {
    if (!node.parentId) continue;
    const list = map.get(node.parentId) ?? [];
    list.push(node);
    map.set(node.parentId, list);
  }
  for (const list of map.values()) list.sort((a, b) => a.orderIndex - b.orderIndex);
  return map;
}

/**
 * Visible set for a viewer's tree (viewer + descendants; ancestors are handled
 * separately). Depth budget is per top-level branch (child of the viewer).
 * Width budget is per node.
 */
export function computeCollapse(
  nodes: TreeNode[],
  viewerId: string,
  state: ExpandState,
): CollapseResult {
  const children = buildChildren(nodes);
  const visible = new Set<string>([viewerId]);
  const descendantCollapsed = new Set<string>();
  const widthCollapsed = new Map<string, number>();
  const branchOf = new Map<string, string>();
  const branchRoots = new Set<string>();

  const shownChildren = (id: string): TreeNode[] => {
    const kids = children.get(id) ?? [];
    if (kids.length === 0) return [];
    const limit = state.widthCount[id] ?? DEFAULT_WIDTH;
    const shown = kids.slice(0, Math.max(0, limit));
    widthCollapsed.set(id, kids.length - shown.length);
    return shown;
  };

  const visit = (id: string, branchRoot: string, depthInBranch: number): void => {
    visible.add(id);
    branchOf.set(id, branchRoot);
    const shown = shownChildren(id);
    if (shown.length === 0) return;

    const budget = state.branchBudget[branchRoot] ?? DEFAULT_DEPTH_BUDGET;
    if (depthInBranch + 1 > budget) {
      descendantCollapsed.add(id);
      return;
    }

    for (const child of shown) visit(child.id, branchRoot, depthInBranch + 1);
  };

  for (const child of shownChildren(viewerId)) {
    branchRoots.add(child.id);
    visit(child.id, child.id, 1);
  }

  return { visible, descendantCollapsed, widthCollapsed, branchOf, branchRoots };
}

/**
 * Ancestors are always shown nearest-first. If there are more than
 * ancestorBudget, only the nearest ones are visible and the caller shows an
 * "expand ancestors" control.
 */
export function visibleAncestors(nodes: TreeNode[], viewerId: string, budget: number): TreeNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out: TreeNode[] = [];
  let cursor = byId.get(viewerId)?.parentId || null;
  let guard = 0;
  while (cursor && guard < 2000) {
    const node = byId.get(cursor);
    if (!node) break;
    out.push(node);
    cursor = node.parentId;
    guard += 1;
  }
  return out.slice(0, Math.max(0, budget));
}

export function hiddenAncestorCount(nodes: TreeNode[], viewerId: string, budget: number): number {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let count = 0;
  let cursor = byId.get(viewerId)?.parentId || null;
  let guard = 0;
  while (cursor && guard < 2000) {
    const node = byId.get(cursor);
    if (!node) break;
    count += 1;
    cursor = node.parentId;
    guard += 1;
  }
  return Math.max(0, count - budget);
}
