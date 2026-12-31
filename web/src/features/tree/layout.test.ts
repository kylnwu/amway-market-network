import { describe, expect, it } from 'vitest';
import { layoutTree, type LayoutNode } from './layout';

function node(id: string, parentId: string | null, orderIndex: number, isRoot = false): LayoutNode {
  return { id, parentId, orderIndex, isRoot };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRandomTree(count: number, maxDepth: number, seed: number): LayoutNode[] {
  const rnd = mulberry32(seed);
  const nodes: LayoutNode[] = [node('r', null, 0, true)];
  const depth = new Map<string, number>([['r', 0]]);
  const childCount = new Map<string, number>();
  while (nodes.length < count) {
    const parent = nodes[Math.floor(rnd() * nodes.length)];
    if ((depth.get(parent.id) ?? 0) >= maxDepth) continue;
    const nid = `n${nodes.length}`;
    nodes.push(node(nid, parent.id, childCount.get(parent.id) ?? 0));
    childCount.set(parent.id, (childCount.get(parent.id) ?? 0) + 1);
    depth.set(nid, (depth.get(parent.id) ?? 0) + 1);
  }
  return nodes;
}

function findCollisions(nodes: LayoutNode[], positions: Record<string, { x: number; y: number }>): string[] {
  const seen = new Map<string, string>();
  const out: string[] = [];
  for (const n of nodes) {
    const p = positions[n.id];
    if (!p) continue;
    const key = `${p.y}:${p.x}`;
    const prev = seen.get(key);
    if (prev) out.push(`${prev} <-> ${n.id} @ ${key}`);
    else seen.set(key, n.id);
  }
  return out;
}

describe('layoutTree', () => {
  it('places the root at 0 and children 0, left1, right1, left2, right2', () => {
    const nodes = [
      node('R', null, 0, true),
      node('A', 'R', 0),
      node('B', 'R', 1),
      node('C', 'R', 2),
      node('D', 'R', 3),
      node('E', 'R', 4),
    ];
    const result = layoutTree(nodes);
    expect(result.positions.R.x).toBe(0);
    expect(result.positions.A.x).toBe(0);
    expect(result.positions.B.x).toBe(-1);
    expect(result.positions.C.x).toBe(1);
    expect(result.positions.D.x).toBe(-2);
    expect(result.positions.E.x).toBe(2);
    expect(findCollisions(nodes, result.positions)).toEqual([]);
  });

  it('keeps non-axis parents above their own first child', () => {
    const nodes = [
      node('R', null, 0, true),
      node('A', 'R', 0),
      node('B', 'R', 1),
      node('B1', 'B', 0),
      node('B2', 'B', 1),
      node('B3', 'B', 2),
    ];
    const result = layoutTree(nodes);
    expect(result.positions.B1.x).toBe(result.positions.B.x);
    expect(result.positions.B2.x).toBe(result.positions.B.x - 1);
    expect(result.positions.B3.x).toBe(result.positions.B.x + 1);
    expect(findCollisions(nodes, result.positions)).toEqual([]);
  });

  it('moves an entire subtree block outward until it no longer collides', () => {
    const nodes = [
      node('R', null, 0, true),
      node('A', 'R', 0),
      node('B', 'R', 1),
      node('C', 'R', 2),
      node('A1', 'A', 0),
      node('A2', 'A', 1),
      node('A3', 'A', 2),
      node('B1', 'B', 0),
      node('B2', 'B', 1),
      node('B3', 'B', 2),
    ];
    const result = layoutTree(nodes);
    // A1/A2/A3 at 0,-1,+1; B1/B2/B3 would be -1,-2,0. They must not hit A.
    expect(result.positions.B.x).toBeLessThan(-1);
    expect(findCollisions(nodes, result.positions)).toEqual([]);
  });

  it('handles 2,000 random nodes with no collisions and no axis crossing', () => {
    const nodes = makeRandomTree(2000, 14, 7);
    const result = layoutTree(nodes);
    expect(findCollisions(nodes, result.positions)).toEqual([]);
    for (const n of nodes) {
      const p = result.positions[n.id];
      if (p.side === 0) expect(p.x).toBe(0);
      if (p.side === -1) expect(p.x).toBeLessThan(0);
      if (p.side === 1) expect(p.x).toBeGreaterThan(0);
    }
  });

  it('never lets a left/right branch occupy x=0 or cross the axis', () => {
    const nodes: LayoutNode[] = [node('R', null, 0, true)];
    let id = 0;
    const add = (parent: string, order: number) => {
      const nid = `n${id++}`;
      nodes.push(node(nid, parent, order));
      return nid;
    };
    // build a 3-ary tree, depth 4
    let level = ['R'];
    for (let d = 0; d < 4; d += 1) {
      const next: string[] = [];
      for (const p of level) {
        for (let i = 0; i < 3; i += 1) next.push(add(p, i));
      }
      for (let i = 0; i < 3; i += 1) next.push(add(level[0], 3 + i));
      level = next;
    }
    const result = layoutTree(nodes);
    for (const n of nodes) {
      const p = result.positions[n.id];
      if (p.side === 0) expect(p.x).toBe(0);
      if (p.side === -1) expect(p.x).toBeLessThan(0);
      if (p.side === 1) expect(p.x).toBeGreaterThan(0);
    }
    expect(findCollisions(nodes, result.positions)).toEqual([]);
  });
});

describe('layoutTree scale', () => {
  it('handles 10,000 random nodes with no collisions', () => {
    const nodes = makeRandomTree(10000, 20, 11);
    const result = layoutTree(nodes);
    expect(findCollisions(nodes, result.positions)).toEqual([]);
    expect(Object.keys(result.positions).length).toBe(10000);
  });
});

describe('layoutTree depth', () => {
  it('handles a 1,000-layer chain', () => {
    const nodes: LayoutNode[] = [node('n0', null, 0, true)];
    for (let i = 1; i < 1000; i += 1) nodes.push(node(`n${i}`, `n${i - 1}`, 0));
    const result = layoutTree(nodes);
    expect(result.positions.n999.x).toBe(0);
    expect(result.positions.n999.y).toBe(999);
    expect(findCollisions(nodes, result.positions)).toEqual([]);
  });
});
