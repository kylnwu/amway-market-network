export type Side = -1 | 0 | 1;

export interface LayoutNode {
  id: string;
  parentId: string | null;
  orderIndex: number;
  isRoot?: boolean;
}

export interface LayoutPosition {
  x: number;
  y: number;
  side: Side;
  axis: boolean;
}

export interface LayoutResult {
  positions: Record<string, LayoutPosition>;
  rootId: string;
  depthById: Record<string, number>;
}

interface Block {
  rootId: string;
  /** relative depth -> occupied columns */
  cols: Map<number, Set<number>>;
  /** relative x for every node in this block */
  posX: Map<string, number>;
  sideById: Map<string, Side>;
  minX: number;
  maxX: number;
}

export function buildChildrenMap(nodes: LayoutNode[]): Map<string | null, LayoutNode[]> {
  const map = new Map<string | null, LayoutNode[]>();
  for (const node of nodes) {
    const key = node.parentId;
    const list = map.get(key) ?? [];
    list.push(node);
    map.set(key, list);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  }
  return map;
}

export function findRoot(nodes: LayoutNode[]): LayoutNode {
  const roots = nodes.filter((n) => n.isRoot);
  if (roots.length === 1) return roots[0];
  if (roots.length > 1) throw new Error('layout: more than one root');
  const parentIds = new Set(nodes.map((n) => n.parentId).filter(Boolean));
  const candidates = nodes.filter((n) => !n.parentId || !parentIds.has(n.id));
  if (candidates.length !== 1) throw new Error('layout: cannot find a unique root');
  return candidates[0];
}

function childSide(parentSide: Side, i: number): Side {
  if (i === 1) return parentSide === 0 ? 0 : parentSide;
  if (parentSide !== 0) return parentSide;
  return i % 2 === 0 ? -1 : 1;
}

function desiredOffset(i: number): number {
  if (i === 1) return 0;
  return i % 2 === 0 ? -(i / 2) : Math.floor(i / 2);
}

function collides(block: Block, placed: Map<number, Set<number>>, x: number): boolean {
  for (const [depth, cols] of block.cols) {
    const parentDepth = depth + 1;
    const occupied = placed.get(parentDepth);
    if (!occupied) continue;
    for (const col of cols) {
      if (occupied.has(col + x)) return true;
    }
  }
  return false;
}

function mergePlaced(placed: Map<number, Set<number>>, block: Block, x: number): void {
  for (const [depth, cols] of block.cols) {
    const parentDepth = depth + 1;
    let target = placed.get(parentDepth);
    if (!target) {
      target = new Set<number>();
      placed.set(parentDepth, target);
    }
    for (const col of cols) target.add(col + x);
  }
}

function buildBlock(
  node: LayoutNode,
  side: Side,
  childrenMap: Map<string | null, LayoutNode[]>,
): Block {
  const placed = new Map<number, Set<number>>();
  placed.set(0, new Set<number>([0]));
  const posX = new Map<string, number>([[node.id, 0]]);
  const sideById = new Map<string, Side>([[node.id, side]]);
  const kids = childrenMap.get(node.id) ?? [];

  for (let idx = 0; idx < kids.length; idx += 1) {
    const i = idx + 1;
    const kid = kids[idx];
    const kidSide = childSide(side, i);
    const block = buildBlock(kid, kidSide, childrenMap);
    const desired = desiredOffset(i);
    let x = desired;
    let direction: Side = 0;
    if (i > 1) {
      direction = side === 0 ? (desired < 0 ? -1 : 1) : side;
    }

    while (collides(block, placed, x)) {
      if (direction === 0) {
        // The first child has no sibling yet; a collision here means the
        // block's own geometry is invalid. Move outward (or left for axis)
        // rather than looping forever.
        direction = side === 0 ? -1 : side;
      }
      x += direction;
    }

    mergePlaced(placed, block, x);
    for (const [id, px] of block.posX) {
      posX.set(id, x + px);
    }
    for (const [id, s] of block.sideById) {
      sideById.set(id, s);
    }
  }

  let minX = 0;
  let maxX = 0;
  for (const px of posX.values()) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
  }

  return { rootId: node.id, cols: placed, posX, sideById, minX, maxX };
}

function subtreeIds(
  rootId: string,
  childrenMap: Map<string | null, LayoutNode[]>,
): string[] {
  const out: string[] = [];
  const stack = [rootId];
  while (stack.length) {
    const id = stack.pop() as string;
    out.push(id);
    for (const kid of childrenMap.get(id) ?? []) stack.push(kid.id);
  }
  return out;
}

function shiftSubtree(
  rootId: string,
  dx: number,
  positions: Record<string, LayoutPosition>,
  childrenMap: Map<string | null, LayoutNode[]>,
): void {
  for (const id of subtreeIds(rootId, childrenMap)) {
    const p = positions[id];
    if (p) p.x += dx;
  }
}

function collisionAt(
  a: string,
  b: string,
  positions: Record<string, LayoutPosition>,
  depthById: Record<string, number>,
): boolean {
  const pa = positions[a];
  const pb = positions[b];
  if (!pa || !pb) return false;
  return depthById[a] === depthById[b] && pa.x === pb.x;
}

/**
 * Block reflow layout.
 *
 * - root is fixed at x = 0
 * - the first-child chain is the axis, always x = 0
 * - children: 1st directly below, 2nd left 1, 3rd right 1, 4th left 2, ...
 * - a block shifts outward until it no longer collides
 * - left branches never occupy x = 0 or cross to the right; right branches
 *   never occupy x = 0 or cross to the left
 * - y is the depth from root; y = 0 for root
 */
export function layoutTree(nodes: LayoutNode[]): LayoutResult {
  if (nodes.length === 0) throw new Error('layout: empty tree');
  const root = findRoot(nodes);
  const childrenMap = buildChildrenMap(nodes);
  const rootBlock = buildBlock(root, 0, childrenMap);

  const positions: Record<string, LayoutPosition> = {};
  const depthById: Record<string, number> = {};

  const assignDepth = (id: string, depth: number): void => {
    depthById[id] = depth;
    for (const kid of childrenMap.get(id) ?? []) assignDepth(kid.id, depth + 1);
  };
  assignDepth(root.id, 0);

  for (const [id, x] of rootBlock.posX) {
    const side = rootBlock.sideById.get(id) ?? 0;
    positions[id] = { x, y: depthById[id] ?? 0, side, axis: side === 0 };
  }

  // Defensive pass: enforce the axis wall and half-plane for every node.
  // The block builder should already satisfy this, but this catches edge
  // cases after later rule changes.
  let changed = true;
  let guard = 0;
  while (changed && guard < 10000) {
    changed = false;
    guard += 1;
    for (const node of nodes) {
      const p = positions[node.id];
      if (!p) continue;
      if (p.side === 0) {
        if (p.x !== 0) {
          // Axis chain nodes must be on the axis. Shift the whole axis
          // subtree is never correct; this is a hard internal error.
          throw new Error(`layout: axis node ${node.id} is at x=${p.x}`);
        }
        continue;
      }
      const bad = (p.side < 0 && p.x >= 0) || (p.side > 0 && p.x <= 0);
      if (!bad) continue;

      // Find the highest ancestor with the same side; that is the branch
      // root under an axis node.
      let branchRoot = node.id;
      let cursor: LayoutNode | undefined = node;
      while (cursor && cursor.parentId) {
        const parent = nodes.find((n) => n.id === cursor?.parentId);
        if (!parent) break;
        const parentPos = positions[parent.id];
        if (parentPos && parentPos.side === p.side) {
          branchRoot = parent.id;
          cursor = parent;
        } else {
          break;
        }
      }

      const dx = p.side < 0 ? -(p.x + 1) : -(p.x - 1);
      shiftSubtree(branchRoot, dx, positions, childrenMap);

      // If the shift collided with another branch, keep moving outward.
      let moved = dx;
      let collision = true;
      let inner = 0;
      while (collision && inner < 10000) {
        collision = false;
        inner += 1;
        for (const a of nodes) {
          for (const b of nodes) {
            if (a.id === b.id) continue;
            if (collisionAt(a.id, b.id, positions, depthById)) {
              collision = true;
              break;
            }
          }
          if (collision) break;
        }
        if (collision) {
          moved = p.side < 0 ? -1 : 1;
          shiftSubtree(branchRoot, moved, positions, childrenMap);
        }
      }
      changed = true;
    }
  }

  return { positions, rootId: root.id, depthById };
}
